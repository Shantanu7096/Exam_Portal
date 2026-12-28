import { NextResponse } from "next/server";
import crypto from "crypto";
import { createClient } from "@/lib/supabase/server";
import { sendOtpEmail } from "@/lib/email";

function getOtpSecret(): string {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "fallback-otp-secret"
  );
}

export async function POST() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user || !user.email) {
      return NextResponse.json(
        { error: "Please sign in first to receive a verification OTP." },
        { status: 401 }
      );
    }

    const otpCode = crypto.randomInt(100000, 999999).toString();
    const exp = Date.now() + 10 * 60 * 1000; // 10 minutes
    const fullName =
      user.user_metadata?.full_name || user.user_metadata?.name || "Candidate";

    const emailResult = await sendOtpEmail(user.email, fullName, otpCode);
    if (!emailResult.ok) {
      return NextResponse.json(
        {
          error:
            emailResult.error ||
            "Could not send OTP email. Ensure RESEND_API_KEY is configured.",
        },
        { status: 500 }
      );
    }

    const codeHash = crypto
      .createHmac("sha256", getOtpSecret())
      .update(`${user.id}:${otpCode}:${exp}`)
      .digest("hex");

    const payload = Buffer.from(
      JSON.stringify({ uid: user.id, exp, hash: codeHash })
    ).toString("base64url");

    const sig = crypto
      .createHmac("sha256", getOtpSecret())
      .update(payload)
      .digest("hex");

    const response = NextResponse.json({
      success: true,
      email: user.email,
      message: `6-digit OTP sent to ${user.email}`,
    });

    response.cookies.set("preppulse_otp", `${payload}.${sig}`, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 600,
    });

    return response;
  } catch (err: any) {
    console.error("Send OTP error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to send OTP" },
      { status: 500 }
    );
  }
}
