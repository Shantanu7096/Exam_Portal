"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Eye,
  Download,
  X,
  ExternalLink,
  FileText,
  Folder,
  Printer,
  Loader2,
} from "lucide-react";
import { markdownToStandaloneHtml } from "@/lib/markdown-renderer";

export interface StudentMaterialDoc {
  name: string;
  url: string;
  size: string;
  category: string;
  folder?: string;
  createdAt?: string | null;
}

interface MaterialCardsGridProps {
  docs: StudentMaterialDoc[];
  folders?: string[];
  variant?: "syllabus" | "material";
}

function getFileType(name: string) {
  const lower = name.toLowerCase();
  if (lower.endsWith(".html") || lower.endsWith(".htm")) return "html";
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) return "markdown";
  if (lower.endsWith(".txt")) return "text";
  if (
    lower.endsWith(".png") ||
    lower.endsWith(".jpg") ||
    lower.endsWith(".jpeg") ||
    lower.endsWith(".webp") ||
    lower.endsWith(".gif") ||
    lower.endsWith(".svg")
  ) {
    return "image";
  }
  if (
    lower.endsWith(".doc") ||
    lower.endsWith(".docx") ||
    lower.endsWith(".ppt") ||
    lower.endsWith(".pptx") ||
    lower.endsWith(".xls") ||
    lower.endsWith(".xlsx")
  ) {
    return "office";
  }
  return "pdf";
}

