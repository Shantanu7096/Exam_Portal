import type { SupabaseClient } from "@supabase/supabase-js";
import { sendExamScheduleReminderEmail } from "@/lib/email";

export async function notifyStudentsOfScheduledExam(
  supabaseAdmin: SupabaseClient,
  {
    examId,
    title,
    startTime,
    endTime,
    duration,
    origin,
  }: {
    examId: string;
    title: string;
    startTime: string;
    endTime?: string | null;
    duration: number;
    origin?: string;
  }
) {
  try {
    const [profilesRes, authRes] = await Promise.all([
      supabaseAdmin.from("profiles").select("id").eq("role", "student"),
      supabaseAdmin.auth.admin.listUsers({ perPage: 1000 }),
    ]);

    const studentIds = new Set(
      (profilesRes.data || []).map((p: any) => p.id as string)
    );
    const toEmails = (authRes.data?.users || [])
      .filter((u: any) => u.email && studentIds.has(u.id))
      .map((u: any) => u.email as string);

    if (toEmails.length === 0) {
      return { sentCount: 0, configured: true };
    }

    const baseUrl =
      origin ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      "https://exam-portal-mocha.vercel.app";

    return await sendExamScheduleReminderEmail({
      toEmails,
      examTitle: title,
      startTime,
      endTime,
      duration,
      examUrl: `${baseUrl}/exam/${examId}`,
    });
  } catch (err) {
    console.error("Failed to notify students of scheduled exam:", err);
    return { sentCount: 0, configured: false };
  }
}
