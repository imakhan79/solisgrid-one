import { ContactCenterWallboardView } from "@/components/console/ContactCenterWallboardView";
import { getConsole, rows } from "@/lib/data";
import type { Agent, CallQueue, DialerCampaign, VoiceCall } from "@/lib/types";

export const metadata = { title: "Contact Center" };

export default async function ContactCenterPage() {
  const { supabase } = await getConsole();
  const [agents, queues, campaigns, calls] = await Promise.all([
    rows<Agent[]>(supabase.from("agent_roster").select("*").order("is_self", { ascending: false }).order("agent_type").order("agent_name")),
    rows<CallQueue[]>(supabase.from("call_queues").select("*").order("ivr_digit")),
    rows<DialerCampaign[]>(supabase.from("dialer_campaigns").select("*").order("created_at")),
    rows<VoiceCall[]>(supabase.from("voice_calls").select("*").order("created_at", { ascending: false }).limit(15)),
  ]);
  return <ContactCenterWallboardView agents={agents} queues={queues} campaigns={campaigns} calls={calls} />;
}
