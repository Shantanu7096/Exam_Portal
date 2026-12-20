import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Verifies that the incoming request is from an authenticated user whose
 * `public.profiles.role` is strictly `'admin'`.
 * Returns `{ user, errorResponse }` — if `errorResponse` is non-null, return it immediately.
 */
export async function requireAdmin(): Promise<{
  user: any | null;
  errorResponse: NextResponse | null;
}> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return {
        user: null,
        errorResponse: NextResponse.json(
          { error: "Unauthorized: Administrator sign-in required." },
          { status: 401 }
        ),
      };
    }

    const adminClient = createAdminClient();
    const { data: profile, error: profileError } = await adminClient
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError || profile?.role !== "admin") {
      return {
        user: null,
        errorResponse: NextResponse.json(
          { error: "Forbidden: Administrator privileges required." },
          { status: 403 }
        ),
      };
    }

    return { user, errorResponse: null };
  } catch (err) {
    console.error("Admin auth guard error:", err);
    return {
      user: null,
      errorResponse: NextResponse.json(
        { error: "Authentication check failed." },
        { status: 401 }
      ),
    };
  }
}