export default function MaterialCardsGrid({
  docs,
  folders = [],
  variant = "material",
}: MaterialCardsGridProps) {
  const [previewDoc, setPreviewDoc] = useState<StudentMaterialDoc | null>(null);
  const [activeFolder, setActiveFolder] = useState<string>("all");
  const [renderedSrcDoc, setRenderedSrcDoc] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState<boolean>(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const isSyllabus = variant === "syllabus";

  const availableFolders = Array.from(
    new Set([...folders, ...docs.map((d) => d.folder || "General")])
  ).filter((f) => docs.some((d) => (d.folder || "General") === f));

  const visibleDocs =
    activeFolder === "all"
      ? docs
      : docs.filter((d) => (d.folder || "General") === activeFolder);

  // Fetch & render HTML, Markdown, or TXT content as proper HTML srcDoc
  useEffect(() => {
    let cancelled = false;

    async function loadTextDocument() {
      if (!previewDoc) {
        setRenderedSrcDoc(null);
        setPreviewError(null);
        return;
      }

      const kind = getFileType(previewDoc.name);
      if (kind !== "html" && kind !== "markdown" && kind !== "text") {
        setRenderedSrcDoc(null);
        setPreviewError(null);
        return;
      }

      try {
        setLoadingPreview(true);
        setPreviewError(null);
        const res = await fetch(previewDoc.url);
        if (!res.ok) {
          throw new Error(`Failed to load document (${res.status})`);
        }
        const raw = await res.text();
        if (cancelled) return;

        if (kind === "html") {
          setRenderedSrcDoc(raw);
        } else if (kind === "markdown") {
          setRenderedSrcDoc(markdownToStandaloneHtml(raw, previewDoc.name));
        } else {
          // Plain text formatted cleanly for reading & PDF printing
          const escaped = raw
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");
          setRenderedSrcDoc(
            `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>${previewDoc.name}</title><style>body{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre-wrap;line-height:1.65;padding:32px;max-width:860px;margin:0 auto;color:#1e293b;background:#fff;}</style></head><body>${escaped}</body></html>`
          );
        }
      } catch (err: any) {
        if (!cancelled) {
          setPreviewError(err?.message || "Unable to load document preview.");
        }
      } finally {
        if (!cancelled) setLoadingPreview(false);
      }
    }

    loadTextDocument();
    return () => {
      cancelled = true;
    };
  }, [previewDoc]);

  const handleSaveAsPdf = () => {
    if (!previewDoc) return;
    const kind = getFileType(previewDoc.name);

    // For HTML, Markdown, or Text rendered in srcDoc iframe, print the iframe directly
    if (
      (kind === "html" || kind === "markdown" || kind === "text") &&
      iframeRef.current?.contentWindow
    ) {
      iframeRef.current.contentWindow.focus();
      iframeRef.current.contentWindow.print();
      return;
    }

    // For Images, create a temporary hidden print iframe so the user gets "Save as PDF"
    if (kind === "image") {
      const printFrame = document.createElement("iframe");
      printFrame.style.position = "fixed";
      printFrame.style.right = "0";
      printFrame.style.bottom = "0";
      printFrame.style.width = "0";
      printFrame.style.height = "0";
      printFrame.style.border = "0";
      document.body.appendChild(printFrame);

      const doc = printFrame.contentDocument || printFrame.contentWindow?.document;
      if (doc) {
        doc.open();
        doc.write(`<!DOCTYPE html>
<html>
<head>
  <title>${previewDoc.name}</title>
  <style>
    @page { margin: 12mm; }
    body { margin: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; font-family: sans-serif; }
    img { max-width: 100%; max-height: 95vh; object-fit: contain; }
  </style>
</head>
<body>
  <img src="${previewDoc.url}" onload="setTimeout(function(){ window.focus(); window.print(); }, 150);" />
</body>
</html>`);
        doc.close();
        setTimeout(() => {
          if (document.body.contains(printFrame)) {
            document.body.removeChild(printFrame);
          }
        }, 60000);
      }
      return;
    }

    // Fallback for PDFs or Office files
    window.open(previewDoc.url, "_blank", "noopener,noreferrer");
  };

  const getEmbedUrl = (doc: StudentMaterialDoc) => {
    const kind = getFileType(doc.name);
    if (kind === "office") {
      return `https://docs.google.com/gview?url=${encodeURIComponent(
        doc.url
      )}&embedded=true`;
    }
    return doc.url;
  };

  const previewKind = previewDoc ? getFileType(previewDoc.name) : null;
  const supportsSaveAsPdf =
    previewKind === "html" ||
    previewKind === "markdown" ||
    previewKind === "text" ||
    previewKind === "image";

  return (
    <>
      {!isSyllabus && availableFolders.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pb-1">
          <button
            type="button"
            onClick={() => setActiveFolder("all")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition border ${
              activeFolder === "all"
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200"
            }`}
          >
            All Materials ({docs.length})
          </button>
          {availableFolders.map((folderName) => {
            const count = docs.filter(
              (d) => (d.folder || "General") === folderName
            ).length;
            return (
              <button
                key={folderName}
                type="button"
                onClick={() => setActiveFolder(folderName)}
                className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition border ${
                  activeFolder === folderName
                    ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                    : "bg-blue-50/70 text-blue-800 border-blue-200 hover:bg-blue-100"
                }`}
              >
                <Folder className="w-3.5 h-3.5" />
                <span>
                  {folderName} ({count})
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleDocs.map((doc, idx) => (
          <div
            key={idx}
            className={`p-4 rounded-xl border transition flex flex-col justify-between ${
              isSyllabus
                ? "border-emerald-200 bg-emerald-50/30 hover:border-emerald-400"
                : "border-slate-200 bg-slate-50/50 hover:border-blue-300 hover:shadow-sm"
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                      isSyllabus
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-blue-100 text-blue-700"
                    }`}
                  >
                    {isSyllabus ? "Syllabus PDF" : doc.category}
                  </span>
                  {!isSyllabus && doc.folder && doc.folder !== "General" && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-100 text-indigo-700 inline-flex items-center space-x-1">
                      <Folder className="w-2.5 h-2.5" />
                      <span>{doc.folder}</span>
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-slate-400 font-mono shrink-0">
                  {doc.size}
                </span>
              </div>
              <h4 className="font-semibold text-slate-800 text-sm line-clamp-2 leading-snug">
                {doc.name}
              </h4>
            </div>

            <div
              className={`pt-3 mt-3 border-t flex items-center justify-between gap-2 ${
                isSyllabus ? "border-emerald-200/60" : "border-slate-200/60"
              }`}
            >
              <span className="text-[11px] text-slate-400">
                {doc.createdAt
                  ? new Date(doc.createdAt).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })
                  : "Shared"}
              </span>

              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => setPreviewDoc(doc)}
                  className={`inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs font-bold transition shadow-sm ${
                    isSyllabus
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                      : "bg-blue-600 hover:bg-blue-700 text-white"
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>View</span>
                </button>

                <a
                  href={doc.url}
                  download={doc.name}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 hover:bg-slate-100 transition"
                  title="Download original file"
                >
                  <Download className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Document Viewer Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-3 sm:p-6">
          <div className="bg-white rounded-2xl w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200">
            {/* Modal Top Bar */}
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center space-x-3 min-w-0">
                <div className="p-2 bg-blue-600/20 border border-blue-500/30 rounded-lg text-blue-300 shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold truncate">
                    {previewDoc.name}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {previewDoc.category} &bull; {previewDoc.size}
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-2 shrink-0">
                {supportsSaveAsPdf && (
                  <button
                    type="button"
                    onClick={handleSaveAsPdf}
                    disabled={loadingPreview}
                    className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition shadow"
                    title="Print or Save as PDF"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Save as PDF</span>
                  </button>
                )}

                <a
                  href={previewDoc.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hidden sm:inline-flex items-center space-x-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Tab</span>
                </a>

                <a
                  href={previewDoc.url}
                  download={previewDoc.name}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold transition shadow"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>

                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition"
                  title="Close viewer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex-1 bg-slate-100 overflow-hidden flex items-center justify-center">
              {loadingPreview ? (
                <div className="flex items-center space-x-2 text-sm text-slate-600 font-medium">
                  <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
                  <span>Rendering document...</span>
                </div>
              ) : previewError ? (
                <div className="text-center p-6 text-rose-600 text-sm">
                  <p className="font-semibold mb-2">{previewError}</p>
                  <a
                    href={previewDoc.url}
                    download={previewDoc.name}
                    className="text-blue-600 underline text-xs"
                  >
                    Download file instead
                  </a>
                </div>
              ) : previewKind === "image" ? (
                <img
                  src={previewDoc.url}
                  alt={previewDoc.name}
                  className="max-h-full max-w-full object-contain p-4"
                />
              ) : (previewKind === "html" ||
                  previewKind === "markdown" ||
                  previewKind === "text") &&
                renderedSrcDoc !== null ? (
                <iframe
                  ref={iframeRef}
                  srcDoc={renderedSrcDoc}
                  sandbox="allow-scripts allow-same-origin allow-modals"
                  title={previewDoc.name}
                  className="w-full h-full border-0 bg-white"
                />
              ) : (
                <iframe
                  src={getEmbedUrl(previewDoc)}
                  title={previewDoc.name}
                  className="w-full h-full border-0 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
