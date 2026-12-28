import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-guard";

export const dynamic = "force-dynamic";

export async function GET() {
  const { user, errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  const superAdminEmail = (
    process.env.SUPER_ADMIN_EMAIL || "skpatil6396@gmail.com"
  )
    .trim()
    .toLowerCase();

  const currentEmail = (user?.email || "").trim().toLowerCase();

  if (!currentEmail || currentEmail !== superAdminEmail) {
    return NextResponse.json(
      {
        authorized: false,
        error:
          "Restricted: Live camera proctoring is exclusively accessible to the primary Super Administrator.",
      },
      { status: 403 }
    );
  }

  return NextResponse.json({
    authorized: true,
    email: currentEmail,
  });
}
