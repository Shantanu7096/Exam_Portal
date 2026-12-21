import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth-guard";
import {
  listStudyMaterialsAndFolders,
  sanitizeFolderName,
  RESERVED_STORAGE_FOLDERS,
} from "@/lib/study-materials";

export const dynamic = "force-dynamic";

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

export async function GET() {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const supabase = createAdminClient();
    const { folders, materials } = await listStudyMaterialsAndFolders(supabase);
    return NextResponse.json({ folders, materials });
  } catch (err: any) {
    console.error("Fetch materials error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to load study materials" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const contentTypeHeader = req.headers.get("content-type") || "";
    const supabase = createAdminClient();

    if (contentTypeHeader.includes("application/json")) {
      const body = await req.json();

      // Action 1: Create a new study material folder (e.g. "Infosys Material", "TCS Material")
      if (body?.action === "createFolder") {
        const cleanFolder = sanitizeFolderName(body?.folderName || "");
        if (!cleanFolder || RESERVED_STORAGE_FOLDERS.has(cleanFolder)) {
          return NextResponse.json(
            { error: "Please provide a valid folder name." },
            { status: 400 }
          );
        }

        const keepPath = `${cleanFolder}/.keep`;
        const { error } = await supabase.storage
          .from("study-materials")
          .upload(keepPath, Buffer.from(""), {
            contentType: "text/plain",
            upsert: true,
          });

        if (error) {
          return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({ success: true, folderName: cleanFolder });
      }

      // Action 2: Direct-to-storage signed upload URL flow
      const fileName = body?.fileName as string | undefined;
      const fileSize = body?.fileSize as number | undefined;
      const category = (body?.category as string) || "Reference Notes";

      let folder = "";
      if (body?.folder === "question-images") {
        folder = "question-images";
      } else if (body?.folder === "temp-extract") {
        folder = "temp-extract";
      } else if (body?.folder && body.folder !== "General") {
        folder = sanitizeFolderName(String(body.folder));
      }

      if (!fileName) {
        return NextResponse.json(
          { error: "File name is required" },
          { status: 400 }
        );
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
      } else if (
        category === "Formula Sheet" &&
        !lowerName.includes("formula") &&
        !lowerName.includes("sheet")
      ) {
        cleanFileName = `formula_${cleanFileName}`;
      } else if (
        category === "Question Bank" &&
        !lowerName.includes("question") &&
        !lowerName.includes("bank") &&
        !lowerName.includes("pyq")
      ) {
        cleanFileName = `question_bank_${cleanFileName}`;
      } else if (
        category === "Reference Book" &&
        !lowerName.includes("book") &&
        !lowerName.includes("textbook")
      ) {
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
        folder: folder || "General",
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

    const timestamp = Date.now();
    const cleanFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const storagePath = `${timestamp}_${cleanFileName}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error } = await supabase.storage
      .from("study-materials")
      .upload(storagePath, buffer, {
        contentType: file.type || "application/octet-stream",
        upsert: true,
      });

    if (error) {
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

// Rename a folder or move a file between folders
export async function PATCH(req: NextRequest) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json();
    const supabase = createAdminClient();

    if (body?.action === "renameFolder") {
      const oldName = sanitizeFolderName(body?.oldFolderName || "");
      const newName = sanitizeFolderName(body?.newFolderName || "");

      if (
        !oldName ||
        !newName ||
        RESERVED_STORAGE_FOLDERS.has(oldName) ||
        RESERVED_STORAGE_FOLDERS.has(newName)
      ) {
        return NextResponse.json(
          { error: "Valid old and new folder names are required." },
          { status: 400 }
        );
      }

      if (oldName === newName) {
        return NextResponse.json({ success: true, folderName: newName });
      }

      const { data: files, error: listError } = await supabase.storage
        .from("study-materials")
        .list(oldName, { limit: 100 });

      if (listError) {
        return NextResponse.json({ error: listError.message }, { status: 500 });
      }

      const items = (files || []).filter((f) => f.id !== null);
      for (const item of items) {
        const { error: moveErr } = await supabase.storage
          .from("study-materials")
          .move(`${oldName}/${item.name}`, `${newName}/${item.name}`);
        if (moveErr) {
          return NextResponse.json({ error: moveErr.message }, { status: 500 });
        }
      }

      return NextResponse.json({ success: true, folderName: newName });
    }

    if (body?.action === "moveFile") {
      const storagePath = String(body?.storagePath || "");
      const targetFolder =
        body?.targetFolder && body.targetFolder !== "General"
          ? sanitizeFolderName(String(body.targetFolder))
          : "";

      if (!storagePath) {
        return NextResponse.json(
          { error: "storagePath is required." },
          { status: 400 }
        );
      }

      const baseFileName = storagePath.includes("/")
        ? storagePath.split("/").pop()!
        : storagePath;
      const newPath = targetFolder
        ? `${targetFolder}/${baseFileName}`
        : baseFileName;

      if (storagePath === newPath) {
        return NextResponse.json({ success: true, storagePath: newPath });
      }

      const { error: moveErr } = await supabase.storage
        .from("study-materials")
        .move(storagePath, newPath);

      if (moveErr) {
        return NextResponse.json({ error: moveErr.message }, { status: 500 });
      }

      return NextResponse.json({ success: true, storagePath: newPath });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to update folder or file" },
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
    const folderName = searchParams.get("folderName");
    const supabase = createAdminClient();

    if (folderName) {
      const cleanFolder = sanitizeFolderName(folderName);
      if (!cleanFolder || RESERVED_STORAGE_FOLDERS.has(cleanFolder)) {
        return NextResponse.json(
          { error: "Invalid folder name" },
          { status: 400 }
        );
      }

      const { data: files, error: listErr } = await supabase.storage
        .from("study-materials")
        .list(cleanFolder, { limit: 100 });

      if (listErr) {
        return NextResponse.json({ error: listErr.message }, { status: 500 });
      }

      const pathsToRemove = (files || [])
        .filter((f) => f.id !== null)
        .map((f) => `${cleanFolder}/${f.name}`);

      if (pathsToRemove.length > 0) {
        const { error: remErr } = await supabase.storage
          .from("study-materials")
          .remove(pathsToRemove);
        if (remErr) {
          return NextResponse.json({ error: remErr.message }, { status: 500 });
        }
      }

      return NextResponse.json({ success: true, message: "Folder removed" });
    }

    if (!fileName) {
      return NextResponse.json(
        { error: "File name or folder name is required" },
        { status: 400 }
      );
    }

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
