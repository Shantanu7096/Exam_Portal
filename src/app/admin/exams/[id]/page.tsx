"use client";

import React, { useState, useEffect, useRef } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  Plus,
  Trash2,
  ArrowLeft,
  Play,
  Image as ImageIcon,
  Sparkles,
  UploadCloud,
  Loader2,
  X,
  CheckCircle2,
} from "lucide-react";
import { Question } from "@/types/exam";
import { createClient } from "@/lib/supabase/client";
import {
  parseQuestionContent,
  formatQuestionWithImage,
} from "@/lib/question-format";

interface ExtractedQuestion {
  question_text: string;
  type: "mcq" | "essay";
  options: string[];
  correct_answer: string;
  explanation?: string;
}

async function compressImageToBase64(
  file: File
): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        const maxDim = 1600;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas context unavailable."));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
        resolve({ base64: dataUrl, mimeType: "image/jpeg" });
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export default function ExamQuestionEditorPage() {
  const params = useParams();
  const examId = params?.id as string;

  const [exam, setExam] = useState<any>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // New question form state
  const [qType, setQType] = useState<"mcq" | "essay">("mcq");
  const [questionText, setQuestionText] = useState("");
  const [options, setOptions] = useState(["", "", "", ""]);
  const [correctAnswer, setCorrectAnswer] = useState("");
  const [explanation, setExplanation] = useState("");
  const [marks, setMarks] = useState(1);
  const [negativeMarks, setNegativeMarks] = useState(0.25);
  const [isAdding, setIsAdding] = useState(false);

  // Image upload / AI extraction state
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [selectedImageFile, setSelectedImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [attachedImageUrl, setAttachedImageUrl] = useState<string | null>(null);
  const [extractingImage, setExtractingImage] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [extractedBatch, setExtractedBatch] = useState<ExtractedQuestion[]>([]);
  const [savingBatch, setSavingBatch] = useState(false);
  const [imageStatusMsg, setImageStatusMsg] = useState<string | null>(null);

  const fetchExamAndQuestions = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/admin/exams/${examId}/questions`);
      if (res.ok) {
        const data = await res.json();
        setExam(data.exam);
        setQuestions(data.questions || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (examId) fetchExamAndQuestions();
  }, [examId]);

  useEffect(() => {
    return () => {
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    };
  }, [imagePreviewUrl]);

  const isPdfFile = (file: File | null) =>
    Boolean(
      file &&
        (file.type === "application/pdf" ||
          file.name.toLowerCase().endsWith(".pdf"))
    );

  const handleImageSelect = (file: File | null) => {
    if (!file) return;
    const isPdf = isPdfFile(file);
    if (!file.type.startsWith("image/") && !isPdf) {
      alert("Please select a valid image (PNG, JPG, WEBP) or PDF file.");
      return;
    }
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setSelectedImageFile(file);
    setImagePreviewUrl(isPdf ? "PDF_SELECTED" : URL.createObjectURL(file));
    setImageStatusMsg(null);
    setExtractedBatch([]);
  };

  const clearSelectedImage = () => {
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setSelectedImageFile(null);
    setImagePreviewUrl(null);
    setExtractedBatch([]);
    setImageStatusMsg(null);
    if (imageInputRef.current) imageInputRef.current.value = "";
  };

  const loadQuestionIntoForm = (q: ExtractedQuestion) => {
    setQType(q.type === "essay" ? "essay" : "mcq");
    setQuestionText(q.question_text || "");
    if (q.type !== "essay") {
      const padded = [
        q.options?.[0] || "",
        q.options?.[1] || "",
        q.options?.[2] || "",
        q.options?.[3] || "",
      ];
      setOptions(padded);
    } else {
      setOptions(["", "", "", ""]);
    }
    setCorrectAnswer(q.correct_answer || "");
    setExplanation(q.explanation || "");
    setAttachedImageUrl(null);
  };

  const handleExtractWithAI = async () => {
    if (!selectedImageFile) return;
    try {
      setExtractingImage(true);
      setImageStatusMsg(null);

      let payload: any = {};

      if (isPdfFile(selectedImageFile)) {
        const signRes = await fetch("/api/admin/materials", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: selectedImageFile.name,
            fileSize: selectedImageFile.size,
            folder: "temp-extract",
          }),
        });
        const signData = await signRes.json();
        if (!signRes.ok || !signData.path || !signData.token) {
          throw new Error(signData.error || "Failed to initialize PDF upload.");
        }
        const supabase = createClient();
        const { error: upErr } = await supabase.storage
          .from("study-materials")
          .uploadToSignedUrl(signData.path, signData.token, selectedImageFile, {
            contentType: "application/pdf",
            upsert: true,
          });
        if (upErr) throw new Error(upErr.message);

        payload = {
          storagePath: signData.path,
          mimeType: "application/pdf",
        };
      } else {
        const { base64, mimeType } = await compressImageToBase64(selectedImageFile);
        payload = { imageBase64: base64, mimeType };
      }

      const res = await fetch("/api/admin/extract-questions-from-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const rawText = await res.text();
      let data: any = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        throw new Error(rawText || "Invalid response from extraction API.");
      }

      if (!res.ok) {
        throw new Error(data.error || "Failed to extract questions.");
      }

      const found: ExtractedQuestion[] = data.questions || [];
      if (found.length === 1) {
        loadQuestionIntoForm(found[0]);
        setImageStatusMsg(
          "1 question extracted and filled into the form below. Review and click Add Question."
        );
      } else if (found.length > 1) {
        setExtractedBatch(found);
        setImageStatusMsg(
          `Extracted ${found.length} questions! You can add all at once or load any into the form.`
        );
      }
    } catch (err: any) {
      alert("AI Extraction Error: " + (err?.message || "Failed to extract"));
    } finally {
      setExtractingImage(false);
    }
  };

  const handleSaveBatch = async () => {
    if (extractedBatch.length === 0) return;
    try {
      setSavingBatch(true);
      let addedCount = 0;
      for (const q of extractedBatch) {
        const type = q.type === "essay" ? "essay" : "mcq";
        const opts =
          type === "mcq"
            ? [
                q.options?.[0] || "Option A",
                q.options?.[1] || "Option B",
                q.options?.[2] || "Option C",
                q.options?.[3] || "Option D",
              ]
            : null;

        const res = await fetch(`/api/admin/exams/${examId}/questions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            questionText: formatQuestionWithImage(
              null,
              q.question_text,
              q.explanation || null
            ),
            type,
            options: opts,
            correctAnswer: q.correct_answer || (opts ? opts[0] : "Model Answer"),
            marks,
            negativeMarks: type === "mcq" ? negativeMarks : 0,
          }),
        });
        if (res.ok) addedCount++;
      }

      setExtractedBatch([]);
      clearSelectedImage();
      await fetchExamAndQuestions();
      alert(`Successfully added ${addedCount} extracted questions to the exam!`);
    } catch (err: any) {
      alert("Batch save error: " + err.message);
    } finally {
      setSavingBatch(false);
    }
  };

  const handleAttachImageDirectly = async () => {
    if (!selectedImageFile) return;
    try {
      setUploadingImage(true);
      setImageStatusMsg(null);

      // 1. Get signed upload URL for question-images folder
      const res = await fetch("/api/admin/materials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: selectedImageFile.name,
          fileSize: selectedImageFile.size,
          folder: "question-images",
        }),
      });

      const rawText = await res.text();
      let data: any = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        throw new Error(rawText || "Failed to initialize image upload.");
      }

      if (!res.ok || !data.path || !data.token || !data.publicUrl) {
        throw new Error(data.error || "Failed to get upload URL.");
      }

      // 2. Upload directly to Supabase Storage
      const supabase = createClient();
      const { error: uploadError } = await supabase.storage
        .from("study-materials")
        .uploadToSignedUrl(data.path, data.token, selectedImageFile, {
          contentType: selectedImageFile.type || "image/jpeg",
          upsert: true,
        });

      if (uploadError) {
        throw new Error(uploadError.message);
      }

      setAttachedImageUrl(data.publicUrl);
      if (!questionText.trim()) {
        setQuestionText("Refer to the image above and answer the question.");
      }
      setImageStatusMsg(
        "Image attached to this question! Set the options/answer below and click Add Question."
      );
      clearSelectedImage();
    } catch (err: any) {
      alert("Image upload error: " + (err?.message || "Failed to upload image"));
    } finally {
      setUploadingImage(false);
    }
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionText.trim() && !attachedImageUrl) {
      alert("Please enter question text or attach an image.");
      return;
    }

    if (qType === "mcq") {
      if (options.some((opt) => !opt.trim())) {
        alert("Please provide all 4 options for MCQ.");
        return;
      }
      if (!correctAnswer.trim()) {
        alert("Please specify the correct answer matching one of the options.");
        return;
      }
    }

    const finalQuestionText = formatQuestionWithImage(
      attachedImageUrl,
      questionText,
      explanation
    );

    try {
      setIsAdding(true);
      const res = await fetch(`/api/admin/exams/${examId}/questions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionText: finalQuestionText,
          type: qType,
          options: qType === "mcq" ? options : null,
          correctAnswer,
          marks,
          negativeMarks: qType === "mcq" ? negativeMarks : 0,
        }),
      });

      if (res.ok) {
        setQuestionText("");
        setOptions(["", "", "", ""]);
        setCorrectAnswer("");
        setExplanation("");
        setAttachedImageUrl(null);
        setImageStatusMsg(null);
        fetchExamAndQuestions();
      } else {
        const err = await res.json();
        alert(err.error || "Failed to add question");
      }
    } catch (e: any) {
      alert("Error: " + e.message);
    } finally {
      setIsAdding(false);
    }
  };

  const handleDeleteQuestion = async (questionId: string) => {
    if (!window.confirm("Are you sure you want to delete this question?")) return;

    try {
      const res = await fetch(
        `/api/admin/exams/${examId}/questions?questionId=${questionId}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        setQuestions((prev) => prev.filter((q) => q.id !== questionId));
      }
    } catch (e) {
      console.error(e);
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-slate-500">
        Loading exam questions...
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      {/* Top Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <Link
            href="/admin/exams"
            className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50 transition"
          >
            <ArrowLeft className="w-4 h-4 text-slate-600" />
          </Link>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-xl font-bold text-slate-900">{exam?.title}</h1>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-700 uppercase">
                {exam?.type}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Duration: {exam?.duration} mins • Total Questions: {questions.length}
            </p>
          </div>
        </div>

        <Link
          href={`/student/exam/${examId}`}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold uppercase tracking-wider shadow transition flex items-center space-x-1.5"
        >
          <Play className="w-3.5 h-3.5" />
          <span>Launch Live Simulator</span>
        </Link>
      </div>

      {/* Main Grid: Left Questions List, Right Add Question Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Existing Questions (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Exam Questions ({questions.length})
            </h2>
          </div>

          {questions.length === 0 ? (
            <div className="bg-white p-8 rounded-xl border border-slate-200 text-center text-slate-400 text-sm">
              No questions in this exam yet. Use the form on the right to manually add
              questions or upload a question image.
            </div>
          ) : (
            questions.map((q, idx) => {
              const parsed = parseQuestionContent(q.question_text);
              return (
                <div
                  key={q.id}
                  className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm relative group"
                >
                  <div className="flex items-start justify-between gap-4 mb-3">
                    <div className="flex items-center space-x-2">
                      <span className="w-6 h-6 rounded bg-slate-900 text-white text-xs font-bold flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Type: {q.type}
                      </span>
                      {parsed.imageUrl && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 bg-purple-100 text-purple-700 rounded">
                          Image Question
                        </span>
                      )}
                    </div>

                    <div className="flex items-center space-x-3">
                      <span className="text-xs font-semibold text-emerald-600">
                        +{q.marks} / -{q.negative_marks}
                      </span>
                      <button
                        onClick={() => handleDeleteQuestion(q.id)}
                        className="text-slate-400 hover:text-rose-600 transition"
                        title="Delete Question"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {parsed.imageUrl && (
                    <div className="mb-3 rounded-lg overflow-hidden border border-slate-200 bg-slate-50">
                      <img
                        src={parsed.imageUrl}
                        alt={`Question ${idx + 1}`}
                        className="max-h-64 w-auto mx-auto object-contain"
                      />
                    </div>
                  )}

                  {parsed.text && (
                    <div className="text-sm text-slate-900 font-medium whitespace-pre-wrap leading-relaxed mb-4">
                      {parsed.text}
                    </div>
                  )}

                  {q.type === "mcq" && q.options_json && (
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {q.options_json.map((opt, oIdx) => {
                        const isCorrect =
                          opt.trim().toLowerCase() ===
                          q.correct_answer.trim().toLowerCase();
                        return (
                          <div
                            key={oIdx}
                            className={`p-2 rounded border ${
                              isCorrect
                                ? "bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold"
                                : "bg-slate-50 border-slate-200 text-slate-700"
                            }`}
                          >
                            {opt} {isCorrect && "✓ (Correct)"}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {q.type === "essay" && (
                    <div className="text-xs bg-amber-50 p-2.5 rounded border border-amber-200 text-amber-900">
                      <strong>Model / Benchmark Key:</strong> {q.correct_answer}
                    </div>
                  )}

                  {parsed.explanation && (
                    <div className="mt-2.5 text-xs bg-indigo-50 p-2.5 rounded border border-indigo-200 text-indigo-900">
                      <strong>Post-Test Explanation:</strong> {parsed.explanation}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Add Question Form + Image Assistant (5 cols) */}
        <div className="lg:col-span-5 space-y-5">
          {/* Image-to-Question Assistant */}
          <div className="bg-gradient-to-br from-purple-50 to-blue-50 p-5 rounded-xl border border-purple-200 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center space-x-1.5">
                <ImageIcon className="w-4 h-4 text-purple-600" />
                <span>Image / PDF Question Assistant</span>
              </h3>
              <span className="text-[10px] font-semibold bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full">
                AI OCR or Direct Image
              </span>
            </div>
            <p className="text-xs text-slate-600 mb-3">
              Upload a question image or PDF (even with answers at the end). Extract
              questions &amp; solutions with AI, or attach an image directly as a question.
            </p>

            {!imagePreviewUrl ? (
              <div
                onClick={() => imageInputRef.current?.click()}
                className="border-2 border-dashed border-purple-300 hover:border-purple-500 bg-white/80 rounded-lg p-4 text-center cursor-pointer transition"
              >
                <UploadCloud className="w-6 h-6 text-purple-500 mx-auto mb-1.5" />
                <p className="text-xs font-semibold text-slate-700">
                  Click to upload question Image or PDF
                </p>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  PNG, JPG, WEBP, or PDF supported
                </p>
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*,application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => handleImageSelect(e.target.files?.[0] || null)}
                />
              </div>
            ) : (
              <div className="space-y-3">
                <div className="relative rounded-lg overflow-hidden border border-purple-200 bg-white">
                  {imagePreviewUrl === "PDF_SELECTED" ? (
                    <div className="p-4 text-center bg-purple-50/50">
                      <p className="text-xs font-bold text-slate-800 truncate">
                        {selectedImageFile?.name}
                      </p>
                      <p className="text-[10px] text-purple-700 mt-0.5">
                        PDF ready for AI question &amp; answer extraction
                      </p>
                    </div>
                  ) : (
                    <img
                      src={imagePreviewUrl}
                      alt="Selected question"
                      className="max-h-44 w-full object-contain bg-slate-50"
                    />
                  )}
                  <button
                    type="button"
                    onClick={clearSelectedImage}
                    className="absolute top-2 right-2 p-1 bg-slate-900/75 text-white rounded-full hover:bg-slate-900"
                    title="Remove file"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className={`grid gap-2 ${imagePreviewUrl === "PDF_SELECTED" ? "grid-cols-1" : "grid-cols-2"}`}>
                  <button
                    type="button"
                    onClick={handleExtractWithAI}
                    disabled={extractingImage || uploadingImage}
                    className="py-2 px-2.5 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white rounded-lg text-[11px] font-bold flex items-center justify-center space-x-1.5 transition shadow-sm"
                  >
                    {extractingImage ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {extractingImage ? "Extracting..." : "Extract with AI"}
                    </span>
                  </button>

                  {imagePreviewUrl !== "PDF_SELECTED" && (
                    <button
                      type="button"
                      onClick={handleAttachImageDirectly}
                      disabled={uploadingImage || extractingImage}
                      className="py-2 px-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-[11px] font-bold flex items-center justify-center space-x-1.5 transition shadow-sm"
                    >
                      {uploadingImage ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ImageIcon className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {uploadingImage ? "Attaching..." : "Use as Image Q"}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {imageStatusMsg && (
              <div className="mt-3 p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] text-emerald-800 flex items-start space-x-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span>{imageStatusMsg}</span>
              </div>
            )}

            {extractedBatch.length > 0 && (
              <div className="mt-3 bg-white border border-purple-200 rounded-lg p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    Extracted ({extractedBatch.length})
                  </span>
                  <button
                    type="button"
                    onClick={handleSaveBatch}
                    disabled={savingBatch}
                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded text-[11px] font-bold transition"
                  >
                    {savingBatch ? "Adding All..." : "Add All to Exam"}
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto space-y-2.5 pr-1">
                  {extractedBatch.map((item, i) => (
                    <div
                      key={i}
                      className="p-2.5 bg-slate-50 border border-slate-200 rounded text-[11px] space-y-1.5"
                    >
                      <p className="font-semibold text-slate-800 line-clamp-3">
                        {i + 1}. {item.question_text}
                      </p>
                      {item.type === "mcq" && item.options?.length > 0 && (
                        <div className="grid grid-cols-2 gap-1 text-[10px]">
                          {item.options.map((opt, oIdx) => {
                            const isAns =
                              opt.trim().toLowerCase() ===
                              (item.correct_answer || "").trim().toLowerCase();
                            return (
                              <span
                                key={oIdx}
                                className={`px-1.5 py-0.5 rounded border truncate ${
                                  isAns
                                    ? "bg-emerald-50 border-emerald-300 text-emerald-800 font-bold"
                                    : "bg-white border-slate-200 text-slate-600"
                                }`}
                              >
                                {opt} {isAns ? "✓" : ""}
                              </span>
                            );
                          })}
                        </div>
                      )}
                      {item.explanation && (
                        <p className="text-[10px] text-indigo-800 bg-indigo-50 border border-indigo-100 rounded p-1.5 line-clamp-2">
                          <strong>Explanation:</strong> {item.explanation}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => loadQuestionIntoForm(item)}
                        className="text-blue-600 hover:underline font-semibold text-[10px]"
                      >
                        Load into manual form
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Manual Question Form */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm sticky top-24">
            <h3 className="text-sm font-bold text-slate-900 mb-1 flex items-center space-x-2">
              <Plus className="w-4 h-4 text-blue-600" />
              <span>Add Question</span>
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Write rich pseudocode, multiple options, essay, or image-based questions.
            </p>

            {attachedImageUrl && (
              <div className="mb-4 p-2.5 bg-blue-50 border border-blue-200 rounded-lg">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-bold text-blue-800">
                    Attached Question Image
                  </span>
                  <button
                    type="button"
                    onClick={() => setAttachedImageUrl(null)}
                    className="text-[11px] text-rose-600 hover:underline font-semibold"
                  >
                    Remove
                  </button>
                </div>
                <img
                  src={attachedImageUrl}
                  alt="Attached question"
                  className="max-h-36 w-full object-contain rounded bg-white border border-blue-100"
                />
              </div>
            )}

            <form onSubmit={handleAddQuestion} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                  Question Format
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setQType("mcq")}
                    className={`py-2 text-xs font-bold rounded-lg border transition ${
                      qType === "mcq"
                        ? "bg-blue-50 border-blue-600 text-blue-700"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Multiple Choice (MCQ)
                  </button>
                  <button
                    type="button"
                    onClick={() => setQType("essay")}
                    className={`py-2 text-xs font-bold rounded-lg border transition ${
                      qType === "essay"
                        ? "bg-blue-50 border-blue-600 text-blue-700"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Essay / Code Input
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                  Question Text & Pseudocode {attachedImageUrl ? "(Optional Caption)" : ""}
                </label>
                <textarea
                  rows={4}
                  required={!attachedImageUrl}
                  placeholder={
                    attachedImageUrl
                      ? "Optional instructions or caption for the attached image..."
                      : "Enter problem statement or paste code snippet..."
                  }
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  className="w-full p-3 border border-slate-300 rounded-lg text-xs font-mono focus:ring-2 focus:ring-blue-500 outline-none leading-relaxed"
                />
              </div>

              {qType === "mcq" && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-[11px] font-bold uppercase text-slate-600">
                      4 Options
                    </label>
                    <button
                      type="button"
                      onClick={() => setOptions(["Option A", "Option B", "Option C", "Option D"])}
                      className="text-[10px] font-semibold text-blue-600 hover:underline"
                    >
                      Quick-fill A / B / C / D
                    </button>
                  </div>
                  {options.map((opt, i) => (
                    <input
                      key={i}
                      type="text"
                      required
                      placeholder={`Option ${String.fromCharCode(65 + i)}`}
                      value={opt}
                      onChange={(e) => {
                        const copy = [...options];
                        copy[i] = e.target.value;
                        setOptions(copy);
                      }}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 outline-none"
                    />
                  ))}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                  {qType === "mcq"
                    ? "Correct Answer (Must match an option exactly)"
                    : "Key / Evaluation Criteria"}
                </label>
                <input
                  type="text"
                  required
                  placeholder={
                    qType === "mcq"
                      ? "Paste exact correct option string"
                      : "Core expected concepts or solution"
                  }
                  value={correctAnswer}
                  onChange={(e) => setCorrectAnswer(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded text-xs focus:ring-2 focus:ring-blue-500 outline-none font-medium"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                  Answer Explanation / Solution (Shown to students after test)
                </label>
                <textarea
                  rows={2}
                  placeholder="Optional step-by-step solution or explanation..."
                  value={explanation}
                  onChange={(e) => setExplanation(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded text-xs focus:ring-2 focus:ring-blue-500 outline-none leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Marks
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={marks}
                    onChange={(e) => setMarks(Number(e.target.value))}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 outline-none"
                  />
                </div>
                {qType === "mcq" && (
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                      Negative Marks
                    </label>
                    <input
                      type="number"
                      step={0.25}
                      min={0}
                      value={negativeMarks}
                      onChange={(e) => setNegativeMarks(Number(e.target.value))}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 outline-none"
                    />
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={isAdding}
                className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold uppercase tracking-wider shadow transition mt-2"
              >
                {isAdding ? "Saving Question..." : "Add Question to Exam"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
