import React from "react";
import Link from "next/link";
import {
  Clock,
  BookCheck,
  Sparkles,
  ChevronRight,
  Shield,
  BookOpen,
  Download,
  Calendar,
  FileText,
  Lock,
  Trophy,
  Mic,
  GraduationCap,
  Medal,
} from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import MaterialCardsGrid from "@/components/student/MaterialCardsGrid";
import { listStudyMaterialsAndFolders } from "@/lib/study-materials";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

function parseExamMetadata(desc: string | null) {
  if (!desc) {
    return {
      summary: "Proctored placement assessment and practice evaluation.",
      isScheduled: false,
      startTime: null,
      endTime: null,
    };
  }
  try {
    if (desc.trim().startsWith("{")) {
      const parsed = JSON.parse(desc);
      return {
        summary:
          parsed.summary ||
          "Proctored placement assessment and practice evaluation.",
        isScheduled: Boolean(parsed.isScheduled),
        startTime: parsed.startTime || null,
        endTime: parsed.endTime || null,
      };
    }
  } catch {}
  return {
    summary: desc,
    isScheduled: false,
    startTime: null,
    endTime: null,
  };
}

interface LeaderboardEntry {
  userId: string;
  name: string;
  testsCompleted: number;
  totalScore: number;
  bestScore: number;
}

