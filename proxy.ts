import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { LOCAL_SESSION_COOKIE } from "@/lib/local/mode";

// Next.js 16 renamed middleware.ts to proxy.ts. Refreshes the Supabase session cookie on every
// request and gates /dashboard. This is an optimistic check: RLS enforces authorization.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const toLogin = () => {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  };
  const gated = request.nextUrl.pathname.startsWith("/dashboard");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    // Local mode: the signed session cookie is verified server-side on every query.
    if (gated && !request.cookies.get(LOCAL_SESSION_COOKIE)) return toLogin();
    return response;
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  if (gated && !data?.claims) return toLogin();
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
