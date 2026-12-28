import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { listStudyMaterialsAndFolders } from "@/lib/study-materials";
import { generateStudentPracticeQuestions } from "@/lib/gemini";
import { formatQuestionWithImage, parseQuestionContent } from "@/lib/question-format";
import { fetchIndiaBixReference } from "@/lib/indiabix";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const adminClient = createAdminClient();
    const { folders, materials } = await listStudyMaterialsAndFolders(
      adminClient
    );

    return NextResponse.json({ folders, materials });
  } catch (err: any) {
    console.error("Student practice materials GET error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to load reference materials" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please sign in to start a practice test." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const {
      category = "Quantitative Aptitude",
      topic,
      selectionMode = "time",
      timeMinutes = 10,
      questionCount = 10,
      materialStoragePath = "",
    } = body || {};

    const cleanTopic = String(topic || "").trim();
    if (!cleanTopic) {
      return NextResponse.json(
        { error: "Please select or enter a topic for your practice test." },
        { status: 400 }
      );
    }

    const isCoding = category === "Coding";

    let finalDuration = 10;
    let finalCount = 10;

    if (isCoding) {
      // Coding: student selects question count only, fixed 1 hour (60 mins) per coding question
      finalCount = Math.max(1, Math.min(4, Number(questionCount) || 1));
      finalDuration = finalCount * 60;
    } else {
      // Aptitude, Verbal, English, Reasoning, Technical MCQ: 1 min per question
      if (selectionMode === "time") {
        finalDuration = Math.max(1, Math.min(60, Number(timeMinutes) || 10));
        finalCount = finalDuration;
      } else {
        finalCount = Math.max(1, Math.min(60, Number(questionCount) || 10));
        finalDuration = finalCount;
      }
    }

    const adminClient = createAdminClient();
    let referenceBase64: string | undefined;
    let referenceMimeType: string | undefined;
    let referenceText: string | undefined;

    // Automatically match the best reference book / notes from study-materials,
    // fetch IndiaBIX/GeeksforGeeks/Sanfoundry, and load student's past practice questions to avoid repeats
    const [{ materials }, webReferenceText, pastExamsRes] = await Promise.all([
      listStudyMaterialsAndFolders(adminClient).catch(() => ({
        folders: [],
        materials: [],
      })),
      fetchIndiaBixReference(category, cleanTopic).catch(() => ""),
      adminClient
        .from("exams")
        .select("id")
        .eq("created_by", user.id)
        .eq("type", "practice")
        .order("created_at", { ascending: false })
        .limit(15),
    ]);

    let previousQuestions: string[] = [];
    const pastExamIds = (pastExamsRes.data || []).map((e: any) => e.id);
    if (pastExamIds.length > 0) {
      const { data: pastQs } = await adminClient
        .from("questions")
        .select("question_text")
        .in("exam_id", pastExamIds)
        .limit(60);

      previousQuestions = (pastQs || [])
        .map((q: any) =>
          parseQuestionContent(q.question_text).text.slice(0, 140).trim()
        )
        .filter(Boolean);
    }

    let autoMatchedPath = materialStoragePath || "";
    if (!autoMatchedPath && materials.length > 0) {
      const topicTokens = `${category} ${cleanTopic}`
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 3);

      let bestScore = 0;
      let bestPath = "";
      for (const m of materials) {
        const hay = `${m.name} ${m.folder} ${m.category}`.toLowerCase();
        let score = 0;
        for (const tok of topicTokens) {
          if (hay.includes(tok)) score += 2;
        }
        if (m.category === "Reference Book" || m.category === "Question Bank") {
          score += 1;
        }
        if (score > bestScore) {
          bestScore = score;
          bestPath = m.storagePath;
        }
      }
      if (bestScore >= 2) {
        autoMatchedPath = bestPath;
      }
    }

    if (autoMatchedPath && typeof autoMatchedPath === "string") {
      const { data: blobData, error: dlErr } = await adminClient.storage
        .from("study-materials")
        .download(autoMatchedPath);

      if (!dlErr && blobData) {
        const lower = autoMatchedPath.toLowerCase();
        if (
          lower.endsWith(".txt") ||
          lower.endsWith(".md") ||
          lower.endsWith(".html") ||
          lower.endsWith(".htm")
        ) {
          referenceText = await blobData.text();
        } else {
          // Keep under ~18MB for Gemini inlineData
          if (blobData.size <= 18 * 1024 * 1024) {
            const buf = Buffer.from(await blobData.arrayBuffer());
            referenceBase64 = buf.toString("base64");
            referenceMimeType = lower.endsWith(".pdf")
              ? "application/pdf"
              : blobData.type || "application/pdf";
          }
        }
      }
    }

    const generated = await generateStudentPracticeQuestions({
      category,
      topic: cleanTopic,
      questionCount: finalCount,
      isCoding,
      referenceBase64,
      referenceMimeType,
      referenceText,
      webReferenceText,
      previousQuestions,
    });

    if (!generated || generated.length === 0) {
      return NextResponse.json(
        { error: "AI could not generate questions for this topic. Please retry." },
        { status: 422 }
      );
    }

    const encodedDescription = JSON.stringify({
      summary: `Student AI Practice: ${category} — ${cleanTopic} (${finalCount} Qs, ${finalDuration} mins)`,
      isScheduled: false,
      startTime: null,
      endTime: null,
    });

    const { data: newExam, error: examErr } = await adminClient
      .from("exams")
      .insert({
        title: `Practice: ${cleanTopic} (${category})`,
        description: encodedDescription,
        duration: finalDuration,
        total_questions: generated.length,
        is_active: true,
        type: "practice",
        created_by: user.id,
      })
      .select()
      .single();

    if (examErr || !newExam) {
      return NextResponse.json(
        { error: examErr?.message || "Failed to create practice test." },
        { status: 500 }
      );
    }

    const rowsToInsert = generated.map((q, idx) => ({
      exam_id: newExam.id,
      question_order: idx + 1,
      question_text: formatQuestionWithImage(
        null,
        q.question_text,
        q.explanation || null
      ),
      options_json: q.type === "mcq" ? q.options : null,
      correct_answer: q.correct_answer,
      type: q.type,
      marks: isCoding ? 10 : 1,
      negative_marks: q.type === "mcq" ? 0.25 : 0,
    }));

    const { error: qInsertErr } = await adminClient
      .from("questions")
      .insert(rowsToInsert);

    if (qInsertErr) {
      return NextResponse.json({ error: qInsertErr.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      examId: newExam.id,
      duration: finalDuration,
      questionCount: rowsToInsert.length,
    });
  } catch (err: any) {
    console.error("Student practice POST error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to create practice test" },
      { status: 500 }
    );
  }
}
