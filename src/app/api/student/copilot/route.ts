import { NextRequest, NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { createAdminClient } from "@/lib/supabase/admin";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const messages: ChatMessage[] = Array.isArray(body?.messages)
      ? body.messages
      : [];

    const lastMessage = messages[messages.length - 1]?.content?.trim();
    if (!lastMessage) {
      return NextResponse.json(
        { error: "Please enter a question or prompt." },
        { status: 400 }
      );
    }

    // Gather portal context (active exams & study materials)
    let examContext = "No active exams listed.";
    let materialContext = "No study materials uploaded yet.";

    try {
      const supabase = createAdminClient();
      const [examsRes, materialsRes] = await Promise.all([
        supabase
          .from("exams")
          .select("title, duration, total_questions, type, description")
          .eq("is_active", true)
          .order("created_at", { ascending: false })
          .limit(10),
        supabase.storage.from("study-materials").list("", {
          limit: 20,
          sortBy: { column: "created_at", order: "desc" },
        }),
      ]);

      if (!examsRes.error && examsRes.data && examsRes.data.length > 0) {
        examContext = examsRes.data
          .map((e) => {
            let scheduleInfo = "Always available";
            if (e.description) {
              try {
                const parsed = JSON.parse(e.description);
                if (parsed.isScheduled && parsed.startTime && parsed.endTime) {
                  scheduleInfo = `Scheduled: ${new Date(
                    parsed.startTime
                  ).toLocaleString()} to ${new Date(
                    parsed.endTime
                  ).toLocaleString()}`;
                }
              } catch {
                // plain text description
              }
            }
            return `- ${e.title} (${e.type}, ${e.duration} mins, ${e.total_questions} Qs, ${scheduleInfo})`;
          })
          .join("\n");
      }

      if (!materialsRes.error && materialsRes.data) {
        const files = materialsRes.data.filter(
          (f) => f.id !== null && f.metadata !== null
        );
        if (files.length > 0) {
          materialContext = files
            .map((f) => `- ${f.name.replace(/^\d+_/, "")}`)
            .join("\n");
        }
      }
    } catch (ctxErr) {
      console.warn("Copilot context fetch warning:", ctxErr);
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.includes("Dummy") || apiKey === "") {
      // Helpful fallback when GEMINI_API_KEY is not configured
      return NextResponse.json({
        reply: `I'm your **Study Copilot**! (Note: \`GEMINI_API_KEY\` is not configured on the server yet, so I'm running in offline guide mode.)\n\n**Active Assessments on Portal:**\n${examContext}\n\n**Available Study Materials:**\n${materialContext}\n\n**Quick Tip:** Review the study materials in your dashboard library, focus on timed practice tests, and ask your admin to add \`GEMINI_API_KEY\` in Vercel environment variables to unlock full AI tutoring!`,
      });
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: "gemini-1.5-flash",
      systemInstruction: `You are "Study Copilot", an intelligent, encouraging AI study guide built into the Student Exam Portal (similar to GitHub Copilot in VS Code, but for exam preparation, campus placements, aptitude, and coding).

Your job:
1. Guide students on how to prepare for their upcoming assessments.
2. Explain quantitative aptitude, logical reasoning, programming (C/C++/Java/Python/Pseudocode), DBMS, OS, and networking concepts clearly with short examples.
3. Recommend relevant study materials and exams from the portal context below when helpful.
4. Quiz the student with 1-2 practice questions if they ask for practice.
5. Keep responses well-structured, concise, and easy to read.

PORTAL CONTEXT:
Active Exams:
${examContext}

Available Study Materials in Library:
${materialContext}`,
    });

    const history = messages.slice(0, -1).slice(-10).map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

    const chat = model.startChat({ history });
    const result = await chat.sendMessage(lastMessage);
    const reply = result.response.text();

    return NextResponse.json({ reply });
  } catch (err: any) {
    console.error("Student Copilot error:", err);
    return NextResponse.json(
      { error: err.message || "Copilot failed to respond." },
      { status: 500 }
    );
  }
}
