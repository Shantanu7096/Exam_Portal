"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Maximize,
  ShieldAlert,
  Clock,
  User,
  RotateCcw,
  CheckCircle,
  BookmarkCheck,
  Send,
  Camera,
  CameraOff,
  CheckCircle2,
  Shield,
  LayoutGrid,
  X,
} from "lucide-react";
import { Question, QuestionStatus, UserResponse } from "@/types/exam";
import { parseQuestionContent } from "@/lib/question-format";
import { createClient } from "@/lib/supabase/client";
import BrandLogo from "@/components/BrandLogo";

interface ExamUIProps {
  examId: string;
  userExamId: string;
  examTitle: string;
  candidateName: string;
  candidateRollNumber: string;
  initialTimeRemaining: number; // in seconds
  requireWebcam?: boolean;
  questions: Question[];
  initialResponses?: Record<string, UserResponse>;
  onSubmitExam: (
    finalResponses: Record<string, UserResponse>,
    reason?: string
  ) => Promise<void>;
  onSyncProgress: (
    remainingTime: number,
    responses: Record<string, UserResponse>
  ) => Promise<void>;
}

export default function ExamUI({
  examId,
  userExamId,
  examTitle,
  candidateName,
  candidateRollNumber,
  initialTimeRemaining,
  requireWebcam = true,
  questions,
  initialResponses = {},
  onSubmitExam,
  onSyncProgress,
}: ExamUIProps) {
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [hasStarted, setHasStarted] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [showMobilePalette, setShowMobilePalette] = useState<boolean>(false);
  const [showWarningModal, setShowWarningModal] = useState<boolean>(false);
  const [warningMessage, setWarningMessage] = useState<string>("");
  const [violationCount, setViolationCount] = useState<number>(0);
  const [remainingTime, setRemainingTime] =
    useState<number>(initialTimeRemaining);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Webcam proctoring state (local preview only — never recorded or sent to AI/server)
  const [webcamStatus, setWebcamStatus] = useState<
    "checking" | "required" | "granted" | "unavailable" | "denied" | "disabled"
  >(requireWebcam ? "checking" : "disabled");
  const [webcamError, setWebcamError] = useState<string | null>(null);
  const webcamStreamRef = useRef<MediaStream | null>(null);
  const preTestVideoRef = useRef<HTMLVideoElement>(null);
  const liveVideoRef = useRef<HTMLVideoElement>(null);

  // Initialize response state with localStorage fallback
  const [responses, setResponses] = useState<Record<string, UserResponse>>(
    () => {
      if (typeof window !== "undefined") {
        const cached = localStorage.getItem(`exam_state_${userExamId}`);
        if (cached) {
          try {
            return JSON.parse(cached);
          } catch (e) {
            console.error("Local storage parse error:", e);
          }
        }
      }

      const defaultMap: Record<string, UserResponse> = { ...initialResponses };
      questions.forEach((q, idx) => {
        if (!defaultMap[q.id]) {
          defaultMap[q.id] = {
            question_id: q.id,
            selected_answer: "",
            status: idx === 0 ? "visited_unanswered" : "not_visited",
          };
        }
      });
      return defaultMap;
    }
  );

  const responsesRef = useRef(responses);
  responsesRef.current = responses;
  const isSubmittingRef = useRef(isSubmitting);
  isSubmittingRef.current = isSubmitting;
  const hasStartedRef = useRef(hasStarted);
  hasStartedRef.current = hasStarted;
  const fullscreenSupportedRef = useRef(false);

  const activeQuestion = questions[currentIndex] || questions[0];
  const activeResponse = responses[activeQuestion?.id];
  const containerRef = useRef<HTMLDivElement>(null);

  const stopWebcamStream = useCallback(() => {
    if (webcamStreamRef.current) {
      webcamStreamRef.current.getTracks().forEach((track) => track.stop());
      webcamStreamRef.current = null;
    }
  }, []);

  // Check webcam hardware availability ONLY for admin/teacher-assigned tests
  useEffect(() => {
    if (!requireWebcam) {
      setWebcamStatus("disabled");
      return;
    }

    let mounted = true;
    async function checkCameraHardware() {
      try {
        if (
          typeof navigator === "undefined" ||
          !navigator.mediaDevices ||
          !navigator.mediaDevices.enumerateDevices
        ) {
          if (mounted) setWebcamStatus("unavailable");
          return;
        }
        const devices = await navigator.mediaDevices.enumerateDevices();
        const hasVideoInput = devices.some((d) => d.kind === "videoinput");
        if (!mounted) return;
        setWebcamStatus(hasVideoInput ? "required" : "unavailable");
      } catch {
        if (mounted) setWebcamStatus("unavailable");
      }
    }
    checkCameraHardware();
    return () => {
      mounted = false;
      stopWebcamStream();
    };
  }, [requireWebcam, stopWebcamStream]);

  // Attach stream to whichever video element is mounted
  useEffect(() => {
    const stream = webcamStreamRef.current;
    if (!stream) return;
    if (!hasStarted && preTestVideoRef.current) {
      preTestVideoRef.current.srcObject = stream;
    }
    if (hasStarted && liveVideoRef.current) {
      liveVideoRef.current.srcObject = stream;
    }
  }, [hasStarted, webcamStatus]);

  const requestWebcamAccess = async (): Promise<boolean> => {
    try {
      setWebcamError(null);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, facingMode: "user" },
        audio: false,
      });
      webcamStreamRef.current = stream;
      setWebcamStatus("granted");
      if (preTestVideoRef.current) {
        preTestVideoRef.current.srcObject = stream;
      }
      return true;
    } catch (err: any) {
      setWebcamStatus("denied");
      setWebcamError(
        err?.message ||
          "Camera permission denied. Please allow webcam access in your browser settings."
      );
      return false;
    }
  };

  // 1. Fullscreen Request & Start Test (graceful fallback for mobile browsers like iOS Safari)
  const requestFullscreenLock = async () => {
    if (
      requireWebcam &&
      (webcamStatus === "required" || webcamStatus === "denied")
    ) {
      const ok = await requestWebcamAccess();
      if (!ok) return;
    }

    try {
      if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        fullscreenSupportedRef.current = true;
      } else {
        fullscreenSupportedRef.current = false;
      }
      setIsFullscreen(true);
      setHasStarted(true);
    } catch (err) {
      // Mobile browsers (e.g. iOS Safari) may not allow Fullscreen API
      const isMobile =
        typeof navigator !== "undefined" &&
        /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
      if (isMobile) {
        fullscreenSupportedRef.current = false;
        setIsFullscreen(true);
        setHasStarted(true);
      } else {
        console.error("Fullscreen request failed", err);
        alert(
          "Full-screen permission is required to begin this assessment. Please allow full-screen mode."
        );
      }
    }
  };

  // 2. Anti-cheat Security Listeners
  const triggerAutoSubmit = useCallback(
    (reason: string) => {
      if (isSubmittingRef.current) return;
      isSubmittingRef.current = true;
      setIsSubmitting(true);
      stopWebcamStream();
      onSubmitExam(responsesRef.current, reason);
    },
    [onSubmitExam, stopWebcamStream]
  );

  const handleSecurityInfraction = useCallback(
    (reason: string) => {
      if (isSubmittingRef.current || !hasStartedRef.current) return;

      setViolationCount((prev) => {
        const nextCount = prev + 1;
        setWarningMessage(reason);
        if (nextCount >= 3) {
          alert(
            `Disqualified! You have triggered 3 security infractions (${reason}). Your exam will now be submitted.`
          );
          triggerAutoSubmit("Security Violations Exceeded");
        } else {
          setShowWarningModal(true);
        }
        return nextCount;
      });
    },
    [triggerAutoSubmit]
  );

  useEffect(() => {
    const handleFullscreenChange = () => {
      if (!fullscreenSupportedRef.current) return;
      const active = !!document.fullscreenElement;
      setIsFullscreen(active);
      // Immediately auto-submit if student exits fullscreen during an active test
      if (!active && hasStartedRef.current && !isSubmittingRef.current) {
        triggerAutoSubmit("Exited Full-Screen Mode - Auto Submitted");
      }
    };

    const handleVisibilityChange = () => {
      if (
        document.visibilityState === "hidden" &&
        hasStartedRef.current &&
        !isSubmittingRef.current
      ) {
        handleSecurityInfraction("Tab switch or browser minimization detected");
      }
    };

    const handleWindowBlur = () => {
      if (hasStartedRef.current && !isSubmittingRef.current) {
        handleSecurityInfraction("Window focus lost or application switched");
      }
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleWindowBlur);

    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleWindowBlur);
    };
  }, [handleSecurityInfraction, triggerAutoSubmit]);

  // 2B. Local In-Memory Movement & Covered-Camera Detection (ZERO images stored or uploaded)
  useEffect(() => {
    if (!hasStarted || !requireWebcam || webcamStatus !== "granted") return;

    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 48;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    let prevGray: Uint8Array | null = null;
    let lastWarnAt = 0;

    const interval = setInterval(() => {
      const videoEl = liveVideoRef.current;
      if (
        !videoEl ||
        videoEl.readyState < 2 ||
        isSubmittingRef.current ||
        !hasStartedRef.current
      ) {
        return;
      }

      ctx.drawImage(videoEl, 0, 0, 64, 48);
      const frame = ctx.getImageData(0, 0, 64, 48).data;
      const totalPixels = 64 * 48;
      const currGray = new Uint8Array(totalPixels);
      let brightnessSum = 0;

      for (let i = 0, p = 0; p < totalPixels; i += 4, p++) {
        const g = (frame[i] * 77 + frame[i + 1] * 150 + frame[i + 2] * 29) >> 8;
        currGray[p] = g;
        brightnessSum += g;
      }

      const avgBrightness = brightnessSum / totalPixels;
      const now = Date.now();

      // Detect covered or blacked-out camera
      if (avgBrightness < 12 && now - lastWarnAt > 12000) {
        lastWarnAt = now;
        prevGray = currGray;
        handleSecurityInfraction("Camera appears covered or blocked");
        return;
      }

      // Detect excessive physical movement compared to previous frame
      if (prevGray) {
        let changed = 0;
        for (let p = 0; p < totalPixels; p++) {
          if (Math.abs(currGray[p] - prevGray[p]) > 35) {
            changed++;
          }
        }
        const changeRatio = changed / totalPixels;
        if (changeRatio > 0.32 && now - lastWarnAt > 12000) {
          lastWarnAt = now;
          handleSecurityInfraction("Excessive physical movement detected");
        }
      }

      prevGray = currGray;
    }, 1500);

    return () => clearInterval(interval);
  }, [hasStarted, requireWebcam, webcamStatus, handleSecurityInfraction]);

  // 2C. Ephemeral WebRTC Live Stream Broadcaster (Peer-to-Peer to Super Admin only, zero storage)
  useEffect(() => {
    if (!hasStarted || !requireWebcam || webcamStatus !== "granted") return;
    const stream = webcamStreamRef.current;
    if (!stream) return;

    const supabase = createClient();
    const peers = new Map<string, RTCPeerConnection>();

    const channel = supabase.channel("live-proctoring", {
      config: { broadcast: { self: false } },
    });

    const announcePresence = () => {
      if (isSubmittingRef.current) return;
      channel.send({
        type: "broadcast",
        event: "student-active",
        payload: {
          userExamId,
          examId,
          examTitle,
          candidateName,
          candidateRollNumber,
          timestamp: Date.now(),
        },
      });
    };

    channel
      .on("broadcast", { event: "viewer-request" }, async ({ payload }) => {
        if (!payload || payload.userExamId !== userExamId) return;
        const viewerId = payload.viewerId as string;
        if (!viewerId) return;

        // Close any stale connection for this viewer
        const oldPc = peers.get(viewerId);
        if (oldPc) oldPc.close();

        const pc = new RTCPeerConnection({
          iceServers: [
            { urls: "stun:stun.l.google.com:19302" },
            { urls: "stun:stun1.l.google.com:19302" },
          ],
        });
        peers.set(viewerId, pc);

        stream.getVideoTracks().forEach((track) => {
          pc.addTrack(track, stream);
        });

        pc.onicecandidate = (event) => {
          if (event.candidate) {
            channel.send({
              type: "broadcast",
              event: "webrtc-ice",
              payload: {
                targetId: viewerId,
                fromId: userExamId,
                candidate: event.candidate.toJSON(),
              },
            });
          }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        channel.send({
          type: "broadcast",
          event: "webrtc-offer",
          payload: {
            viewerId,
            userExamId,
            sdp: pc.localDescription,
          },
        });
      })
      .on("broadcast", { event: "webrtc-answer" }, async ({ payload }) => {
        if (!payload || payload.userExamId !== userExamId) return;
        const pc = peers.get(payload.viewerId);
        if (pc && payload.sdp) {
          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        }
      })
      .on("broadcast", { event: "webrtc-ice" }, async ({ payload }) => {
        if (!payload || payload.targetId !== userExamId) return;
        const pc = peers.get(payload.fromId);
        if (pc && payload.candidate) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
          } catch {
            // ignore late ice candidates
          }
        }
      })
      .on("broadcast", { event: "admin-warning" }, ({ payload }) => {
        if (!payload || payload.userExamId !== userExamId) return;
        handleSecurityInfraction(
          payload.message ||
            "Proctor Warning: Suspicious movement or activity detected."
        );
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          announcePresence();
        }
      });

    const heartbeat = setInterval(announcePresence, 8000);

    return () => {
      clearInterval(heartbeat);
      peers.forEach((pc) => pc.close());
      peers.clear();
      supabase.removeChannel(channel);
    };
  }, [
    hasStarted,
    requireWebcam,
    webcamStatus,
    userExamId,
    examId,
    examTitle,
    candidateName,
    candidateRollNumber,
  ]);

  // 3. Countdown Timer (only runs once test has started)
  useEffect(() => {
    if (!hasStarted) return;

    if (remainingTime <= 0 && !isSubmittingRef.current) {
      alert("Exam time limit reached! Auto-submitting your test.");
      triggerAutoSubmit("Time Limit Expired");
      return;
    }

    const timer = setInterval(() => {
      setRemainingTime((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [hasStarted, remainingTime, triggerAutoSubmit]);

  // 4. Persistence & Sync
  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem(
        `exam_state_${userExamId}`,
        JSON.stringify(responses)
      );
    }
  }, [responses, userExamId]);

  useEffect(() => {
    if (!hasStarted) return;
    const syncInterval = setInterval(() => {
      if (!isSubmittingRef.current) {
        onSyncProgress(remainingTime, responsesRef.current).catch(console.error);
      }
    }, 15000);

    return () => clearInterval(syncInterval);
  }, [hasStarted, remainingTime, onSyncProgress]);

  const formatTimer = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hrs.toString().padStart(2, "0")}:${mins
      .toString()
      .padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const handleAnswerSelect = (val: string) => {
    setResponses((prev) => ({
      ...prev,
      [activeQuestion.id]: {
        ...prev[activeQuestion.id],
        selected_answer: val,
      },
    }));
  };

  const handleClearResponse = () => {
    setResponses((prev) => ({
      ...prev,
      [activeQuestion.id]: {
        ...prev[activeQuestion.id],
        selected_answer: "",
        status: "visited_unanswered",
      },
    }));
  };

  const handleSaveAndNext = () => {
    const hasAnswer = !!responses[activeQuestion.id]?.selected_answer?.trim();
    const newStatus: QuestionStatus = hasAnswer
      ? "answered"
      : "visited_unanswered";

    setResponses((prev) => ({
      ...prev,
      [activeQuestion.id]: {
        ...prev[activeQuestion.id],
        status: newStatus,
      },
    }));

    navigateToQuestion(currentIndex + 1);
  };

  const handleMarkForReviewAndNext = () => {
    const hasAnswer = !!responses[activeQuestion.id]?.selected_answer?.trim();
    const newStatus: QuestionStatus = hasAnswer
      ? "answered_and_marked"
      : "marked_for_review";

    setResponses((prev) => ({
      ...prev,
      [activeQuestion.id]: {
        ...prev[activeQuestion.id],
        status: newStatus,
      },
    }));

    navigateToQuestion(currentIndex + 1);
  };

  const navigateToQuestion = (targetIndex: number) => {
    if (targetIndex >= 0 && targetIndex < questions.length) {
      const nextQ = questions[targetIndex];
      setResponses((prev) => {
        if (prev[nextQ.id]?.status === "not_visited") {
          return {
            ...prev,
            [nextQ.id]: {
              ...prev[nextQ.id],
              status: "visited_unanswered",
            },
          };
        }
        return prev;
      });
      setCurrentIndex(targetIndex);
      setShowMobilePalette(false);
    }
  };

  const getBadgeStyle = (status: QuestionStatus) => {
    switch (status) {
      case "answered":
        return "bg-emerald-600 text-white border-emerald-600";
      case "visited_unanswered":
        return "bg-rose-600 text-white border-rose-600";
      case "marked_for_review":
        return "bg-purple-600 text-white border-purple-600";
      case "answered_and_marked":
        return "bg-purple-700 text-white border-purple-700 relative";
      case "not_visited":
      default:
        return "bg-gray-200 text-gray-700 border-gray-300";
    }
  };

  const statusCounts = questions.reduce(
    (acc, q) => {
      const st = responses[q.id]?.status || "not_visited";
      if (st === "answered") acc.attempted++;
      else if (st === "answered_and_marked") {
        acc.attempted++;
        acc.marked++;
      } else if (st === "marked_for_review") {
        acc.marked++;
        acc.notAttempted++;
      } else if (st === "visited_unanswered") {
        acc.notAttempted++;
      } else {
        acc.notVisited++;
        acc.notAttempted++;
      }
      return acc;
    },
    { attempted: 0, notAttempted: 0, marked: 0, notVisited: 0 }
  );

  const scheduledMinutes = Math.max(1, Math.round(initialTimeRemaining / 60));

  // Pre-Test Instructions & Webcam Verification Screen
  if (!hasStarted || !isFullscreen) {
    const canBegin =
      !requireWebcam ||
      webcamStatus === "granted" ||
      webcamStatus === "unavailable" ||
      webcamStatus === "disabled";

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950 p-3 sm:p-6 overflow-y-auto select-none">
        <div className="max-w-2xl w-full bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-8 shadow-2xl text-white space-y-5 my-auto">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
            <BrandLogo subtitle="Assessment Instructions" />
            <span className="text-xs font-mono bg-blue-500/15 text-blue-300 border border-blue-500/30 px-3 py-1 rounded-full">
              Time Limit: {scheduledMinutes} Mins
            </span>
          </div>

          <div>
            <h2 className="text-lg sm:text-2xl font-extrabold tracking-tight text-white">
              {examTitle}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Candidate: <strong className="text-slate-200">{candidateName}</strong>{" "}
              ({candidateRollNumber}) &bull; Total Questions:{" "}
              <strong className="text-slate-200">{questions.length}</strong>
            </p>
          </div>

          {/* Mandatory Instructions Box */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 sm:p-5 space-y-2.5 text-xs sm:text-sm text-slate-300">
            <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center space-x-2">
              <Shield className="w-4 h-4" />
              <span>Important Examination Rules &amp; Instructions</span>
            </h3>
            <ul className="space-y-2 text-xs leading-relaxed list-disc list-inside text-slate-300">
              <li>
                <strong>Scheduled Time Limit:</strong> You have{" "}
                <span className="text-white font-semibold">
                  {scheduledMinutes} minutes ({formatTimer(initialTimeRemaining)})
                </span>{" "}
                to complete this test. The exam auto-submits when the timer reaches zero.
              </li>
              <li>
                <strong className="text-rose-400">
                  Full-Screen Lock (Strict Auto-Submit):
                </strong>{" "}
                On supported browsers, exiting full-screen mode at any time will{" "}
                <span className="text-rose-300 font-semibold">
                  automatically submit your test immediately.
                </span>
              </li>
              <li>
                <strong>Tab Switching &amp; Focus Loss:</strong> Switching browser tabs,
                minimizing, or opening other apps logs a security infraction (3 infractions
                result in automatic submission).
              </li>
              {requireWebcam && (
                <li>
                  <strong>Webcam Proctoring (Live Preview Only):</strong> If your device has a
                  webcam, camera access is required for this assigned test.{" "}
                  <span className="text-emerald-300">
                    No photos or video are ever recorded, stored, or sent to AI.
                  </span>
                </li>
              )}
            </ul>
          </div>

          {/* Hardware Webcam Check Card (ONLY for admin/teacher-assigned tests) */}
          {requireWebcam && (
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-start space-x-3 w-full">
                <div
                  className={`p-2.5 rounded-lg shrink-0 ${
                    webcamStatus === "granted"
                      ? "bg-emerald-500/15 text-emerald-400"
                      : webcamStatus === "unavailable"
                      ? "bg-slate-800 text-slate-400"
                      : "bg-amber-500/15 text-amber-400"
                  }`}
                >
                  {webcamStatus === "unavailable" ? (
                    <CameraOff className="w-5 h-5" />
                  ) : (
                    <Camera className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <p className="text-xs font-bold text-white">
                    {webcamStatus === "checking" && "Checking system camera hardware..."}
                    {webcamStatus === "required" && "Webcam Detected — Access Required"}
                    {webcamStatus === "granted" && "Webcam Active (Local Preview Only)"}
                    {webcamStatus === "denied" && "Webcam Permission Required"}
                    {webcamStatus === "unavailable" && "No Webcam Hardware Detected"}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {webcamStatus === "required" &&
                      "This assigned test requires camera permission. No images or video are saved."}
                    {webcamStatus === "granted" &&
                      "Local proctoring preview active. Nothing is recorded or stored."}
                    {webcamStatus === "denied" &&
                      (webcamError ||
                        "Camera permission was blocked. Enable camera access in your browser and retry.")}
                    {webcamStatus === "unavailable" &&
                      "No camera found on this device. You may proceed directly to the assessment."}
                  </p>
                </div>
              </div>

              {webcamStatus === "granted" ? (
                <div className="flex items-center space-x-2 shrink-0">
                  <video
                    ref={preTestVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className="w-20 h-14 rounded-lg object-cover border border-emerald-500/50 bg-black"
                  />
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                </div>
              ) : (
                (webcamStatus === "required" || webcamStatus === "denied") && (
                  <button
                    type="button"
                    onClick={requestWebcamAccess}
                    className="w-full sm:w-auto px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg transition shrink-0"
                  >
                    Allow Webcam Access
                  </button>
                )
              )}
            </div>
          )}

          <button
            type="button"
            disabled={!canBegin}
            onClick={requestFullscreenLock}
            className="w-full py-3.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-xl shadow-lg shadow-blue-600/30 transition flex items-center justify-center space-x-2 text-xs sm:text-sm uppercase tracking-wider"
          >
            <Maximize className="w-4 h-4" />
            <span>
              {canBegin
                ? "I Understand — Begin Assessment"
                : "Grant Webcam Access Above to Begin"}
            </span>
          </button>
        </div>
      </div>
    );
  }

  if (!activeQuestion) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-gray-100">
        <p className="text-gray-600 font-medium">
          No questions found in this assessment.
        </p>
      </div>
    );
  }

  const renderPaletteContent = () => (
    <>
      {/* Prominent Time Remaining Box */}
      <div className="p-4 bg-slate-900 text-white border-b border-slate-800 shrink-0">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center space-x-1.5">
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            <span>Time Remaining</span>
          </span>
          <span className="text-[10px] font-semibold text-slate-400">
            {scheduledMinutes}m Total
          </span>
        </div>
        <div
          className={`text-2xl font-mono font-black mt-1 tracking-wider ${
            remainingTime <= 300
              ? "text-rose-400 animate-pulse"
              : "text-amber-400"
          }`}
        >
          {formatTimer(remainingTime)}
        </div>
      </div>

      {/* Live Attempted / Not Attempted / Marked Summary */}
      <div className="p-4 border-b border-slate-200 bg-white space-y-3 shrink-0">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200">
            <div className="text-base font-extrabold text-emerald-700">
              {statusCounts.attempted}
            </div>
            <div className="text-[10px] font-bold text-emerald-800 uppercase">
              Attempted
            </div>
          </div>
          <div className="p-2 rounded-lg bg-rose-50 border border-rose-200">
            <div className="text-base font-extrabold text-rose-700">
              {statusCounts.notAttempted}
            </div>
            <div className="text-[10px] font-bold text-rose-800 uppercase">
              Not Attempted
            </div>
          </div>
          <div className="p-2 rounded-lg bg-purple-50 border border-purple-200">
            <div className="text-base font-extrabold text-purple-700">
              {statusCounts.marked}
            </div>
            <div className="text-[10px] font-bold text-purple-800 uppercase">
              Review
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-600 pt-1">
          <div className="flex items-center space-x-1.5">
            <span className="w-4 h-4 rounded bg-emerald-600 text-white flex items-center justify-center font-bold text-[9px]">
              ✓
            </span>
            <span>Attempted</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <span className="w-4 h-4 rounded bg-rose-600 text-white flex items-center justify-center font-bold text-[9px]">
              ✗
            </span>
            <span>Not Attempted</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <span className="w-4 h-4 rounded bg-gray-200 text-slate-700 border border-slate-300 flex items-center justify-center font-bold text-[9px]">
              -
            </span>
            <span>Not Visited ({statusCounts.notVisited})</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <span className="w-4 h-4 rounded bg-purple-600 text-white flex items-center justify-center font-bold text-[9px]">
              ★
            </span>
            <span>Marked for Review</span>
          </div>
        </div>
      </div>

      {/* Palette Question Buttons Grid */}
      <div className="flex-1 overflow-y-auto p-4">
        <h4 className="text-xs font-bold text-slate-700 uppercase mb-3">
          Question Palette ({questions.length})
        </h4>
        <div className="grid grid-cols-5 gap-2.5">
          {questions.map((q, idx) => {
            const qResp = responses[q.id];
            const status: QuestionStatus = qResp?.status || "not_visited";
            const isCurrent = idx === currentIndex;

            return (
              <button
                key={q.id}
                type="button"
                onClick={() => navigateToQuestion(idx)}
                className={`h-9 w-9 rounded-md font-bold text-xs flex items-center justify-center transition border ${getBadgeStyle(
                  status
                )} ${
                  isCurrent
                    ? "ring-2 ring-offset-2 ring-blue-600 scale-105 shadow-md"
                    : "hover:opacity-90"
                }`}
              >
                {idx + 1}
                {status === "answered_and_marked" && (
                  <span className="absolute bottom-0.5 right-0.5 w-2 h-2 bg-emerald-400 rounded-full border border-white" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Final Submit Section */}
      <div className="p-4 border-t border-slate-200 bg-white shrink-0">
        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => {
            if (
              window.confirm(
                "Are you sure you want to finalize and submit the exam? You will not be able to change your answers."
              )
            ) {
              triggerAutoSubmit("Student Requested Final Submit");
            }
          }}
          className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold uppercase rounded-lg shadow transition flex items-center justify-center space-x-2"
        >
          <Send className="w-4 h-4" />
          <span>{isSubmitting ? "Submitting..." : "Submit Assessment"}</span>
        </button>
      </div>
    </>
  );

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 flex flex-col h-dvh w-screen overflow-hidden select-none bg-slate-100 text-slate-900 font-sans"
    >
      {/* 1. TOP HEADER */}
      <header className="h-14 sm:h-16 bg-[#1e293b] text-white flex items-center justify-between px-4 sm:px-6 shadow-md border-b border-slate-700 shrink-0">
        <div className="flex items-center space-x-3 sm:space-x-4 min-w-0">
          <BrandLogo size="sm" />
          <div className="hidden sm:block border-l border-slate-700 pl-4 min-w-0">
            <h1 className="font-bold text-sm tracking-wide truncate max-w-md">
              {examTitle}
            </h1>
            <p className="text-[11px] text-slate-400">
              {requireWebcam ? "Proctored Assessment" : "Practice Assessment"}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          {requireWebcam && webcamStatus === "granted" && (
            <div className="flex items-center space-x-1.5 bg-slate-900/80 border border-slate-700 rounded-lg px-2 py-1">
              <video
                ref={liveVideoRef}
                autoPlay
                muted
                playsInline
                className="w-7 h-5 rounded object-cover bg-black"
              />
              <span className="text-[10px] font-semibold text-emerald-400 hidden sm:flex items-center space-x-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>CAM</span>
              </span>
            </div>
          )}

          <div className="hidden sm:flex flex-col items-end text-right">
            <span className="text-[11px] text-slate-300 flex items-center space-x-1">
              <User className="w-3 h-3 inline" />
              <span>{candidateName}</span>
            </span>
            <span className="text-xs font-mono text-slate-400">
              ID: {candidateRollNumber}
            </span>
          </div>
        </div>
      </header>

      {/* MOBILE COMPACT STATUS BAR (< lg) */}
      <div className="lg:hidden bg-slate-900 text-white px-4 py-2 flex items-center justify-between border-b border-slate-800 shrink-0">
        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-1.5">
            <Clock className="w-4 h-4 text-amber-400" />
            <span
              className={`font-mono font-bold text-sm ${
                remainingTime <= 300 ? "text-rose-400 animate-pulse" : "text-amber-400"
              }`}
            >
              {formatTimer(remainingTime)}
            </span>
          </div>
          <span className="text-[11px] text-slate-300">
            <strong className="text-emerald-400">{statusCounts.attempted}</strong>/{questions.length} Done
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowMobilePalette(true)}
          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5"
        >
          <LayoutGrid className="w-3.5 h-3.5" />
          <span>Palette &amp; Submit</span>
        </button>
      </div>

      {/* 2. MAIN BODY */}
      <div className="flex flex-1 overflow-hidden">
        {/* LEFT WORKSPACE: QUESTION & INPUT */}
        <main className="flex-1 flex flex-col bg-white overflow-hidden lg:border-r border-slate-300">
          {/* Sub Header */}
          <div className="h-11 sm:h-12 border-b border-slate-200 bg-slate-50 flex items-center justify-between px-4 sm:px-6 shrink-0">
            <div className="text-xs sm:text-sm font-bold text-slate-800">
              Question {currentIndex + 1} of {questions.length}
            </div>
            <div className="flex items-center space-x-2 sm:space-x-4 text-[11px] sm:text-xs font-semibold">
              <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                +{activeQuestion.marks} Mark
              </span>
              {activeQuestion.negative_marks > 0 && (
                <span className="text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                  -{activeQuestion.negative_marks} Neg
                </span>
              )}
            </div>
          </div>

          {/* Question Text & Options Scrollable Area */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
            {(() => {
              const parsed = parseQuestionContent(activeQuestion.question_text);
              return (
                <>
                  {parsed.imageUrl && (
                    <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50 p-3 flex justify-center">
                      <img
                        src={parsed.imageUrl}
                        alt={`Question ${currentIndex + 1}`}
                        className="max-h-72 sm:max-h-96 w-auto object-contain rounded-lg"
                      />
                    </div>
                  )}
                  {parsed.text && (
                    <div className="prose max-w-none text-slate-900 mb-6 font-medium text-sm sm:text-base whitespace-pre-wrap leading-relaxed">
                      {parsed.text}
                    </div>
                  )}
                </>
              );
            })()}

            {/* MCQ Options */}
            {activeQuestion.type === "mcq" && activeQuestion.options_json && (
              <div className="space-y-2.5 sm:space-y-3 mt-4">
                {activeQuestion.options_json.map((option, idx) => {
                  const isSelected = activeResponse?.selected_answer === option;
                  return (
                    <label
                      key={idx}
                      className={`flex items-start p-3.5 sm:p-4 border rounded-lg cursor-pointer transition ${
                        isSelected
                          ? "border-blue-600 bg-blue-50/80 shadow-sm"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="radio"
                        name={`q_${activeQuestion.id}`}
                        value={option}
                        checked={isSelected}
                        onChange={() => handleAnswerSelect(option)}
                        className="mt-1 h-4 w-4 text-blue-600 border-slate-300 focus:ring-blue-500 shrink-0"
                      />
                      <span className="ml-3 text-sm text-slate-800 font-normal leading-normal">
                        {option}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            {/* Essay / Pseudocode Input */}
            {activeQuestion.type === "essay" && (
              <div className="mt-4">
                <label className="block text-xs font-semibold uppercase text-slate-500 mb-2">
                  Code / Detailed Answer Input:
                </label>
                <textarea
                  rows={7}
                  value={activeResponse?.selected_answer || ""}
                  onChange={(e) => handleAnswerSelect(e.target.value)}
                  placeholder="Write your explanation or code solution here..."
                  className="w-full p-3.5 border border-slate-300 rounded-lg font-mono text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none bg-slate-50"
                />
              </div>
            )}
          </div>

          {/* BOTTOM CONTROLS BAR (Responsive for Mobile + Desktop) */}
          <footer className="border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-2.5 sm:py-3 shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleMarkForReviewAndNext}
                className="px-3 py-2 border border-purple-600 text-purple-700 hover:bg-purple-50 rounded text-[11px] sm:text-xs font-semibold uppercase tracking-wider transition flex items-center space-x-1"
              >
                <BookmarkCheck className="w-3.5 h-3.5" />
                <span>Review &amp; Next</span>
              </button>
              <button
                type="button"
                onClick={handleClearResponse}
                className="px-3 py-2 border border-slate-300 text-slate-700 hover:bg-slate-100 rounded text-[11px] sm:text-xs font-semibold uppercase tracking-wider transition flex items-center space-x-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleSaveAndNext}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded text-[11px] sm:text-xs font-semibold uppercase tracking-wider shadow transition flex items-center space-x-1.5 ml-auto"
            >
              <CheckCircle className="w-4 h-4" />
              <span>Save &amp; Next</span>
            </button>
          </footer>
        </main>

        {/* DESKTOP RIGHT PANEL */}
        <aside className="hidden lg:flex w-80 bg-slate-50 border-l border-slate-200 flex-col shrink-0">
          {renderPaletteContent()}
        </aside>
      </div>

      {/* MOBILE SLIDE-OVER PALETTE DRAWER */}
      {showMobilePalette && (
        <div className="fixed inset-0 z-50 lg:hidden flex justify-end bg-black/60 backdrop-blur-sm">
          <div className="w-80 max-w-[90vw] bg-slate-50 h-full flex flex-col shadow-2xl">
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
              <span className="text-xs font-bold uppercase tracking-wider">
                Exam Status &amp; Palette
              </span>
              <button
                type="button"
                onClick={() => setShowMobilePalette(false)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderPaletteContent()}
          </div>
        </div>
      )}

      {/* 3. VIOLATION MODAL DIALOG */}
      {showWarningModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl p-6 max-w-md w-full shadow-2xl border-2 border-rose-500 text-center">
            <div className="w-14 h-14 bg-rose-100 rounded-full flex items-center justify-center mx-auto mb-3">
              <ShieldAlert className="w-8 h-8 text-rose-600" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-1">
              Security Infraction Detected
            </h3>
            <p className="text-xs text-rose-600 font-bold uppercase tracking-wider mb-2">
              Warning {violationCount} of 3
            </p>
            <p className="text-xs text-slate-600 mb-4 bg-slate-100 p-2.5 rounded font-mono">
              {warningMessage || "Unauthorized tab switch or window blur"}
            </p>
            <p className="text-xs text-slate-600 mb-6 leading-relaxed">
              Returning to another tab or application is strictly prohibited. At{" "}
              <strong>3 infractions</strong>, your exam will automatically submit.
            </p>
            <button
              type="button"
              onClick={() => setShowWarningModal(false)}
              className="w-full py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs uppercase rounded-lg transition"
            >
              Return to Assessment
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
