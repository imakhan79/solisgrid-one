"use client";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";

/**
 * Keeps server-rendered console data fresh. With Supabase it subscribes to Realtime changes on the
 * given tables; in local mode (no Realtime server) it polls with a router refresh instead.
 */
export function LiveSync({ tables, pollMs = 20000 }: { tables: string[]; pollMs?: number }) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const key = tables.join(",");

  useEffect(() => {
    const refresh = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => { if (document.visibilityState === "visible") router.refresh(); }, 400);
    };
    const supabase = createClient();
    if (!supabase) {
      const id = setInterval(refresh, pollMs);
      return () => clearInterval(id);
    }
    const channel = supabase.channel(`console:${key}`);
    for (const table of key.split(",")) {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, refresh);
    }
    channel.subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [key, pollMs, router]);

  return null;
}
