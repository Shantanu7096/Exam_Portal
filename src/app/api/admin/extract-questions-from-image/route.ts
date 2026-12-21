import { NextRequest, NextResponse } from "next/server";
import { extractQuestionsFromDocument } from "@/lib/gemini";
import { requireAdmin } from "@/lib/auth-guard";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(req: NextRequest) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json();
    const { imageBase64, mimeType, storagePath } = body || {};

    let base64Payload = "";
    let detectedMimeType = mimeType || "image/jpeg";

    if (storagePath && typeof storagePath === "string") {
      const supabase = createAdminClient();
      const { data: blobData, error: dlError } = await supabase.storage
        .from("study-materials")
        .download(storagePath);

      if (dlError || !blobData) {
        return NextResponse.json(
          { error: dlError?.message || "Failed to load uploaded file from storage." },
          { status: 400 }
        );
      }

      const arrayBuf = await blobData.arrayBuffer();
      base64Payload = Buffer.from(arrayBuf).toString("base64");
      if (!mimeType) {
        detectedMimeType = storagePath.toLowerCase().endsWith(".pdf")
          ? "application/pdf"
          : blobData.type || "image/jpeg";
      }

      // Clean up temporary extraction files
      if (storagePath.startsWith("temp-extract/")) {
        supabase.storage.from("study-materials").remove([storagePath]).catch(() => {});
      }
    } else if (imageBase64 && typeof imageBase64 === "string") {
      base64Payload = imageBase64.includes(",")
        ? imageBase64.split(",")[1]
        : imageBase64;
    } else {
      return NextResponse.json(
        { error: "Image data or storagePath is required." },
        { status: 400 }
      );
    }

    const questions = await extractQuestionsFromDocument(
      base64Payload,
      detectedMimeType
    );

    if (!questions || questions.length === 0) {
      return NextResponse.json(
        { error: "No readable questions were found in the uploaded file." },
        { status: 422 }
      );
    }

    return NextResponse.json({
      success: true,
      questions,
    });
  } catch (err: any) {
    console.error("Extract questions from document error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to extract questions from file" },
      { status: 500 }
    );
  }
}
