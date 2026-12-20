import { NextRequest, NextResponse } from "next/server";
import { extractQuestionsFromImage } from "@/lib/gemini";
import { requireAdmin } from "@/lib/auth-guard";

export async function POST(req: NextRequest) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json();
    const { imageBase64, mimeType } = body || {};

    if (!imageBase64 || typeof imageBase64 !== "string") {
      return NextResponse.json(
        { error: "Image data (base64) is required." },
        { status: 400 }
      );
    }

    // Strip data URL prefix if present
    const cleanedBase64 = imageBase64.includes(",")
      ? imageBase64.split(",")[1]
      : imageBase64;

    const questions = await extractQuestionsFromImage(
      cleanedBase64,
      mimeType || "image/jpeg"
    );

    if (!questions || questions.length === 0) {
      return NextResponse.json(
        { error: "No readable questions were found in the image." },
        { status: 422 }
      );
    }

    return NextResponse.json({
      success: true,
      questions,
    });
  } catch (err: any) {
    console.error("Extract questions from image error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to extract questions from image" },
      { status: 500 }
    );
  }
}