export default async function StudentDashboard() {
  const supabase = createAdminClient();

  let exams: any[] = [];
  let studyMaterials: any[] = [];
  let materialFolders: string[] = [];
  let leaderboard: LeaderboardEntry[] = [];
  let myResults: any[] = [];

  try {
    const serverSupabase = await createClient();
    const {
      data: { user },
    } = await serverSupabase.auth.getUser();

    const [examsRes, materialsResult, resultsRes, myResultsRes] = await Promise.all([
      supabase
        .from("exams")
        .select("*")
        .eq("is_active", true)
        .order("created_at", { ascending: false }),
      listStudyMaterialsAndFolders(supabase),
      supabase
        .from("user_exams")
        .select(
          `
          user_id,
          score,
          status,
          profiles (
            id,
            full_name
          )
        `
        )
        .eq("status", "completed")
        .not("score", "is", null),
      user?.id
        ? supabase
            .from("user_exams")
            .select(
              `
              id,
              status,
              score,
              attempts_used,
              completed_at,
              started_at,
              exams (
                id,
                title,
                type,
                total_questions,
                duration
              )
            `
            )
            .eq("user_id", user.id)
            .in("status", ["completed", "disqualified"])
            .order("completed_at", { ascending: false })
            .limit(20)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (!myResultsRes.error && myResultsRes.data) {
      myResults = myResultsRes.data;
    }

    if (!examsRes.error && examsRes.data) {
      exams = examsRes.data;
    }

    studyMaterials = materialsResult.materials;
    materialFolders = materialsResult.folders.map((f) => f.name);

    if (!resultsRes.error && resultsRes.data) {
      const boardMap = new Map<string, LeaderboardEntry>();
      for (const row of resultsRes.data as any[]) {
        const uid = row.user_id;
        if (!uid) continue;
        const score = Number(row.score) || 0;
        const profileName =
          row.profiles?.full_name || `Candidate ${uid.slice(0, 6)}`;
        const existing = boardMap.get(uid);
        if (!existing) {
          boardMap.set(uid, {
            userId: uid,
            name: profileName,
            testsCompleted: 1,
            totalScore: score,
            bestScore: score,
          });
        } else {
          existing.testsCompleted += 1;
          existing.totalScore += score;
          existing.bestScore = Math.max(existing.bestScore, score);
        }
      }
      leaderboard = Array.from(boardMap.values())
        .sort((a, b) => b.totalScore - a.totalScore || b.bestScore - a.bestScore)
        .slice(0, 10);
    }
  } catch (e) {
    console.error("Dashboard fetch error:", e);
  }

  const syllabusDocs = studyMaterials.filter(
    (doc) => doc.category === "Syllabus Guide"
  );
  const resourceDocs = studyMaterials.filter(
    (doc) => doc.category !== "Syllabus Guide"
  );

  const now = new Date();

  return (
    <div className="space-y-8 max-w-7xl mx-auto font-sans">
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 sm:p-8 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/20 text-blue-300 border border-blue-400/30 mb-3">
            <Shield className="w-3.5 h-3.5 mr-1 text-blue-400" />
            Proctored Assessment &amp; Placement Prep
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Welcome to Your Prep Hub
          </h1>
          <p className="text-slate-300 text-sm mt-2 max-w-xl leading-relaxed">
            Access scheduled mock tests, syllabus PDFs, study materials, AI-powered
            mock interviews, and live performance leaderboards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            href="/student/practice"
            className="bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 rounded-xl p-4 border border-white/15 shadow-lg transition flex items-center space-x-3"
          >
            <div className="w-10 h-10 rounded-lg bg-white/15 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="text-[10px] text-blue-100 uppercase font-bold tracking-wider block">
                Topic &amp; Reference AI
              </span>
              <span className="text-sm font-extrabold text-white">
                Custom Practice Test &rarr;
              </span>
            </div>
          </Link>

          <Link
            href="/student/mock-interview"
            className="bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 rounded-xl p-4 border border-white/15 shadow-lg transition flex items-center space-x-3"
          >
            <div className="w-10 h-10 rounded-lg bg-white/15 flex items-center justify-center">
              <Mic className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="text-[10px] text-purple-200 uppercase font-bold tracking-wider block">
                AI Interviewer
              </span>
              <span className="text-sm font-extrabold text-white">
                Start Mock Interview &rarr;
              </span>
            </div>
          </Link>
        </div>
      </div>

      {/* Quick Feature Hub Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <a
          href="#mock-tests"
          className="bg-white border border-slate-200 hover:border-blue-400 rounded-xl p-4 shadow-sm transition flex items-center space-x-3"
        >
          <div className="p-2 rounded-lg bg-blue-50 text-blue-600">
            <BookCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900">Mock Tests</p>
            <p className="text-[11px] text-slate-500">{exams.length} Active</p>
          </div>
        </a>

        <Link
          href="/student/practice"
          className="bg-white border border-slate-200 hover:border-indigo-400 rounded-xl p-4 shadow-sm transition flex items-center space-x-3"
        >
          <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900">Practice Test</p>
            <p className="text-[11px] text-slate-500">Custom AI Topic</p>
          </div>
        </Link>

        <a
          href="#syllabus"
          className="bg-white border border-slate-200 hover:border-emerald-400 rounded-xl p-4 shadow-sm transition flex items-center space-x-3"
        >
          <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900">Syllabus</p>
            <p className="text-[11px] text-slate-500">{syllabusDocs.length} PDFs</p>
          </div>
        </a>

        <a
          href="#materials"
          className="bg-white border border-slate-200 hover:border-amber-400 rounded-xl p-4 shadow-sm transition flex items-center space-x-3"
        >
          <div className="p-2 rounded-lg bg-amber-50 text-amber-600">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900">Study Material</p>
            <p className="text-[11px] text-slate-500">{resourceDocs.length} Files</p>
          </div>
        </a>

        <Link
          href="/student/mock-interview"
          className="bg-white border border-slate-200 hover:border-purple-400 rounded-xl p-4 shadow-sm transition flex items-center space-x-3"
        >
          <div className="p-2 rounded-lg bg-purple-50 text-purple-600">
            <Mic className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900">Mock Interview</p>
            <p className="text-[11px] text-slate-500">AI Live Q&amp;A</p>
          </div>
        </Link>

        <a
          href="#leaderboard"
          className="bg-white border border-slate-200 hover:border-amber-400 rounded-xl p-4 shadow-sm transition flex items-center space-x-3 col-span-2 sm:col-span-1"
        >
          <div className="p-2 rounded-lg bg-amber-50 text-amber-500">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900">Leaderboard</p>
            <p className="text-[11px] text-slate-500">Top {leaderboard.length}</p>
          </div>
        </a>
      </div>

      {/* Mock Tests Section */}
      <section id="mock-tests" className="scroll-mt-20">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              Mock Tests &amp; Scheduled Assessments
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Scheduled tests unlock during designated admin windows. On-demand tests can be launched anytime.
            </p>
          </div>
        </div>

        {exams.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-500">
            <BookCheck className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-700">
              No active assessments available right now.
            </p>
            <p className="text-xs text-slate-400 mt-1">
              When your faculty or admin publishes a test, it will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {exams.map((exam) => {
              const meta = parseExamMetadata(exam.description);
              const isAI = exam.type === "practice";

              let statusBadge = null;
              let buttonText = "Start Test";
              let buttonDisabled = false;

              if (meta.isScheduled && meta.startTime) {
                const start = new Date(meta.startTime);
                const end = meta.endTime ? new Date(meta.endTime) : null;

                if (now < start) {
                  buttonDisabled = true;
                  buttonText = `Starts ${start.toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}`;
                  statusBadge = (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-300">
                      <Calendar className="w-3 h-3 mr-1" />
                      Scheduled:{" "}
                      {start.toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })}{" "}
                      at{" "}
                      {start.toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  );
                } else if (end && now > end) {
                  buttonDisabled = true;
                  buttonText = "Window Closed";
                  statusBadge = (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-300">
                      Expired Window
                    </span>
                  );
                } else {
                  buttonDisabled = false;
                  buttonText = "Enter Live Exam";
                  statusBadge = (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-300 animate-pulse">
                      ● Live Window Open
                    </span>
                  );
                }
              } else {
                statusBadge = (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                    On-Demand Practice
                  </span>
                );
              }

              return (
                <div
                  key={exam.id}
                  className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm hover:shadow-md transition flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wider ${
                          isAI
                            ? "bg-purple-100 text-purple-700 border border-purple-200"
                            : "bg-blue-100 text-blue-700 border border-blue-200"
                        }`}
                      >
                        {isAI ? (
                          <>
                            <Sparkles className="w-3 h-3 mr-1" />
                            AI Practice Test
                          </>
                        ) : (
                          <>
                            <BookCheck className="w-3 h-3 mr-1" />
                            Mock Assessment
                          </>
                        )}
                      </span>

                      <span className="text-xs text-slate-500 flex items-center font-medium">
                        <Clock className="w-3.5 h-3.5 mr-1 text-slate-400" />
                        {exam.duration} Minutes
                      </span>
                    </div>

                    <h3 className="text-lg font-bold text-slate-900 mb-1.5">
                      {exam.title}
                    </h3>

                    <div className="mb-3">{statusBadge}</div>

                    <p className="text-xs text-slate-600 line-clamp-2 mb-4 leading-relaxed">
                      {meta.summary}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                    <div className="text-xs text-slate-500 font-medium">
                      Questions:{" "}
                      <strong className="text-slate-800">
                        {exam.total_questions || 0}
                      </strong>
                    </div>

                    {buttonDisabled ? (
                      <button
                        disabled
                        className="inline-flex items-center px-4 py-2 bg-slate-100 text-slate-400 rounded-lg text-xs font-bold uppercase tracking-wider cursor-not-allowed border border-slate-200"
                      >
                        <Lock className="w-3.5 h-3.5 mr-1.5" />
                        <span>{buttonText}</span>
                      </button>
                    ) : (
                      <Link
                        href={`/exam/${exam.id}`}
                        className="inline-flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold uppercase tracking-wider shadow transition"
                      >
                        <span>{buttonText}</span>
                        <ChevronRight className="w-4 h-4 ml-1" />
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* My Recent Test Results & Scorecards (Mock + Practice Tests) */}
      <section
        id="my-results"
        className="scroll-mt-20 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-indigo-50 border border-indigo-200 rounded-xl text-indigo-700">
              <BookCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                My Test Results &amp; Scorecards
              </h2>
              <p className="text-xs text-slate-500">
                Review your scores, answers, and step-by-step explanations for
                both Mock Tests and Practice Tests.
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 bg-indigo-50 text-indigo-700 rounded-full self-start sm:self-auto">
            {myResults.length} Completed
          </span>
        </div>

        {myResults.length === 0 ? (
          <div className="text-center py-6 text-slate-400">
            <p className="text-xs text-slate-500">
              You haven&apos;t completed any Mock or Practice tests yet. Start a
              test above to see your scorecard here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3 px-4">Assessment</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Score</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Solutions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {myResults.map((r: any) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {r.exams?.title || "Assessment"}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                          r.exams?.type === "practice"
                            ? "bg-purple-100 text-purple-700"
                            : "bg-blue-100 text-blue-700"
                        }`}
                      >
                        {r.exams?.type === "practice" ? "Practice" : "Mock"}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-extrabold text-indigo-700">
                      {r.score ?? 0}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                          r.status === "disqualified"
                            ? "bg-rose-100 text-rose-700"
                            : "bg-emerald-100 text-emerald-700"
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500">
                      {r.completed_at
                        ? new Date(r.completed_at).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })
                        : "—"}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Link
                        href={`/student/results/${r.id}`}
                        className="inline-flex items-center space-x-1 text-xs font-bold text-blue-600 hover:text-blue-800 hover:underline"
                      >
                        <span>View Answers</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Syllabus PDFs Section */}
      <section
        id="syllabus"
        className="scroll-mt-20 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Official Syllabus Documents
              </h2>
              <p className="text-xs text-slate-500">
                Exam syllabus PDFs and curriculum guides uploaded by your administrator.
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-full self-start sm:self-auto">
            {syllabusDocs.length} Syllabus PDFs
          </span>
        </div>

        {syllabusDocs.length === 0 ? (
          <div className="text-center py-6 text-slate-400">
            <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-xs text-slate-500">
              No syllabus PDFs uploaded yet. Syllabus documents added via the Admin Panel will appear here.
            </p>
          </div>
        ) : (
          <MaterialCardsGrid docs={syllabusDocs} variant="syllabus" />
        )}
      </section>

      {/* Study Materials & Reference Books Section */}
      <section
        id="materials"
        className="scroll-mt-20 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-700">
              <BookOpen className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Study Materials &amp; Reference Books
              </h2>
              <p className="text-xs text-slate-500">
                Download textbooks, lecture notes, question banks, and formula sheets.
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 bg-slate-100 text-slate-700 rounded-full self-start sm:self-auto">
            {resourceDocs.length} Documents Available
          </span>
        </div>

        {resourceDocs.length === 0 ? (
          <div className="text-center py-8 text-slate-400">
            <BookOpen className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-xs text-slate-500">
              No study materials published yet.
            </p>
          </div>
        ) : (
          <MaterialCardsGrid
            docs={resourceDocs}
            folders={materialFolders}
            variant="material"
          />
        )}
      </section>

      {/* Live Leaderboard Section */}
      <section
        id="leaderboard"
        className="scroll-mt-20 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-600">
              <Trophy className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Candidate Leaderboard
              </h2>
              <p className="text-xs text-slate-500">
                Live rankings based on completed assessment scores.
              </p>
            </div>
          </div>
        </div>

        {leaderboard.length === 0 ? (
          <div className="text-center py-8 text-slate-400">
            <Medal className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-xs text-slate-500">
              No completed exam scores recorded yet. Complete a mock test to appear on the leaderboard!
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3 px-4">Rank</th>
                  <th className="py-3 px-4">Candidate</th>
                  <th className="py-3 px-4">Tests Completed</th>
                  <th className="py-3 px-4">Best Score</th>
                  <th className="py-3 px-4 text-right">Total Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {leaderboard.map((entry, idx) => (
                  <tr key={entry.userId} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-extrabold text-slate-900">
                      #{idx + 1}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-800">
                      {entry.name}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {entry.testsCompleted}
                    </td>
                    <td className="py-3 px-4 text-emerald-700 font-semibold">
                      {entry.bestScore}
                    </td>
                    <td className="py-3 px-4 text-right font-extrabold text-indigo-600">
                      {entry.totalScore}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
