"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Plus, RefreshCw, AlertCircle, ShieldCheck, Trash2, BarChart3, X, Loader2 } from "lucide-react";

interface StudentManagementClientProps {
  initialStudents: any[];
  isSuperAdmin?: boolean;
}

export default function StudentManagementClient({
  initialStudents,
  isSuperAdmin = false,
}: StudentManagementClientProps) {
  const [students, setStudents] = useState<any[]>(initialStudents);
  const [loading, setLoading] = useState<boolean>(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState<boolean>(false);

  // Student Performance Analysis Modal State
  const [perfModalOpen, setPerfModalOpen] = useState<boolean>(false);
  const [perfLoading, setPerfLoading] = useState<boolean>(false);
  const [perfStudentName, setPerfStudentName] = useState<string>("");
  const [perfData, setPerfData] = useState<any>(null);

  const [newStudent, setNewStudent] = useState({
    fullName: "",
    email: "",
    allowedAttempts: 3,
  });

  const fetchStudents = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const res = await fetch("/api/admin/students", { cache: "no-store" });
      const data = await res.json();
      if (res.ok) {
        setStudents(data.students || []);
      } else {
        setErrorMsg(data.error || "Failed to refresh student accounts.");
      }
    } catch (e: any) {
      console.error(e);
      setErrorMsg(e?.message || "Network error loading students.");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateAttempts = async (studentId: string, attempts: number) => {
    try {
      const res = await fetch("/api/admin/students", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, allowedAttempts: attempts }),
      });
      if (res.ok) {
        setStudents((prev) =>
          prev.map((s) =>
            s.id === studentId ? { ...s, allowed_attempts: attempts } : s
          )
        );
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/admin/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newStudent),
      });
      if (res.ok) {
        setShowAddModal(false);
        setNewStudent({ fullName: "", email: "", allowedAttempts: 3 });
        fetchStudents();
      } else {
        const err = await res.json();
        alert(err.error || "Failed to create student");
      }
    } catch (e: any) {
      alert("Error: " + e.message);
    }
  };

  const handleRemoveStudent = async (studentId: string, fullName: string) => {
    const confirmed = window.confirm(
      `Remove candidate "${fullName}"? This deletes their profile, exam attempts, and login account.`
    );
    if (!confirmed) return;

    try {
      setDeletingId(studentId);
      const res = await fetch(
        `/api/admin/students?studentId=${encodeURIComponent(studentId)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Failed to remove candidate.");
        return;
      }
      setStudents((prev) => prev.filter((s) => s.id !== studentId));
    } catch (e: any) {
      alert("Error: " + e.message);
    } finally {
      setDeletingId(null);
    }
  };

  const handleOpenPerformance = async (studentId: string, fullName: string) => {
    setPerfStudentName(fullName || "Candidate");
    setPerfData(null);
    setPerfModalOpen(true);
    setPerfLoading(true);
    try {
      const res = await fetch(`/api/admin/students/${studentId}/performance`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok) {
        setPerfData(data);
      } else {
        alert(data.error || "Failed to load performance data.");
        setPerfModalOpen(false);
      }
    } catch (e: any) {
      alert("Error loading performance: " + e.message);
      setPerfModalOpen(false);
    } finally {
      setPerfLoading(false);
    }
  };

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Student Candidate Management
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Review registered student candidates, manage exam attempts, and view candidate details.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <Link
            href="/admin/faculty"
            className="px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold uppercase tracking-wider transition flex items-center space-x-1.5"
          >
            <ShieldCheck className="w-4 h-4 text-indigo-600" />
            <span>Faculty &amp; Admins Portal</span>
          </Link>

          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold uppercase tracking-wider shadow transition flex items-center space-x-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add Candidate</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-semibold flex items-center space-x-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Registered Users ({students.length})
          </span>
          <button
            onClick={fetchStudents}
            className="text-xs text-slate-500 hover:text-slate-800 flex items-center space-x-1"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-6">Candidate / User Name</th>
                <th className="py-3 px-6">ID / Roll No</th>
                <th className="py-3 px-6">Account Role</th>
                <th className="py-3 px-6">Max Allowed Attempts</th>
                <th className="py-3 px-6 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    Loading accounts...
                  </td>
                </tr>
              ) : students.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    No accounts found. Use the buttons above to add one.
                  </td>
                </tr>
              ) : (
                students.map((student) => (
                  <tr key={student.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3.5 px-6 font-semibold text-slate-900">
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenPerformance(student.id, student.full_name)
                        }
                        className="inline-flex items-center space-x-1.5 text-left text-blue-700 hover:text-blue-900 hover:underline transition group"
                        title="Click to view performance analysis"
                      >
                        <span>{student.full_name}</span>
                        <BarChart3 className="w-3.5 h-3.5 text-blue-500 opacity-75 group-hover:opacity-100" />
                      </button>
                    </td>
                    <td className="py-3.5 px-6 font-mono text-xs text-slate-500">
                      CAND-{student.id.substring(0, 8).toUpperCase()}
                    </td>
                    <td className="py-3.5 px-6">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                          student.role === "admin"
                            ? "bg-purple-100 text-purple-700 border border-purple-200"
                            : "bg-blue-100 text-blue-700 border border-blue-200"
                        }`}
                      >
                        {student.role}
                      </span>
                    </td>
                    <td className="py-3.5 px-6">
                      {student.role === "admin" ? (
                        <span className="text-xs text-slate-400 font-medium">Unlimited</span>
                      ) : (
                        <div className="flex items-center space-x-2">
                          <input
                            type="number"
                            min={1}
                            max={10}
                            defaultValue={student.allowed_attempts || 3}
                            onBlur={(e) =>
                              handleUpdateAttempts(
                                student.id,
                                parseInt(e.target.value) || 3
                              )
                            }
                            className="w-16 px-2.5 py-1 border border-slate-300 rounded text-xs font-semibold text-slate-900 focus:ring-1 focus:ring-blue-500"
                          />
                          <span className="text-xs text-slate-400">Attempts</span>
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <div className="inline-flex items-center space-x-2">
                        <span className="text-xs font-medium text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded border border-emerald-200">
                          Active
                        </span>
                        {student.role !== "admin" && (
                          <button
                            type="button"
                            disabled={deletingId === student.id}
                            onClick={() =>
                              handleRemoveStudent(student.id, student.full_name)
                            }
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition disabled:opacity-40"
                            title="Remove Candidate"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Candidate Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl border border-slate-200">
            <h3 className="text-lg font-bold text-slate-900 mb-1">
              Add New Student Candidate
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Create a candidate profile and configure default exam attempt limits.
            </p>

            <form onSubmit={handleCreateStudent} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Rahul Sharma"
                  value={newStudent.fullName}
                  onChange={(e) =>
                    setNewStudent({ ...newStudent, fullName: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  placeholder="e.g. candidate@college.edu"
                  value={newStudent.email}
                  onChange={(e) =>
                    setNewStudent({ ...newStudent, email: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Allowed Exam Attempts
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={newStudent.allowedAttempts}
                  onChange={(e) =>
                    setNewStudent({
                      ...newStudent,
                      allowedAttempts: parseInt(e.target.value) || 3,
                    })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold uppercase tracking-wider"
                >
                  Create Candidate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Student Performance Analysis Modal */}
      {perfModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-2.5">
                <BarChart3 className="w-5 h-5 text-blue-400" />
                <div>
                  <h3 className="text-base font-bold">
                    {perfStudentName} — Performance Analysis
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Mock tests attempted, practice tests solved, and score breakdown
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPerfModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 flex-1">
              {perfLoading ? (
                <div className="py-12 flex items-center justify-center space-x-2 text-slate-500 text-sm">
                  <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
                  <span>Loading student performance...</span>
                </div>
              ) : perfData ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-4 rounded-xl bg-blue-50 border border-blue-200">
                      <span className="text-[11px] font-bold uppercase text-blue-700">
                        Mock Tests Attempted
                      </span>
                      <div className="text-2xl font-extrabold text-slate-900 mt-1">
                        {perfData.summary?.mockAttempted || 0}
                      </div>
                      <p className="text-xs text-blue-700 mt-0.5">
                        Avg Score: <strong>{perfData.summary?.mockAvgScore || "0.0"}</strong>
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-purple-50 border border-purple-200">
                      <span className="text-[11px] font-bold uppercase text-purple-700">
                        Practice Tests Solved
                      </span>
                      <div className="text-2xl font-extrabold text-slate-900 mt-1">
                        {perfData.summary?.practiceSolved || 0}
                        <span className="text-xs font-normal text-slate-500 ml-1">
                          / {perfData.summary?.practiceAttempted || 0} attempted
                        </span>
                      </div>
                      <p className="text-xs text-purple-700 mt-0.5">
                        Avg Score: <strong>{perfData.summary?.practiceAvgScore || "0.0"}</strong>
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-amber-50 border border-amber-200">
                      <span className="text-[11px] font-bold uppercase text-amber-800">
                        Proctoring Violations
                      </span>
                      <div className="text-2xl font-extrabold text-slate-900 mt-1">
                        {perfData.summary?.totalViolations || 0}
                      </div>
                      <p className="text-xs text-amber-700 mt-0.5">
                        Total across all sessions
                      </p>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                      Attempt History ({(perfData.attempts || []).length})
                    </h4>
                    {(perfData.attempts || []).length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-slate-200">
                        This student has not attempted any mock or practice tests yet.
                      </div>
                    ) : (
                      <div className="border border-slate-200 rounded-xl overflow-hidden">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                              <th className="py-2.5 px-4">Test Name</th>
                              <th className="py-2.5 px-4">Type</th>
                              <th className="py-2.5 px-4">Score</th>
                              <th className="py-2.5 px-4">Status</th>
                              <th className="py-2.5 px-4">Date</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {perfData.attempts.map((a: any) => (
                              <tr key={a.id} className="hover:bg-slate-50">
                                <td className="py-2.5 px-4 font-semibold text-slate-800">
                                  {a.exams?.title || "Assessment"}
                                </td>
                                <td className="py-2.5 px-4">
                                  <span
                                    className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                                      a.exams?.type === "practice"
                                        ? "bg-purple-100 text-purple-700"
                                        : "bg-blue-100 text-blue-700"
                                    }`}
                                  >
                                    {a.exams?.type === "practice"
                                      ? "Practice"
                                      : "Mock"}
                                  </span>
                                </td>
                                <td className="py-2.5 px-4 font-extrabold text-indigo-700">
                                  {a.score !== null && a.score !== undefined
                                    ? a.score
                                    : "—"}
                                </td>
                                <td className="py-2.5 px-4">
                                  <span
                                    className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                                      a.status === "completed"
                                        ? "bg-emerald-100 text-emerald-700"
                                        : a.status === "disqualified"
                                        ? "bg-rose-100 text-rose-700"
                                        : "bg-amber-100 text-amber-700"
                                    }`}
                                  >
                                    {a.status}
                                  </span>
                                </td>
                                <td className="py-2.5 px-4 text-slate-500">
                                  {a.completed_at || a.started_at
                                    ? new Date(
                                        a.completed_at || a.started_at
                                      ).toLocaleDateString("en-US", {
                                        month: "short",
                                        day: "numeric",
                                      })
                                    : "—"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
