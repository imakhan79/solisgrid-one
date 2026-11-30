import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { LOCAL_MODE } from "@/lib/local/mode";

/** RLS-scoped Supabase client acting as the signed-in user. Use for every read and write. */
export async function createClient() {
  const cookieStore = await cookies();
  if (LOCAL_MODE) {
    // No Supabase keys: embedded Postgres running supabase/schema.sql (see lib/local).
    const { createLocalServerClient } = await import("@/lib/local/client");
    const safe = (fn: () => void) => {
      try { fn(); } catch { /* Server Component render: cookies are read-only there */ }
    };
    return createLocalServerClient({
      get: (name) => cookieStore.get(name)?.value,
      set: (name, value) =>
        safe(() => cookieStore.set(name, value, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 30 })),
      delete: (name) => safe(() => cookieStore.delete(name)),
    });
  }
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component: proxy.ts refreshes the session instead.
        }
      },
    },
  });
}

/** The verified user (validates the session server-side), or null. */
export async function getUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user;
}
