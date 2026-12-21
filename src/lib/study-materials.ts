import type { SupabaseClient } from "@supabase/supabase-js";

export const RESERVED_STORAGE_FOLDERS = new Set([
  "question-images",
  "temp-extract",
]);

export interface StudyMaterialRecord {
  id: string;
  name: string;
  storagePath: string;
  folder: string;
  size: string;
  createdAt: string | null;
  url: string;
  category: string;
}

export interface StudyFolderRecord {
  name: string;
  fileCount: number;
}

export function sanitizeFolderName(raw: string): string {
  return raw
    .trim()
    .replace(/[/\\<>:"|?*]+/g, " ")
    .replace(/\s+/g, " ")
    .slice(0, 60);
}

export function detectMaterialCategory(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.includes("syllabus")) return "Syllabus Guide";
  if (lower.includes("book") || lower.includes("textbook"))
    return "Reference Book";
  if (
    lower.includes("question") ||
    lower.includes("bank") ||
    lower.includes("pyq")
  )
    return "Question Bank";
  if (lower.includes("formula") || lower.includes("sheet"))
    return "Formula Sheet";
  return "Reference Notes";
}

export async function listStudyMaterialsAndFolders(
  supabase: SupabaseClient
): Promise<{
  folders: StudyFolderRecord[];
  materials: StudyMaterialRecord[];
}> {
  const { data: rootEntries, error } = await supabase.storage
    .from("study-materials")
    .list("", {
      limit: 100,
      sortBy: { column: "created_at", order: "desc" },
    });

  if (error) {
    throw new Error(error.message);
  }

  const entries = rootEntries || [];
  const rootFiles = entries.filter(
    (e) => e.id !== null && e.metadata !== null && e.name !== ".keep"
  );
  const userFolders = entries.filter(
    (e) =>
      (e.id === null || e.metadata === null) &&
      !RESERVED_STORAGE_FOLDERS.has(e.name)
  );

  const mapFile = (file: any, folderName: string): StudyMaterialRecord => {
    const storagePath = folderName ? `${folderName}/${file.name}` : file.name;
    const { data } = supabase.storage
      .from("study-materials")
      .getPublicUrl(storagePath);

    const sizeInMB = file.metadata?.size
      ? (file.metadata.size / (1024 * 1024)).toFixed(2) + " MB"
      : "File";

    return {
      id: storagePath,
      name: file.name.replace(/^\d+_/, ""),
      storagePath,
      folder: folderName || "General",
      size: sizeInMB,
      createdAt: file.created_at || null,
      url: data.publicUrl,
      category: detectMaterialCategory(file.name),
    };
  };

  const materials: StudyMaterialRecord[] = rootFiles.map((f) => mapFile(f, ""));
  const folders: StudyFolderRecord[] = [];

  await Promise.all(
    userFolders.map(async (folder) => {
      const { data: folderFiles } = await supabase.storage
        .from("study-materials")
        .list(folder.name, {
          limit: 100,
          sortBy: { column: "created_at", order: "desc" },
        });

      const realFiles = (folderFiles || []).filter(
        (f) => f.id !== null && f.metadata !== null && f.name !== ".keep"
      );

      folders.push({
        name: folder.name,
        fileCount: realFiles.length,
      });

      realFiles.forEach((f) => {
        materials.push(mapFile(f, folder.name));
      });
    })
  );

  folders.sort((a, b) => a.name.localeCompare(b.name));
  materials.sort((a, b) => {
    if (a.createdAt && b.createdAt) {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
    return 0;
  });

  return { folders, materials };
}
