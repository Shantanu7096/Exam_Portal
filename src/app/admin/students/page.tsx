import React from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import StudentManagementClient from "@/components/admin/StudentManagementClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export default async function StudentManagementPage() {
  let students: any[] = [];

  try {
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

  return <StudentManagementClient initialStudents={students} />;
}
