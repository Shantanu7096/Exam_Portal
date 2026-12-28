"use client";

import React, { useState, useEffect } from "react";
import { MailCheck, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import SignOutButton from "@/components/SignOutButton";

export default function VerifyOtpPage() {
  const [otp, setOtp] = useState("");
  const [email, setEmail] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const sendOtpCode = async () => {
    try {
      setSending(true);
      setErrorMsg(null);
      const res = await fetch("/api/auth/send-otp", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to send OTP.");
      }
      setEmail(data.email || null);
      setInfoMsg(data.message || "6-digit OTP sent to your email.");
    } catch (err: any) {
      setErrorMsg(err?.message || "Unable to send OTP.");
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    sendOtpCode();
  }, []);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setVerifying(true);
      setErrorMsg(null);
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otp }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Invalid OTP code.");
      }
      window.location.href = "/student/dashboard";
    } catch (err: any) {
      setErrorMsg(err?.message || "OTP verification failed.");
      setVerifying(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center py-10 px-4 sm:px-6 font-sans">
      <div className="sm:mx-auto sm:w-full sm:max-w-md flex flex-col items-center mb-6">
        <BrandLogo subtitle="Email OTP Verification" />
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-2xl text-white space-y-5">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-xl bg-blue-600/20 border border-blue-500/30 text-blue-400 flex items-center justify-center mx-auto">
            <MailCheck className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-extrabold">Verify Your Email with OTP</h1>
          <p className="text-xs text-slate-400 leading-relaxed">
            {email
              ? `Enter the 6-digit verification code sent to ${email}`
              : "Enter the 6-digit verification code sent to your email address."}
          </p>
        </div>

        {infoMsg && (
          <div className="p-3 rounded-lg bg-emerald-950/60 border border-emerald-800 text-emerald-300 text-xs">
            {infoMsg}
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-lg bg-rose-950/60 border border-rose-800 text-rose-300 text-xs">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleVerify} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase text-slate-300 mb-1.5">
              6-Digit OTP Code
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              placeholder="123456"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
              className="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-center text-2xl font-mono tracking-[0.5em] text-white focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={verifying || otp.length !== 6}
            className="w-full py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center space-x-2 transition"
          >
            {verifying ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Verifying...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" />
                <span>Verify &amp; Continue</span>
              </>
            )}
          </button>
        </form>

        <div className="flex items-center justify-between pt-3 border-t border-slate-800 text-xs">
          <button
            type="button"
            onClick={sendOtpCode}
            disabled={sending}
            className="text-blue-400 hover:text-blue-300 font-semibold flex items-center space-x-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${sending ? "animate-spin" : ""}`} />
            <span>{sending ? "Sending..." : "Resend OTP"}</span>
          </button>

          <SignOutButton
            redirectTo="/login"
            label="Sign Out"
            className="text-rose-400 hover:text-rose-300 font-semibold flex items-center space-x-1"
          />
        </div>
      </div>
    </div>
  );
}
