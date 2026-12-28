import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

function getOtpSecret(): string {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "fallback-otp-secret"
  );
}

export async function POST(req: NextRequest) {
  try {
    const { otp } = await req.json();
    const cleanOtp = String(otp || "").trim();

    if (!/^\d{6}$/.test(cleanOtp)) {
      return NextResponse.json(
        { error: "Please enter a valid 6-digit OTP." },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return NextResponse.json(
        { error: "Session expired. Please sign in again." },
        { status: 401 }
      );
    }

    const cookieStore = cookies();
    const token = cookieStore.get("preppulse_otp")?.value;
    if (!token || !token.includes(".")) {
      return NextResponse.json(
        { error: "OTP expired or not requested. Click Resend OTP." },
        { status: 400 }
      );
    }

    const [payloadB64, sig] = token.split(".");
    const expectedSig = crypto
      .createHmac("sha256", getOtpSecret())
      .update(payloadB64)
      .digest("hex");

    if (sig !== expectedSig) {
      return NextResponse.json(
        { error: "Invalid OTP token. Please request a new code." },
        { status: 400 }
      );
    }

    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    );

    if (parsed.uid !== user.id || Date.now() > Number(parsed.exp)) {
      return NextResponse.json(
        { error: "OTP has expired. Please request a new code." },
        { status: 400 }
      );
    }

    const expectedHash = crypto
      .createHmac("sha256", getOtpSecret())
      .update(`${user.id}:${cleanOtp}:${parsed.exp}`)
      .digest("hex");

    if (parsed.hash !== expectedHash) {
      return NextResponse.json(
        { error: "Incorrect OTP code. Please check your email and try again." },
        { status: 400 }
      );
    }

    // Mark user as OTP-verified in Supabase Auth metadata
    const adminClient = createAdminClient();
    const { error: updErr } = await adminClient.auth.admin.updateUserById(
      user.id,
      {
        user_metadata: {
          ...(user.user_metadata || {}),
          otp_verified: true,
          otp_pending: false,
        },
      }
    );

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }

    // Refresh session so middleware sees updated user_metadata immediately
    await supabase.auth.refreshSession();

    const response = NextResponse.json({
      success: true,
      message: "Email verified successfully!",
    });
    response.cookies.delete("preppulse_otp");
    return response;
  } catch (err: any) {
    console.error("Verify OTP error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to verify OTP" },
      { status: 500 }
    );
  }
}
