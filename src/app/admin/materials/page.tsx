"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import {
  BookOpen,
  UploadCloud,
  FileText,
  Trash2,
  Download,
  Sparkles,
  RefreshCw,
  Search,
  Filter,
  CheckCircle2,
  FolderOpen,
  FolderPlus,
  Pencil,
  Folder,
  X,
} from "lucide-react";

interface MaterialItem {
  id: string;
  name: string;
  storagePath: string;
  folder: string;
  size: string;
  createdAt: string | null;
  url: string;
  category: string;
}

interface FolderItem {
  name: string;
  fileCount: number;
}

export default function StudyMaterialsPage() {
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedFolder, setSelectedFolder] = useState("all");

  // Upload Modal State (Multiple files)
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadCategory, setUploadCategory] = useState("Reference Book");
  const [uploadFolder, setUploadFolder] = useState("General");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Folder Create / Rename State
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [editingFolder, setEditingFolder] = useState<string | null>(null);
  const [savingFolder, setSavingFolder] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchMaterials = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/materials", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setMaterials(data.materials || []);
        setFolders(data.folders || []);
      }
    } catch (err) {
      console.error("Failed to load materials:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMaterials();
  }, []);

  const handleSaveFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFolderName.trim();
    if (!clean) return;

    try {
      setSavingFolder(true);
      if (editingFolder) {
        const res = await fetch("/api/admin/materials", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "renameFolder",
            oldFolderName: editingFolder,
            newFolderName: clean,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to rename folder.");
        if (selectedFolder === editingFolder) setSelectedFolder(data.folderName);
      } else {
        const res = await fetch("/api/admin/materials", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "createFolder",
            folderName: clean,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to create folder.");
      }

      setShowFolderModal(false);
      setNewFolderName("");
      setEditingFolder(null);
      await fetchMaterials();
    } catch (err: any) {
      alert("Folder error: " + (err?.message || "Failed to save folder"));
    } finally {
      setSavingFolder(false);
    }
  };

  const handleDeleteFolder = async (folderName: string) => {
    const confirmed = window.confirm(
      `Delete folder "${folderName}" and all files inside it?`
    );
    if (!confirmed) return;

    try {
      const res = await fetch(
        `/api/admin/materials?folderName=${encodeURIComponent(folderName)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        if (selectedFolder === folderName) setSelectedFolder("all");
        await fetchMaterials();
      } else {
        const data = await res.json();
        alert(data.error || "Failed to delete folder.");
      }
    } catch (err: any) {
      alert("Delete folder error: " + err.message);
    }
  };

  const handleMoveFile = async (storagePath: string, targetFolder: string) => {
    try {
      const res = await fetch("/api/admin/materials", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "moveFile",
          storagePath,
          targetFolder,
        }),
      });
      if (res.ok) {
        await fetchMaterials();
      } else {
        const data = await res.json();
        alert(data.error || "Failed to move file.");
      }
    } catch (err: any) {
      alert("Move error: " + err.message);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedFiles.length === 0) {
      alert("Please choose at least one file to upload.");
      return;
    }

    const maxBytes = 50 * 1024 * 1024; // 50 MB per file
    const oversized = selectedFiles.find((f) => f.size > maxBytes);
    if (oversized) {
      alert(`"${oversized.name}" exceeds the 50 MB maximum size limit.`);
      return;
    }

    try {
      setUploading(true);
      const supabase = createClient();
      let successCount = 0;

      for (let i = 0; i < selectedFiles.length; i++) {
        const file = selectedFiles[i];
        setUploadProgress(
          `Uploading ${i + 1} of ${selectedFiles.length}: ${file.name}`
        );

        const res = await fetch("/api/admin/materials", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: file.name,
            fileSize: file.size,
            category: uploadCategory,
            folder: uploadFolder,
          }),
        });

        const rawText = await res.text();
        let data: any = {};
        try {
          data = rawText ? JSON.parse(rawText) : {};
        } catch {
          throw new Error(
            rawText || `Server returned ${res.status} ${res.statusText}`
          );
        }

        if (!res.ok || !data.path || !data.token) {
          throw new Error(data.error || `Failed to initialize upload for ${file.name}.`);
        }

        const { error: uploadError } = await supabase.storage
          .from("study-materials")
          .uploadToSignedUrl(data.path, data.token, file, {
            contentType: file.type || "application/octet-stream",
            upsert: true,
          });

        if (uploadError) {
          throw new Error(uploadError.message || `Failed to upload ${file.name}.`);
        }

        successCount++;
      }

      alert(`Successfully uploaded ${successCount} file(s)!`);
      setShowUploadModal(false);
      setSelectedFiles([]);
      setUploadProgress(null);
      fetchMaterials();
    } catch (err: any) {
      alert("Upload error: " + (err?.message || "Unexpected upload error"));
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  };

  const handleDelete = async (storagePath: string, displayName: string) => {
    const confirmed = window.confirm(
      `Delete ${displayName} from study materials?`
    );
    if (!confirmed) return;

    try {
      setDeletingId(storagePath);
      const res = await fetch(
        `/api/admin/materials?fileName=${encodeURIComponent(storagePath)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        setMaterials((prev) =>
          prev.filter((m) => m.storagePath !== storagePath)
        );
      } else {
        const data = await res.json();
        alert(data.error || "Failed to delete file.");
      }
    } catch (err: any) {
      alert("Delete error: " + err.message);
    } finally {
      setDeletingId(null);
    }
  };

  const categories = [
    "all",
    "Reference Book",
    "Reference Notes",
    "Question Bank",
    "Formula Sheet",
    "Syllabus Guide",
  ];

  const filteredMaterials = materials.filter((item) => {
    const matchesSearch = item.name
      .toLowerCase()
      .includes(searchQuery.toLowerCase());
    const matchesCategory =
      selectedCategory === "all" ||
      item.category.toLowerCase() === selectedCategory.toLowerCase();
    const matchesFolder =
      selectedFolder === "all" ||
      item.folder.toLowerCase() === selectedFolder.toLowerCase();
    return matchesSearch && matchesCategory && matchesFolder;
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center space-x-2.5">
          <div className="p-2 bg-blue-600 rounded-lg text-white shadow-sm">
            <BookOpen className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Study Materials &amp; Folders
            </h1>
            <p className="text-sm text-slate-500">
              Create folders (e.g. Infosys Material, TCS Material), upload multiple
              files at once, and organize syllabus PDFs.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={fetchMaterials}
            className="p-2 text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition shadow-sm"
            title="Refresh list"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>

          <button
            onClick={() => {
              setEditingFolder(null);
              setNewFolderName("");
              setShowFolderModal(true);
            }}
            className="flex items-center space-x-1.5 px-3.5 py-2 bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg text-sm font-semibold transition shadow-sm"
          >
            <FolderPlus className="w-4 h-4 text-blue-600" />
            <span>New Folder</span>
          </button>

          <Link
            href="/admin/exams/new"
            className="flex items-center space-x-1.5 px-3.5 py-2 bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 rounded-lg text-sm font-semibold transition"
          >
            <Sparkles className="w-4 h-4 text-purple-600" />
            <span>Generate Test</span>
          </Link>

          <button
            onClick={() => {
              setUploadFolder(
                selectedFolder !== "all" ? selectedFolder : "General"
              );
              setShowUploadModal(true);
            }}
            className="flex items-center space-x-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm rounded-lg shadow-sm transition"
          >
            <UploadCloud className="w-4 h-4" />
            <span>Upload Files</span>
          </button>
        </div>
      </div>

      {/* Folders Management Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center space-x-1.5">
            <FolderOpen className="w-4 h-4 text-blue-600" />
            <span>Study Material Folders ({folders.length})</span>
          </h2>
          <span className="text-[11px] text-slate-400">
            Click a folder to filter, or edit/rename folders anytime
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSelectedFolder("all")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition border ${
              selectedFolder === "all"
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
            }`}
          >
            All Folders ({materials.length})
          </button>

          <button
            type="button"
            onClick={() => setSelectedFolder("General")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition border ${
              selectedFolder === "General"
                ? "bg-blue-600 text-white border-blue-600"
                : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
            }`}
          >
            General ({materials.filter((m) => m.folder === "General").length})
          </button>

          {folders.map((folder) => (
            <div
              key={folder.name}
              className={`inline-flex items-center rounded-lg border text-xs font-semibold transition ${
                selectedFolder === folder.name
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-blue-50/60 text-blue-900 border-blue-200 hover:bg-blue-100/70"
              }`}
            >
              <button
                type="button"
                onClick={() => setSelectedFolder(folder.name)}
                className="px-3 py-1.5 flex items-center space-x-1.5"
              >
                <Folder className="w-3.5 h-3.5" />
                <span>
                  {folder.name} ({folder.fileCount})
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingFolder(folder.name);
                  setNewFolderName(folder.name);
                  setShowFolderModal(true);
                }}
                className={`p-1.5 border-l ${
                  selectedFolder === folder.name
                    ? "border-blue-500 hover:bg-blue-700"
                    : "border-blue-200 hover:bg-blue-200/70"
                }`}
                title="Rename folder"
              >
                <Pencil className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => handleDeleteFolder(folder.name)}
                className={`p-1.5 rounded-r-lg border-l ${
                  selectedFolder === folder.name
                    ? "border-blue-500 hover:bg-rose-600"
                    : "border-blue-200 hover:bg-rose-100 text-rose-600"
                }`}
                title="Delete folder"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Toolbar & Materials Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search documents or textbooks..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-800"
            />
          </div>

          <div className="flex items-center space-x-2 overflow-x-auto pb-1 md:pb-0">
            <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1 text-xs rounded-lg font-medium whitespace-nowrap transition ${
                  selectedCategory.toLowerCase() === cat.toLowerCase()
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {cat === "all" ? "All Categories" : cat}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">Resource Name</th>
                <th className="py-3 px-4">Folder</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Size</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400">
                    Loading study materials...
                  </td>
                </tr>
              ) : filteredMaterials.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400">
                    No files found in this folder/category. Click &ldquo;Upload Files&rdquo; to add study materials.
                  </td>
                </tr>
              ) : (
                filteredMaterials.map((item) => (
                  <tr
                    key={item.storagePath}
                    className="hover:bg-slate-50/80 transition"
                  >
                    <td className="py-3.5 px-4 font-semibold text-slate-800 flex items-center space-x-2.5">
                      <FileText className="w-4 h-4 text-blue-500 shrink-0" />
                      <span className="truncate max-w-xs">{item.name}</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <select
                        value={item.folder}
                        onChange={(e) =>
                          handleMoveFile(item.storagePath, e.target.value)
                        }
                        className="text-xs px-2 py-1 rounded border border-slate-200 bg-white text-slate-700 font-medium"
                      >
                        <option value="General">General</option>
                        {folders.map((f) => (
                          <option key={f.name} value={f.name}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                        {item.category}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500 font-mono">
                      {item.size}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center space-x-2">
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 text-slate-500 hover:text-blue-600 rounded hover:bg-blue-50 transition"
                          title="Download / View"
                        >
                          <Download className="w-4 h-4" />
                        </a>
                        <button
                          type="button"
                          disabled={deletingId === item.storagePath}
                          onClick={() =>
                            handleDelete(item.storagePath, item.name)
                          }
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50 transition disabled:opacity-40"
                          title="Delete file"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Rename Folder Modal */}
      {showFolderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingFolder ? "Rename Folder" : "Create Study Material Folder"}
              </h3>
              <button
                onClick={() => setShowFolderModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveFolder} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Folder Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Infosys Material, TCS Material, Aptitude"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-800"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowFolderModal(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-100 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingFolder}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold disabled:opacity-50"
                >
                  {savingFolder
                    ? "Saving..."
                    : editingFolder
                    ? "Rename Folder"
                    : "Create Folder"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Multiple File Upload Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 mb-4">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 bg-blue-100 text-blue-600 rounded-lg">
                  <UploadCloud className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    Upload Study Materials
                  </h3>
                  <p className="text-xs text-slate-500">
                    Select one or multiple files (PDF, DOCX, TXT, Images up to 50MB each)
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowUploadModal(false)}
                className="text-slate-400 hover:text-slate-600 text-xl font-bold"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Target Folder
                  </label>
                  <select
                    value={uploadFolder}
                    onChange={(e) => setUploadFolder(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-800"
                  >
                    <option value="General">General (No Folder)</option>
                    {folders.map((f) => (
                      <option key={f.name} value={f.name}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Material Category
                  </label>
                  <select
                    value={uploadCategory}
                    onChange={(e) => setUploadCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-800"
                  >
                    <option value="Reference Book">Reference Book / Textbook</option>
                    <option value="Reference Notes">Lecture Notes / Summaries</option>
                    <option value="Question Bank">Question Bank / PYQs</option>
                    <option value="Formula Sheet">Formula Sheet / Cheat Sheet</option>
                    <option value="Syllabus Guide">Syllabus / Curriculum Guide</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Choose Files (Multiple Supported)
                </label>
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-xl p-5 text-center cursor-pointer transition bg-slate-50 hover:bg-blue-50/30"
                >
                  <UploadCloud className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-slate-700">
                    Click to select one or multiple files
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Supports PDF, DOC, DOCX, TXT, EPUB, PNG, JPG (Up to 50MB each)
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        setSelectedFiles((prev) => [
                          ...prev,
                          ...Array.from(e.target.files!),
                        ]);
                      }
                    }}
                  />
                </div>

                {selectedFiles.length > 0 && (
                  <div className="mt-3 max-h-36 overflow-y-auto space-y-1.5 border border-slate-200 rounded-lg p-2 bg-slate-50">
                    {selectedFiles.map((file, idx) => (
                      <div
                        key={`${file.name}-${idx}`}
                        className="flex items-center justify-between text-xs bg-white px-2.5 py-1.5 rounded border border-slate-200"
                      >
                        <span className="truncate font-medium text-slate-800 max-w-[260px]">
                          {file.name}{" "}
                          <span className="text-slate-400 font-mono">
                            ({(file.size / (1024 * 1024)).toFixed(2)} MB)
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedFiles((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="text-rose-500 hover:text-rose-700"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {uploadProgress && (
                <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-800 font-medium">
                  {uploadProgress}
                </div>
              )}

              <div className="flex justify-end space-x-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setShowUploadModal(false);
                    setSelectedFiles([]);
                  }}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-100 text-sm font-medium transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading || selectedFiles.length === 0}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition disabled:opacity-50 shadow-sm"
                >
                  {uploading
                    ? "Uploading..."
                    : `Upload ${selectedFiles.length || ""} File${
                        selectedFiles.length === 1 ? "" : "s"
                      }`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
