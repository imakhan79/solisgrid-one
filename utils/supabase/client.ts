import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { LOCAL_MODE } from "@/lib/local/mode";

/**
 * Browser client, used for Realtime subscriptions. Reads and writes go through server actions.
 * Local mode has no Realtime server, so a no-op stand-in is returned and views poll instead.
 */
export function createClient(): SupabaseClient | null {
  if (LOCAL_MODE) return null;
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
}
