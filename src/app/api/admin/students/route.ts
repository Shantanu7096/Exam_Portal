import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth-guard";

export const dynamic = "force-dynamic";

export async function GET() {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const supabase = createAdminClient();
    const { data: students, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("role", "student");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const sortedStudents = (students || []).sort((a: any, b: any) => {
      if (a.created_at && b.created_at) {
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      return 0;
    });

    return NextResponse.json({ students: sortedStudents });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const { studentId, allowedAttempts } = await req.json();
    const supabase = createAdminClient();

    const { error } = await supabase
      .from("profiles")
      .update({ allowed_attempts: allowedAttempts })
      .eq("id", studentId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const { fullName, allowedAttempts = 3 } = await req.json();
    const supabase = createAdminClient();

    const { data, error } = await supabase
      .from("profiles")
      .insert({
        id: crypto.randomUUID(),
        full_name: fullName,
        role: "student",
        allowed_attempts: allowedAttempts,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, student: data });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const { user, errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  const superAdminEmail = (
    process.env.SUPER_ADMIN_EMAIL || "skpatil6396@gmail.com"
  )
    .trim()
    .toLowerCase();

  if ((user?.email || "").trim().toLowerCase() !== superAdminEmail) {
    return NextResponse.json(
      { error: "Forbidden: Only the Super Administrator can remove students." },
      { status: 403 }
    );
  }

  try {
    const { searchParams } = new URL(req.url);
    const studentId = searchParams.get("studentId");

    if (!studentId) {
      return NextResponse.json(
        { error: "studentId is required" },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();

    // 1. Delete exam sessions for this student (cascades or cleans up)
    const { data: userExams } = await supabase
      .from("user_exams")
      .select("id")
      .eq("user_id", studentId);

    if (userExams && userExams.length > 0) {
      const ueIds = userExams.map((ue) => ue.id);
      await supabase.from("responses").delete().in("user_exam_id", ueIds);
      await supabase.from("user_exams").delete().eq("user_id", studentId);
    }

    // 2. Delete profile row (only if role === 'student')
    const { error: profErr } = await supabase
      .from("profiles")
      .delete()
      .eq("id", studentId)
      .eq("role", "student");

    if (profErr) {
      return NextResponse.json({ error: profErr.message }, { status: 500 });
    }

    // 3. Delete Supabase Auth user if present
    await supabase.auth.admin.deleteUser(studentId).catch(() => {});

    return NextResponse.json({ success: true, message: "Student removed" });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to remove student" },
      { status: 500 }
    );
  }
}
