import { NextRequest, NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";

interface InterviewMessage {
  role: "user" | "assistant";
  content: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      track = "Technical & DSA",
      difficulty = "Medium",
      messages = [],
      action = "next",
    } = body as {
      track?: string;
      difficulty?: string;
      messages?: InterviewMessage[];
      action?: "start" | "next" | "finish";
    };

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.includes("Dummy") || apiKey === "") {
      if (action === "start") {
        return NextResponse.json({
          reply: `Welcome to your **${track} (${difficulty})** Mock Interview!\n\n**Question 1:** Explain the difference between a process and a thread, and how context switching affects performance.\n\n*(Note: Add \`GEMINI_API_KEY\` in environment variables for dynamic AI follow-up & scoring.)*`,
        });
      }
      return NextResponse.json({
        reply: `Thank you for your answer! Good structure. Let's move to the next question:\n\n**Next Question:** How would you detect a cycle in a singly linked list in O(1) extra space?`,
      });
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: "gemini-1.5-flash",
      systemInstruction: `You are a senior technical interviewer conducting a realistic placement mock interview.
Track: ${track}
Difficulty: ${difficulty}

Rules:
- Ask ONE clear interview question at a time.
- When the candidate answers:
  1. Briefly evaluate their answer (Strengths + 1-2 concrete improvements + score out of 10).
  2. Immediately ask the next relevant question (or a follow-up).
- If action is "finish", do not ask another question; instead provide a comprehensive final scorecard (Overall Score /10, Key Strengths, Areas to Improve, and Recommended Topics to Study).
- Keep formatting clean and concise.`,
    });

    if (action === "start" || messages.length === 0) {
      const result = await model.generateContent(
        `Start the ${track} (${difficulty}) mock interview. Greet the candidate briefly and ask Question 1.`
      );
      return NextResponse.json({ reply: result.response.text() });
    }

    const promptSuffix =
      action === "finish"
        ? "\n\n[INTERVIEW ENDED: Provide the final evaluation scorecard now.]"
        : "";

    const lastUserMsg =
      (messages[messages.length - 1]?.content || "") + promptSuffix;

    const history = messages.slice(0, -1).map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

    const chat = model.startChat({ history });
    const result = await chat.sendMessage(lastUserMsg);

    return NextResponse.json({ reply: result.response.text() });
  } catch (err: any) {
    console.error("Mock interview error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to run mock interview" },
      { status: 500 }
    );
  }
}
