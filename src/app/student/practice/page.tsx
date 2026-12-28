"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Sparkles,
  Clock,
  HelpCircle,
  BookOpen,
  Play,
  ArrowLeft,
  Loader2,
  Code2,
  Calculator,
} from "lucide-react";

interface ReferenceMaterial {
  id: string;
  name: string;
  storagePath: string;
  folder: string;
  category: string;
  size: string;
}

const CATEGORIES: Record<string, string[]> = {
  "Quantitative Aptitude": [
    "Time and Work",
    "Percentages",
    "Profit and Loss",
    "Speed, Time and Distance",
    "Probability",
    "Number System",
    "Ratios and Proportions",
  ],
  "Logical Reasoning": [
    "Seating Arrangement",
    "Syllogisms",
    "Blood Relations",
    "Coding-Decoding",
    "Number Series",
  ],
  "Verbal & English": [
    "Reading Comprehension",
    "Error Spotting",
    "Para Jumbles",
    "Synonyms & Antonyms",
    "Sentence Completion",
  ],
  "Technical MCQs": [
    "DBMS & SQL",
    "Operating Systems",
    "Computer Networks",
    "OOPs & Data Structures",
  ],
  Coding: [
    "Arrays & Strings",
    "Dynamic Programming",
    "Trees & Graphs",
    "Sorting & Searching",
    "Recursion & Backtracking",
  ],
};

