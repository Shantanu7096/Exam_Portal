"use client";

import React, { useState, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import {
  Sparkles,
  X,
  Send,
  Trash2,
  Bot,
  User,
  Loader2,
  BookOpen,
  Calendar,
  HelpCircle,
  Code2,
} from "lucide-react";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

const STARTER_PROMPTS = [
  {
    label: "Build a study plan",
    icon: Calendar,
    prompt: "Look at my active exams and build a focused study plan for me.",
  },
  {
    label: "Study materials guide",
    icon: BookOpen,
    prompt: "Which study materials are available in the library and how should I use them?",
  },
  {
    label: "Quiz me on Aptitude",
    icon: HelpCircle,
    prompt: "Give me 2 Quantitative Aptitude practice questions with step-by-step solutions after I try.",
  },
  {
    label: "Explain Pseudocode & DSA",
    icon: Code2,
    prompt: "Explain common pseudocode tracing tricks and time complexity shortcuts for placement tests.",
  },
];

export default function StudentCopilot() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Hide Copilot during live proctored exams to maintain exam integrity
  const isExamRoute = pathname?.startsWith("/student/exam/");

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "i" && !isExamRoute) {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isExamRoute]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  if (isExamRoute) {
    return null;
  }

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || loading) return;

    const updatedMessages: ChatMessage[] = [
      ...messages,
      { role: "user", content: text },
    ];
    setMessages(updatedMessages);
    if (!textOverride) setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/student/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: updatedMessages }),
      });

      const rawText = await res.text();
      let data: any = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        throw new Error(rawText || "Invalid response from Copilot.");
      }

      if (!res.ok) {
        throw new Error(data.error || "Failed to get Copilot response.");
      }

      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.reply || "No response received." },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `Sorry, I ran into an error: ${err?.message || "Unable to respond right now."}`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage();
  };

  return (
    <>
      {/* Floating Copilot Toggle Button */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="fixed bottom-6 right-6 z-40 flex items-center space-x-2.5 px-4 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-full shadow-xl shadow-indigo-600/30 transition transform hover:scale-105"
          title="Open Study Copilot (Ctrl+I)"
        >
          <Sparkles className="w-5 h-5" />
          <span className="text-sm font-bold tracking-tight">Study Copilot</span>
          <span className="hidden sm:inline-block text-[10px] bg-white/20 px-1.5 py-0.5 rounded font-mono">
            Ctrl+I
          </span>
        </button>
      )}

      {/* VS Code Copilot-style Right Slide-Over Panel */}
      {isOpen && (
        <aside className="fixed inset-y-0 right-0 z-50 w-full sm:w-[420px] bg-slate-950 text-slate-100 border-l border-slate-800 shadow-2xl flex flex-col font-sans">
          {/* Header */}
          <div className="h-14 px-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/90 shrink-0">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white leading-tight">
                  Study Copilot
                </h2>
                <p className="text-[10px] text-indigo-300">
                  AI Exam & Placement Guide
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-1.5">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-md transition"
                  title="Clear conversation"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-md transition"
                title="Close Copilot"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Chat Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.length === 0 ? (
              <div className="py-6 space-y-5">
                <div className="text-center space-y-2">
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                    <Bot className="w-6 h-6" />
                  </div>
                  <h3 className="text-base font-bold text-white">
                    How can I help you prepare?
                  </h3>
                  <p className="text-xs text-slate-400 max-w-xs mx-auto leading-relaxed">
                    Ask me to explain tough topics, recommend portal study
                    materials, build a revision plan, or quiz you.
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-1">
                    Suggested Prompts
                  </p>
                  {STARTER_PROMPTS.map((item, idx) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => sendMessage(item.prompt)}
                        className="w-full text-left p-3 rounded-xl bg-slate-900 hover:bg-slate-800/90 border border-slate-800 hover:border-indigo-500/40 transition flex items-start space-x-3 group"
                      >
                        <Icon className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5 group-hover:text-indigo-300" />
                        <div>
                          <div className="text-xs font-semibold text-slate-200">
                            {item.label}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                            {item.prompt}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              messages.map((msg, i) => (
                <div
                  key={i}
                  className={`flex items-start space-x-2.5 ${
                    msg.role === "user" ? "flex-row-reverse space-x-reverse" : ""
                  }`}
                >
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      msg.role === "user"
                        ? "bg-blue-600 text-white"
                        : "bg-indigo-600/20 border border-indigo-500/30 text-indigo-300"
                    }`}
                  >
                    {msg.role === "user" ? (
                      <User className="w-3.5 h-3.5" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                  </div>

                  <div
                    className={`max-w-[82%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                      msg.role === "user"
                        ? "bg-blue-600 text-white"
                        : "bg-slate-900 border border-slate-800 text-slate-200"
                    }`}
                  >
                    {msg.content}
                  </div>
                </div>
              ))
            )}

            {loading && (
              <div className="flex items-center space-x-2 text-xs text-indigo-300 px-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Study Copilot is thinking...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={handleSubmit}
            className="p-3 border-t border-slate-800 bg-slate-900/90 shrink-0"
          >
            <div className="flex items-end space-x-2 bg-slate-950 border border-slate-700 focus-within:border-indigo-500 rounded-xl p-2">
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder="Ask Study Copilot anything... (Enter to send)"
                className="flex-1 bg-transparent text-xs text-slate-100 placeholder-slate-500 resize-none outline-none px-1 py-0.5"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="p-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-lg transition shrink-0"
                title="Send message"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        </aside>
      )}
    </>
  );
}
