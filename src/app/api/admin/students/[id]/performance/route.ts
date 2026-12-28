import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth-guard";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const studentId = params.id;
    const supabase = createAdminClient();

    const [profileRes, sessionsRes] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", studentId).maybeSingle(),
      supabase
        .from("user_exams")
        .select(
          `
          id,
          exam_id,
          status,
          score,
          attempts_used,
          violation_count,
          started_at,
          completed_at,
          exams (
            id,
            title,
            type,
            duration,
            total_questions
          )
        `
        )
        .eq("user_id", studentId)
        .order("started_at", { ascending: false }),
    ]);

    if (sessionsRes.error) {
      return NextResponse.json(
        { error: sessionsRes.error.message },
        { status: 500 }
      );
    }

    const attempts = (sessionsRes.data || []) as any[];
    const mockAttempts = attempts.filter(
      (a) => (a.exams?.type || "mock") !== "practice"
    );
    const practiceAttempts = attempts.filter(
      (a) => a.exams?.type === "practice"
    );

    const calcAvg = (list: any[]) => {
      const scored = list.filter((x) => typeof x.score === "number");
      if (scored.length === 0) return "0.0";
      const sum = scored.reduce((acc, x) => acc + Number(x.score || 0), 0);
      return (sum / scored.length).toFixed(1);
    };

    const totalViolations = attempts.reduce(
      (acc, a) => acc + Number(a.violation_count || 0),
      0
    );

    return NextResponse.json({
      student: profileRes.data || null,
      summary: {
        mockAttempted: mockAttempts.length,
        mockAvgScore: calcAvg(mockAttempts),
        practiceSolved: practiceAttempts.filter(
          (p) => p.status === "completed"
        ).length,
        practiceAttempted: practiceAttempts.length,
        practiceAvgScore: calcAvg(practiceAttempts),
        totalViolations,
      },
      attempts,
    });
  } catch (err: any) {
    console.error("Student performance error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to load student performance" },
      { status: 500 }
    );
  }
}
