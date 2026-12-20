"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import {
  Mic,
  Send,
  Sparkles,
  Play,
  Flag,
  RotateCcw,
  ArrowLeft,
  Loader2,
  Bot,
  User,
  Award,
} from "lucide-react";

interface Message {
  role: "user" | "assistant";
  content: string;
}

const TRACKS = [
  "Technical & DSA",
  "Java & OOPs",
  "Python & Backend",
  "DBMS, OS & Networking",
  "HR & Behavioral",
];

const DIFFICULTIES = ["Easy", "Medium", "Hard"];

export default function MockInterviewPage() {
  const [track, setTrack] = useState(TRACKS[0]);
  const [difficulty, setDifficulty] = useState("Medium");
  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const startInterview = async () => {
    setStarted(true);
    setFinished(false);
    setMessages([]);
    setLoading(true);
    try {
      const res = await fetch("/api/student/mock-interview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ track, difficulty, action: "start" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to start interview");
      setMessages([{ role: "assistant", content: data.reply }]);
    } catch (err: any) {
      alert(err.message);
      setStarted(false);
    } finally {
      setLoading(false);
    }
  };

  const sendAnswer = async (action: "next" | "finish" = "next") => {
    const text =
      action === "finish"
        ? input.trim() || "Please conclude the interview and give my final scorecard."
        : input.trim();
    if (!text || loading) return;

    const nextMessages: Message[] = [...messages, { role: "user", content: text }];
    setMessages(nextMessages);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/student/mock-interview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          track,
          difficulty,
          messages: nextMessages,
          action,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Interview error");
      setMessages((prev) => [...prev, { role: "assistant", content: data.reply }]);
      if (action === "finish") setFinished(true);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setLoading(false);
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

        {started && (
          <button
            type="button"
            onClick={() => {
              setStarted(false);
              setFinished(false);
              setMessages([]);
            }}
            className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center space-x-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>New Interview</span>
          </button>
        )}
      </div>

      {!started ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm space-y-6">
          <div className="flex items-center space-x-3">
            <div className="w-12 h-12 rounded-xl bg-purple-600 text-white flex items-center justify-center shadow-md shadow-purple-600/20">
              <Mic className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900">
                AI Mock Interview Simulator
              </h1>
              <p className="text-sm text-slate-500">
                Practice live technical &amp; HR rounds with instant AI evaluation and scoring.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-2">
                Select Interview Track
              </label>
              <div className="space-y-2">
                {TRACKS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTrack(t)}
                    className={`w-full text-left px-4 py-2.5 rounded-xl border text-sm font-semibold transition ${
                      track === t
                        ? "bg-purple-50 border-purple-600 text-purple-900"
                        : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-6">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 mb-2">
                  Difficulty Level
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {DIFFICULTIES.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDifficulty(d)}
                      className={`py-2.5 rounded-xl border text-xs font-bold transition ${
                        difficulty === d
                          ? "bg-indigo-600 border-indigo-600 text-white shadow"
                          : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-600 space-y-1.5">
                <p className="font-bold text-slate-800 flex items-center space-x-1.5">
                  <Sparkles className="w-4 h-4 text-purple-600" />
                  <span>How it works</span>
                </p>
                <p>• Answer one question at a time in your own words.</p>
                <p>• Get instant feedback, a score out of 10, and follow-ups.</p>
                <p>• Click &ldquo;Finish &amp; Get Scorecard&rdquo; anytime for your final report.</p>
              </div>

              <button
                type="button"
                onClick={startInterview}
                className="w-full py-3.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-sm rounded-xl shadow-lg shadow-purple-600/20 flex items-center justify-center space-x-2 transition"
              >
                <Play className="w-4 h-4" />
                <span>Start {track} Interview</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col h-[72vh]">
          {/* Interview Header */}
          <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
            <div className="flex items-center space-x-3">
              <Bot className="w-5 h-5 text-purple-400" />
              <div>
                <h2 className="text-sm font-bold">{track} Mock Interview</h2>
                <p className="text-[11px] text-slate-400">Difficulty: {difficulty}</p>
              </div>
            </div>

            {!finished && (
              <button
                type="button"
                onClick={() => sendAnswer("finish")}
                disabled={loading || messages.length === 0}
                className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-xs rounded-lg flex items-center space-x-1.5 transition"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Finish &amp; Get Scorecard</span>
              </button>
            )}
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-slate-50">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex items-start space-x-3 ${
                  m.role === "user" ? "flex-row-reverse space-x-reverse" : ""
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    m.role === "user"
                      ? "bg-blue-600 text-white"
                      : "bg-purple-600 text-white"
                  }`}
                >
                  {m.role === "user" ? (
                    <User className="w-4 h-4" />
                  ) : (
                    <Award className="w-4 h-4" />
                  )}
                </div>
                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap shadow-sm ${
                    m.role === "user"
                      ? "bg-blue-600 text-white"
                      : "bg-white border border-slate-200 text-slate-800"
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex items-center space-x-2 text-xs text-purple-600 font-medium">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Interviewer is evaluating your response...</span>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          {!finished && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendAnswer("next");
              }}
              className="p-4 bg-white border-t border-slate-200 flex items-end space-x-3 shrink-0"
            >
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendAnswer("next");
                  }
                }}
                placeholder="Type your interview answer here... (Enter to submit)"
                className="flex-1 p-3 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-purple-500 outline-none resize-none"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="px-5 py-3 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white rounded-xl font-bold text-xs flex items-center space-x-1.5 transition"
              >
                <Send className="w-4 h-4" />
                <span>Answer</span>
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