export default function StudentPracticeBuilderPage() {
  const router = useRouter();
  const [category, setCategory] = useState<string>("Quantitative Aptitude");
  const [topic, setTopic] = useState<string>("Time and Work");
  const [selectionMode, setSelectionMode] = useState<"time" | "questions">(
    "time"
  );
  const [timeMinutes, setTimeMinutes] = useState<number>(10);
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [codingMinutesPerQ, setCodingMinutesPerQ] = useState<number>(30);

  const [materials, setMaterials] = useState<ReferenceMaterial[]>([]);
  const [selectedMaterialPath, setSelectedMaterialPath] = useState<string>("");
  const [loadingMaterials, setLoadingMaterials] = useState<boolean>(true);
  const [generating, setGenerating] = useState<boolean>(false);

  const isCoding = category === "Coding";

  useEffect(() => {
    async function loadMaterials() {
      try {
        const res = await fetch("/api/student/practice", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setMaterials(data.materials || []);
        }
      } catch (e) {
        console.error("Failed to load reference books:", e);
      } finally {
        setLoadingMaterials(false);
      }
    }
    loadMaterials();
  }, []);

  // Adjust defaults smoothly when switching between Coding and MCQ categories
  const handleCategoryChange = (nextCategory: string) => {
    setCategory(nextCategory);
    const defaultTopics = CATEGORIES[nextCategory] || [];
    if (defaultTopics.length > 0) {
      setTopic(defaultTopics[0]);
    }
    if (nextCategory === "Coding") {
      setTimeMinutes(30);
      setQuestionCount(1);
    } else {
      if (timeMinutes >= 30 && selectionMode === "time") setTimeMinutes(15);
      if (questionCount <= 2 && selectionMode === "questions")
        setQuestionCount(10);
    }
  };

  // Live calculated values matching backend rules
  const computedQuestions = isCoding
    ? selectionMode === "time"
      ? Math.max(1, Math.floor(timeMinutes / codingMinutesPerQ))
      : questionCount
    : selectionMode === "time"
    ? timeMinutes
    : questionCount;

  const computedDuration = isCoding
    ? selectionMode === "time"
      ? timeMinutes
      : questionCount * codingMinutesPerQ
    : selectionMode === "time"
    ? timeMinutes
    : questionCount;

  const handleStartPractice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) {
      alert("Please select or enter a topic.");
      return;
    }

    try {
      setGenerating(true);
      const res = await fetch("/api/student/practice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          topic: topic.trim(),
          selectionMode,
          timeMinutes,
          questionCount,
          codingMinutesPerQ,
          materialStoragePath: selectedMaterialPath,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate practice test.");
      }

      router.push(`/student/exam/${data.examId}`);
    } catch (err: any) {
      alert("Practice Test Error: " + (err?.message || "Unexpected error"));
      setGenerating(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 font-sans">
      <div className="flex items-center justify-between">
        <Link
          href="/student/dashboard"
          className="inline-flex items-center text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4 mr-1" />
          <span>Back to Prep Hub</span>
        </Link>
      </div>

      <form
        onSubmit={handleStartPractice}
        className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6"
      >
        <div className="flex items-center space-x-3 border-b border-slate-100 pb-5">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              AI Custom Practice Test
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Pick a topic, optionally use your dashboard reference books, and
              choose by time or question count.
            </p>
          </div>
        </div>

        {/* 1. Category */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
            1. Select Subject / Mode
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            {Object.keys(CATEGORIES).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => handleCategoryChange(cat)}
                className={`p-2.5 rounded-xl border text-xs font-bold text-left transition flex items-center space-x-1.5 ${
                  category === cat
                    ? "bg-blue-600 border-blue-600 text-white shadow-sm"
                    : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {cat === "Coding" ? (
                  <Code2 className="w-4 h-4 shrink-0" />
                ) : (
                  <Calculator className="w-4 h-4 shrink-0" />
                )}
                <span className="leading-tight">{cat}</span>
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-500 mt-1.5">
            {isCoding
              ? "Coding Rule: Each coding problem gets 30 to 60 minutes."
              : "Aptitude / Verbal / Reasoning / Technical Rule: 1 minute per question."}
          </p>
        </div>

        {/* 2. Topic */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
            2. Choose or Type Topic
          </label>
          <div className="flex flex-wrap gap-2 mb-3">
            {(CATEGORIES[category] || []).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTopic(t)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition ${
                  topic === t
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <input
            type="text"
            required
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Or enter any custom topic (e.g. Time and Work, Pipes and Cisterns)..."
            className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none"
          />
        </div>

        {/* 3. Reference Book from Dashboard */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2 flex items-center space-x-1.5">
            <BookOpen className="w-3.5 h-3.5 text-amber-600" />
            <span>3. Reference Book / Study Material (Optional)</span>
          </label>
          <select
            value={selectedMaterialPath}
            onChange={(e) => setSelectedMaterialPath(e.target.value)}
            disabled={loadingMaterials}
            className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm bg-white focus:ring-2 focus:ring-blue-500 outline-none"
          >
            <option value="">
              {loadingMaterials
                ? "Loading study materials..."
                : "Auto — Use Gemini AI Topic Knowledge (No specific book)"}
            </option>
            {materials.map((m) => (
              <option key={m.storagePath} value={m.storagePath}>
                [{m.folder}] {m.name} ({m.category})
              </option>
            ))}
          </select>
        </div>

        {/* 4. Select by Time OR Number of Questions */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-700">
              4. Configure by Time or Questions
            </label>
            <div className="inline-flex rounded-lg bg-slate-200 p-1">
              <button
                type="button"
                onClick={() => setSelectionMode("time")}
                className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center space-x-1.5 transition ${
                  selectionMode === "time"
                    ? "bg-white text-blue-600 shadow-sm"
                    : "text-slate-600"
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Select Time</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectionMode("questions")}
                className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center space-x-1.5 transition ${
                  selectionMode === "questions"
                    ? "bg-white text-blue-600 shadow-sm"
                    : "text-slate-600"
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Select Questions</span>
              </button>
            </div>
          </div>

          {isCoding && (
            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>Time per Coding Question (30 – 60 mins)</span>
                <span className="font-mono text-blue-700">
                  {codingMinutesPerQ} mins / question
                </span>
              </div>
              <input
                type="range"
                min={30}
                max={60}
                step={5}
                value={codingMinutesPerQ}
                onChange={(e) => setCodingMinutesPerQ(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </div>
          )}

          {selectionMode === "time" ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Total Practice Time (Minutes)
              </label>
              <input
                type="number"
                min={isCoding ? 30 : 1}
                max={isCoding ? 180 : 60}
                value={timeMinutes}
                onChange={(e) => setTimeMinutes(Number(e.target.value))}
                className="w-full sm:w-48 px-3.5 py-2 border border-slate-300 rounded-lg text-sm font-mono bg-white"
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Number of Questions
              </label>
              <input
                type="number"
                min={1}
                max={isCoding ? 4 : 60}
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                className="w-full sm:w-48 px-3.5 py-2 border border-slate-300 rounded-lg text-sm font-mono bg-white"
              />
            </div>
          )}

          <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs text-blue-900">
            <span>
              <strong>Test Summary:</strong> {computedQuestions} question
              {computedQuestions === 1 ? "" : "s"} &bull;{" "}
              <strong>{computedDuration} minutes</strong> total time
            </span>
            <span className="text-[11px] text-blue-700 font-semibold">
              Answers &amp; solutions shown after completion
            </span>
          </div>
        </div>

        <button
          type="submit"
          disabled={generating}
          className="w-full py-3.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50 text-white font-bold text-sm rounded-xl shadow-lg flex items-center justify-center space-x-2 transition"
        >
          {generating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Generating Your Practice Test with AI...</span>
            </>
          ) : (
            <>
              <Play className="w-4 h-4" />
              <span>
                Generate &amp; Start Practice ({computedQuestions} Qs &bull;{" "}
                {computedDuration} Mins)
              </span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}
