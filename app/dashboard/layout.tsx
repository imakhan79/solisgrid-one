import { ConsoleShell } from "@/components/console/ConsoleShell";
import type { DirectoryEntry } from "@/components/console/PersistentSoftphoneDock";
import { getConsole, rows } from "@/lib/data";
import type { Agent, AppNotification, CallQueue } from "@/lib/types";

export const metadata = { title: "Command Center" };

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const { supabase, user } = await getConsole();
  const [agents, queues, notifications, directory] = await Promise.all([
    rows<Agent[]>(supabase.from("agent_roster").select("*").eq("is_self", true).limit(1)),
    rows<CallQueue[]>(supabase.from("call_queues").select("*")),
    rows<AppNotification[]>(supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(15)),
    rows<DirectoryEntry[]>(supabase.from("solar_accounts").select("account_name, contact_name, contact_phone").order("account_name")),
  ]);
  const me = agents[0];
  const waiting = queues.reduce((s, q) => s + q.waiting_calls, 0);
  const busy = queues.filter((q) => q.waiting_calls > 0);
  const avgWait = busy.length ? Math.round(busy.reduce((s, q) => s + q.longest_wait_seconds, 0) / busy.length) : 0;
  const name = (user.user_metadata?.full_name as string | undefined) || me?.agent_name || user.email || "Agent";

  return (
    <ConsoleShell
      user={{ name, email: user.email ?? "" }}
      presence={{ value: me?.presence ?? "Offline", since: me?.status_since ?? new Date().toISOString() }}
      queue={{ waiting, avgWait }}
      notifications={notifications}
      directory={directory}
    >
      {children}
    </ConsoleShell>
  );
}
