import React from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import StudentManagementClient from "@/components/admin/StudentManagementClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export default async function StudentManagementPage() {
  let students: any[] = [];
  let isSuperAdmin = false;

  try {
    const serverSupabase = await createClient();
    const {
      data: { user },
    } = await serverSupabase.auth.getUser();

    const superAdminEmail = (
      process.env.SUPER_ADMIN_EMAIL || "skpatil6396@gmail.com"
    )
      .trim()
      .toLowerCase();
    isSuperAdmin =
      Boolean(user?.email) &&
      user!.email!.trim().toLowerCase() === superAdminEmail;

    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("role", "student");

    if (!error && data) {
      students = data.sort((a: any, b: any) => {
        if (a.created_at && b.created_at) {
          return (
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          );
        }
        return 0;
      });
    }
  } catch (err) {
    console.error("Student management server fetch error:", err);
  }

  return (
    <StudentManagementClient
      initialStudents={students}
      isSuperAdmin={isSuperAdmin}
    />
  );
}
