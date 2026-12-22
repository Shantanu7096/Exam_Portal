"use client";

import React, { useEffect, useState, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  Video,
  ShieldAlert,
  Lock,
  Loader2,
  User,
  Radio,
  VideoOff,
} from "lucide-react";

interface ActiveStudentStream {
  userExamId: string;
  examId: string;
  examTitle: string;
  candidateName: string;
  candidateRollNumber: string;
  lastSeen: number;
}

export default function SuperAdminLiveProctoringPage() {
  const [authStatus, setAuthStatus] = useState<
    "checking" | "authorized" | "denied"
  >("checking");
  const [denyReason, setDenyReason] = useState<string>("");
  const [activeStudents, setActiveStudents] = useState<
    Record<string, ActiveStudentStream>
  >({});
  const [watchingId, setWatchingId] = useState<string | null>(null);
  const [streamConnected, setStreamConnected] = useState(false);
  const [warningText, setWarningText] = useState("");
  const [warningSentNotice, setWarningSentNotice] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const channelRef = useRef<any>(null);
  const viewerIdRef = useRef<string>(
    `superadmin_${Math.random().toString(36).slice(2, 10)}`
  );

  // 1. Verify strictly that the current user is the primary Super Admin
  useEffect(() => {
    let mounted = true;
    async function verifySuperAdmin() {
      try {
        const res = await fetch("/api/admin/proctoring-auth", {
          cache: "no-store",
        });
        const data = await res.json();
        if (!mounted) return;
        if (res.ok && data.authorized) {
          setAuthStatus("authorized");
        } else {
          setDenyReason(
            data.error ||
              "Only the primary Super Administrator can access live camera streams."
          );
          setAuthStatus("denied");
        }
      } catch {
        if (mounted) {
          setDenyReason("Unable to verify Super Administrator authorization.");
          setAuthStatus("denied");
        }
      }
    }
    verifySuperAdmin();
    return () => {
      mounted = false;
    };
  }, []);

  // 2. Connect to ephemeral Supabase Realtime WebRTC signaling channel (zero storage)
  useEffect(() => {
    if (authStatus !== "authorized") return;

    const supabase = createClient();
    const channel = supabase.channel("live-proctoring", {
      config: { broadcast: { self: false } },
    });
    channelRef.current = channel;

    channel
      .on("broadcast", { event: "student-active" }, ({ payload }) => {
        if (!payload?.userExamId) return;
        setActiveStudents((prev) => ({
          ...prev,
          [payload.userExamId]: {
            userExamId: payload.userExamId,
            examId: payload.examId,
            examTitle: payload.examTitle,
            candidateName: payload.candidateName,
            candidateRollNumber: payload.candidateRollNumber,
            lastSeen: Date.now(),
          },
        }));
      })
      .on("broadcast", { event: "webrtc-offer" }, async ({ payload }) => {
        if (
          !payload ||
          payload.viewerId !== viewerIdRef.current ||
          !payload.sdp
        ) {
          return;
        }

        if (pcRef.current) {
          pcRef.current.close();
        }

        const pc = new RTCPeerConnection({
          iceServers: [
            { urls: "stun:stun.l.google.com:19302" },
            { urls: "stun:stun1.l.google.com:19302" },
          ],
        });
        pcRef.current = pc;

        pc.ontrack = (event) => {
          if (videoRef.current && event.streams[0]) {
            videoRef.current.srcObject = event.streams[0];
            setStreamConnected(true);
          }
        };

        pc.onicecandidate = (event) => {
          if (event.candidate) {
            channel.send({
              type: "broadcast",
              event: "webrtc-ice",
              payload: {
                targetId: payload.userExamId,
                fromId: viewerIdRef.current,
                candidate: event.candidate.toJSON(),
              },
            });
          }
        };

        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

        channel.send({
          type: "broadcast",
          event: "webrtc-answer",
          payload: {
            viewerId: viewerIdRef.current,
            userExamId: payload.userExamId,
            sdp: pc.localDescription,
          },
        });
      })
      .on("broadcast", { event: "webrtc-ice" }, async ({ payload }) => {
        if (
          !payload ||
          payload.targetId !== viewerIdRef.current ||
          !payload.candidate
        ) {
          return;
        }
        if (pcRef.current) {
          try {
            await pcRef.current.addIceCandidate(
              new RTCIceCandidate(payload.candidate)
            );
          } catch {
            // ignore late ice candidates
          }
        }
      })
      .subscribe();

    // Prune stale students after 25s of no heartbeat
    const prune = setInterval(() => {
      const cutoff = Date.now() - 25000;
      setActiveStudents((prev) => {
        const next: Record<string, ActiveStudentStream> = {};
        for (const [k, v] of Object.entries(prev)) {
          if (v.lastSeen >= cutoff) next[k] = v;
        }
        return next;
      });
    }, 10000);

    return () => {
      clearInterval(prune);
      if (pcRef.current) {
        pcRef.current.close();
        pcRef.current = null;
      }
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [authStatus]);

  const startWatching = (userExamId: string) => {
    if (!channelRef.current) return;
    setStreamConnected(false);
    setWatchingId(userExamId);
    channelRef.current.send({
      type: "broadcast",
      event: "viewer-request",
      payload: {
        userExamId,
        viewerId: viewerIdRef.current,
      },
    });
  };

  const stopWatching = () => {
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setStreamConnected(false);
    setWatchingId(null);
  };

  const sendWarningToCandidate = (
    userExamId: string,
    candidateName: string,
    message: string
  ) => {
    if (!channelRef.current || !message.trim()) return;
    channelRef.current.send({
      type: "broadcast",
      event: "admin-warning",
      payload: {
        userExamId,
        message: message.trim(),
      },
    });
    setWarningSentNotice(`Warning sent to ${candidateName}: "${message.trim()}"`);
    setWarningText("");
    setTimeout(() => setWarningSentNotice(null), 4000);
  };

  if (authStatus === "checking") {
    return (
      <div className="py-20 text-center text-slate-500 flex items-center justify-center space-x-2">
        <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
        <span className="text-sm font-medium">
          Verifying Super Administrator access...
        </span>
      </div>
    );
  }

  if (authStatus === "denied") {
    return (
      <div className="max-w-lg mx-auto mt-12 bg-white border border-rose-200 rounded-2xl p-8 text-center shadow-sm space-y-3">
        <div className="w-14 h-14 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">
          Super Administrator Access Only
        </h1>
        <p className="text-xs text-slate-600 leading-relaxed">{denyReason}</p>
      </div>
    );
  }

  const studentList = Object.values(activeStudents);
  const watchingStudent = watchingId ? activeStudents[watchingId] : null;

  return (
    <div className="max-w-6xl mx-auto space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center space-x-2">
            <Radio className="w-6 h-6 text-rose-600 animate-pulse" />
            <span>Live Proctoring Monitor</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Private peer-to-peer WebRTC feed accessible only to you (Super Admin).
            Zero video or images are stored.
          </p>
        </div>

        <span className="text-xs font-bold px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 self-start sm:self-auto">
          {studentList.length} Active Candidate{studentList.length === 1 ? "" : "s"}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Live Video Player (7 cols) */}
        <div className="lg:col-span-7 bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden shadow-xl flex flex-col">
          <div className="px-5 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-white">
            <div className="flex items-center space-x-2 text-xs font-bold">
              <Video className="w-4 h-4 text-rose-400" />
              <span>
                {watchingStudent
                  ? `Live Feed: ${watchingStudent.candidateName}`
                  : "Select an active candidate to watch"}
              </span>
            </div>
            {watchingId && (
              <button
                type="button"
                onClick={stopWatching}
                className="px-3 py-1 bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold rounded-lg transition"
              >
                Disconnect
              </button>
            )}
          </div>

          <div className="aspect-video bg-black flex items-center justify-center relative">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-contain ${
                watchingId ? "block" : "hidden"
              }`}
            />
            {!watchingId && (
              <div className="text-center text-slate-500 p-6">
                <VideoOff className="w-10 h-10 mx-auto mb-2 opacity-50" />
                <p className="text-xs">No live stream selected</p>
              </div>
            )}
            {watchingId && !streamConnected && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/70 text-white text-xs space-x-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Connecting peer-to-peer stream...</span>
              </div>
            )}
          </div>

          {watchingStudent && (
            <div className="p-4 bg-slate-900 border-t border-slate-800 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wider mr-1">
                  Send Warning:
                </span>
                {[
                  "Excessive movement detected — stay centered",
                  "Please keep your eyes on the screen",
                  "Camera view obstructed",
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() =>
                      sendWarningToCandidate(
                        watchingStudent.userExamId,
                        watchingStudent.candidateName,
                        preset
                      )
                    }
                    className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 rounded text-[11px] font-semibold transition"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendWarningToCandidate(
                    watchingStudent.userExamId,
                    watchingStudent.candidateName,
                    warningText
                  );
                }}
                className="flex items-center space-x-2"
              >
                <input
                  type="text"
                  value={warningText}
                  onChange={(e) => setWarningText(e.target.value)}
                  placeholder={`Type custom warning for ${watchingStudent.candidateName}...`}
                  className="flex-1 px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 outline-none focus:border-amber-500"
                />
                <button
                  type="submit"
                  disabled={!warningText.trim()}
                  className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-bold text-xs rounded-lg transition"
                >
                  Send Warning
                </button>
              </form>

              {warningSentNotice && (
                <p className="text-[11px] text-emerald-400 font-medium">
                  {warningSentNotice}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Active Candidates List (5 cols) */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
          <div className="p-4 border-b border-slate-200 bg-slate-50">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Active Camera-Proctored Sessions
            </h2>
          </div>

          <div className="divide-y divide-slate-100 flex-1 overflow-y-auto max-h-[420px]">
            {studentList.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs">
                <ShieldAlert className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                No students are currently in a webcam-proctored assigned test.
              </div>
            ) : (
              studentList.map((s) => (
                <div
                  key={s.userExamId}
                  className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 flex items-center space-x-1.5 truncate">
                      <User className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span>{s.candidateName}</span>
                    </p>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {s.examTitle} &bull; {s.candidateRollNumber}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => startWatching(s.userExamId)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition shrink-0 ${
                      watchingId === s.userExamId
                        ? "bg-emerald-600 text-white"
                        : "bg-blue-600 hover:bg-blue-700 text-white"
                    }`}
                  >
                    {watchingId === s.userExamId ? "Watching" : "Watch Live"}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
