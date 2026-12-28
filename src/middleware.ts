import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

type CookieToSet = {
  name: string;
  value: string;
  options?: any;
};

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // If environment variables are placeholder or missing, allow request through during build/demo
  if (!supabaseUrl || !supabaseAnonKey || supabaseUrl.includes("your-project") || supabaseAnonKey.includes("dummy")) {
    return response;
  }

  try {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: CookieToSet[]) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          response = NextResponse.next({
            request: { headers: request.headers },
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    });

    const {
      data: { user },
    } = await supabase.auth.getUser();

    const path = request.nextUrl.pathname;

    // Allow public access to /admin/login and /login
    if (path === "/admin/login" || path === "/login") {
      return response;
    }

    // Allow authenticated users on /verify-otp and /api/auth/*
    if (path === "/verify-otp" || path.startsWith("/api/auth")) {
      return response;
    }

    // Protect /api/admin/* endpoints
    if (path.startsWith("/api/admin")) {
      if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();

      if (profile?.role !== "admin") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      return response;
    }

    // Protected paths
    if (!user) {
      if (path.startsWith("/admin")) {
        const redirectUrl = new URL("/admin/login", request.url);
        redirectUrl.searchParams.set("redirect", path);
        return NextResponse.redirect(redirectUrl);
      }

      if (path.startsWith("/student") || path.startsWith("/exam")) {
        const redirectUrl = new URL("/login", request.url);
        redirectUrl.searchParams.set("redirect", path);
        return NextResponse.redirect(redirectUrl);
      }
    }

    if (user && (path.startsWith("/student") || path.startsWith("/exam"))) {
      if (user.user_metadata?.otp_pending === true) {
        return NextResponse.redirect(new URL("/verify-otp", request.url));
      }
    }

    if (user && path.startsWith("/admin") && path !== "/admin/login") {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();

      if (profile?.role !== "admin") {
        return NextResponse.redirect(new URL("/student/dashboard", request.url));
      }
    }
  } catch (err) {
    console.error("Middleware auth error:", err);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
