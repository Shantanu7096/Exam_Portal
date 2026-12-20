import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth-guard";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const supabase = createAdminClient();
    const { searchParams } = new URL(req.url);
    const examId = searchParams.get("examId");

    let query = supabase
      .from("user_exams")
      .select(`
        id,
        user_id,
        exam_id,
        status,
        score,
        attempts_used,
        violation_count,
        started_at,
        completed_at,
        remaining_time,
        profiles (
          id,
          full_name,
          role
        ),
        exams (
          id,
          title,
          duration,
          total_questions,
          type
        )
      `)
      .order("completed_at", { ascending: false });

    if (examId) {
      query = query.eq("exam_id", examId);
    }

    const { data: results, error } = await query;

    if (error) {
      console.error("Admin results fetch error:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ results: results || [] });
  } catch (err: any) {
    console.error("Admin results error:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
