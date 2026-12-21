import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth-guard";

export const dynamic = "force-dynamic";

export async function GET() {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const supabase = createAdminClient();
    const { data: files, error } = await supabase.storage
      .from("study-materials")
      .list("", {
        limit: 100,
        sortBy: { column: "created_at", order: "desc" },
      });

    if (error) {
      console.error("Storage list error:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const materials = (files || [])
      .filter((file) => file.id !== null && file.metadata !== null)
      .map((file) => {
      const { data } = supabase.storage
        .from("study-materials")
        .getPublicUrl(file.name);

      const sizeInMB = file.metadata?.size
        ? (file.metadata.size / (1024 * 1024)).toFixed(2) + " MB"
        : "Unknown size";

      // Detect category from filename
      let category = "Reference Notes";
      const lower = file.name.toLowerCase();
      if (lower.includes("book") || lower.includes("textbook")) {
        category = "Reference Book";
      } else if (lower.includes("question") || lower.includes("bank") || lower.includes("pyq")) {
        category = "Question Bank";
      } else if (lower.includes("formula") || lower.includes("sheet")) {
        category = "Formula Sheet";
      } else if (lower.includes("syllabus")) {
        category = "Syllabus Guide";
      }

      return {
        id: file.id || file.name,
        name: file.name,
        size: sizeInMB,
        createdAt: file.created_at,
        url: data.publicUrl,
        category,
      };
    });

    return NextResponse.json({ materials });
  } catch (err: any) {
    console.error("Fetch materials error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to load study materials" },
      { status: 500 }
    );
  }
}

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

export async function POST(req: NextRequest) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const contentTypeHeader = req.headers.get("content-type") || "";
    const supabase = createAdminClient();

    // Direct-to-storage signed upload URL flow (bypasses Vercel's 4.5 MB body limit)
    if (contentTypeHeader.includes("application/json")) {
      const body = await req.json();
      const fileName = body?.fileName as string | undefined;
      const fileSize = body?.fileSize as number | undefined;
      const category = (body?.category as string) || "Reference Notes";
      const folder =
        body?.folder === "question-images"
          ? "question-images"
          : body?.folder === "temp-extract"
          ? "temp-extract"
          : "";

      if (!fileName) {
        return NextResponse.json({ error: "File name is required" }, { status: 400 });
      }

      if (typeof fileSize === "number" && fileSize > MAX_FILE_SIZE_BYTES) {
        return NextResponse.json(
          { error: "File exceeds the 50 MB maximum size limit." },
          { status: 400 }
        );
      }

      const timestamp = Date.now();
      let cleanFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
      const lowerName = cleanFileName.toLowerCase();
      if (category === "Syllabus Guide" && !lowerName.includes("syllabus")) {
        cleanFileName = `syllabus_${cleanFileName}`;
      } else if (category === "Formula Sheet" && !lowerName.includes("formula") && !lowerName.includes("sheet")) {
        cleanFileName = `formula_${cleanFileName}`;
      } else if (category === "Question Bank" && !lowerName.includes("question") && !lowerName.includes("bank") && !lowerName.includes("pyq")) {
        cleanFileName = `question_bank_${cleanFileName}`;
      } else if (category === "Reference Book" && !lowerName.includes("book") && !lowerName.includes("textbook")) {
        cleanFileName = `book_${cleanFileName}`;
      }
      const storagePath = folder
        ? `${folder}/${timestamp}_${cleanFileName}`
        : `${timestamp}_${cleanFileName}`;

      const { data, error } = await supabase.storage
        .from("study-materials")
        .createSignedUploadUrl(storagePath);

      if (error || !data) {
        console.error("Signed upload URL error:", error);
        return NextResponse.json(
          { error: error?.message || "Failed to initialize direct upload" },
          { status: 500 }
        );
      }

      const { data: publicUrlData } = supabase.storage
        .from("study-materials")
        .getPublicUrl(storagePath);

      return NextResponse.json({
        success: true,
        signedUrl: data.signedUrl,
        token: data.token,
        path: data.path,
        storagePath,
        publicUrl: publicUrlData.publicUrl,
        category,
      });
    }

    // Legacy multipart/form-data flow for small files
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const category = (formData.get("category") as string) || "Reference Notes";

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "File exceeds the 50 MB maximum size limit." },
        { status: 400 }
      );
    }

    // Sanitize filename
    const timestamp = Date.now();
    const cleanFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const storagePath = `${timestamp}_${cleanFileName}`;

    const buffer = Buffer.from(await file.arrayBuffer());

    const { data, error } = await supabase.storage
      .from("study-materials")
      .upload(storagePath, buffer, {
        contentType: file.type || "application/octet-stream",
        upsert: true,
      });

    if (error) {
      console.error("Storage upload error:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const { data: publicUrlData } = supabase.storage
      .from("study-materials")
      .getPublicUrl(storagePath);

    return NextResponse.json({
      success: true,
      material: {
        id: storagePath,
        name: file.name,
        storagePath,
        category,
        url: publicUrlData.publicUrl,
        size: (file.size / (1024 * 1024)).toFixed(2) + " MB",
      },
    });
  } catch (err: any) {
    console.error("Upload error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to upload study material" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(req.url);
    const fileName = searchParams.get("fileName");

    if (!fileName) {
      return NextResponse.json(
        { error: "File name is required" },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const { error } = await supabase.storage
      .from("study-materials")
      .remove([fileName]);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, message: "File removed" });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to delete file" },
      { status: 500 }
    );
  }
}
