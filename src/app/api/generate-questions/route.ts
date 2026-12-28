import { NextRequest, NextResponse } from "next/server";
import {
  generateQuestionsFromText,
  extractQuestionsFromDocument,
  GeneratedQuestionItem,
} from "@/lib/gemini";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth-guard";
import { formatQuestionWithImage } from "@/lib/question-format";
import { notifyStudentsOfScheduledExam } from "@/lib/exam-notifications";

export async function POST(req: NextRequest) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json();
    const {
      examId,
      textContent,
      storagePath,
      mimeType,
      examTitle,
      duration = 30,
      questionCount = 5,
      marksPerQuestion = 1,
      isScheduled = false,
      startTime = null,
      endTime = null,
    } = body;

    const hasText = Boolean(textContent && textContent.trim().length >= 20);
    const hasFile = Boolean(storagePath && typeof storagePath === "string");

    if (!hasText && !hasFile) {
      return NextResponse.json(
        {
          error:
            "Study material text (min 20 chars) or a PDF/Image document is required.",
        },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    let generated: GeneratedQuestionItem[] = [];

    if (hasFile) {
      const { data: blobData, error: dlError } = await supabase.storage
        .from("study-materials")
        .download(storagePath);

      if (dlError || !blobData) {
        return NextResponse.json(
          {
            error:
              dlError?.message ||
              "Failed to download uploaded study file from storage.",
          },
          { status: 400 }
        );
      }

      const arrayBuf = await blobData.arrayBuffer();
      const base64Data = Buffer.from(arrayBuf).toString("base64");
      const resolvedMime =
        mimeType ||
        (storagePath.toLowerCase().endsWith(".pdf")
          ? "application/pdf"
          : blobData.type || "application/pdf");

      generated = await extractQuestionsFromDocument(
        base64Data,
        resolvedMime,
        Number(questionCount)
      );

      if (storagePath.startsWith("temp-extract/")) {
        supabase.storage.from("study-materials").remove([storagePath]).catch(() => {});
      }
    } else {
      generated = await generateQuestionsFromText(
        textContent,
        Number(questionCount)
      );
    }

    if (!generated || generated.length === 0) {
      return NextResponse.json(
        { error: "No questions could be extracted from the provided material." },
        { status: 422 }
      );
    }

    let targetExamId = examId;

    // If no examId provided, create a practice exam automatically
    if (!targetExamId) {
      const encodedDescription = JSON.stringify({
        summary: "Dynamically generated practice test curated via Gemini AI",
        isScheduled: Boolean(isScheduled),
        startTime: startTime || null,
        endTime: endTime || null,
      });

      const { data: newExam, error: examError } = await supabase
        .from("exams")
        .insert({
          title:
            examTitle || `AI Practice Test - ${new Date().toLocaleDateString()}`,
          description: encodedDescription,
          duration: Number(duration),
          total_questions: generated.length,
          is_active: true,
          type: "practice",
        })
        .select()
        .single();

      if (examError) {
        console.error("Error creating exam for AI questions:", examError);
        return NextResponse.json({ error: examError.message }, { status: 500 });
      }

      targetExamId = newExam.id;
    }

    // Prepare rows for bulk insert into Supabase 'questions' table, preserving explanation
    const rowsToInsert = generated.map((q, idx) => ({
      exam_id: targetExamId,
      question_order: idx + 1,
      question_text: formatQuestionWithImage(
        null,
        q.question_text,
        q.explanation || null
      ),
      options_json: q.type === "mcq" ? q.options : null,
      correct_answer: q.correct_answer,
      type: q.type,
      marks: marksPerQuestion,
      negative_marks: q.type === "mcq" ? 0.25 : 0.0,
    }));

    const { data: insertedQuestions, error: insertError } = await supabase
      .from("questions")
      .insert(rowsToInsert)
      .select();

    if (insertError) {
      console.error("Error inserting generated questions:", insertError);
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }

    // Update the total questions counter on the exam
    await supabase
      .from("exams")
      .update({ total_questions: rowsToInsert.length })
      .eq("id", targetExamId);

    if (isScheduled && startTime) {
      await notifyStudentsOfScheduledExam(supabase, {
        examId: targetExamId,
        title:
          examTitle || `AI Practice Test - ${new Date().toLocaleDateString()}`,
        startTime,
        endTime,
        duration: Number(duration),
        origin: new URL(req.url).origin,
      });
    }

    return NextResponse.json({
      success: true,
      examId: targetExamId,
      questionsCount: insertedQuestions?.length || rowsToInsert.length,
    });
  } catch (err: any) {
    console.error("AI generation route error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to generate questions" },
      { status: 500 }
    );
  }
}
