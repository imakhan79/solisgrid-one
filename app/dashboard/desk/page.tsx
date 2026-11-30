import { OmnichannelDeskView } from "@/components/console/OmnichannelDeskView";
import { getConsole, rows } from "@/lib/data";
import type { Ticket } from "@/lib/types";

export const metadata = { title: "Omnichannel Desk" };

export default async function DeskPage() {
  const { supabase } = await getConsole();
  const [tickets, contacts, skus] = await Promise.all([
    rows<Ticket[]>(supabase.from("tickets").select("*").order("created_at", { ascending: false }).limit(200)),
    rows<{ account_name: string; contact_name: string | null; contact_phone: string | null }[]>(supabase.from("solar_accounts").select("account_name, contact_name, contact_phone").order("account_name")),
    rows<{ sku: string }[]>(supabase.from("solar_inventory").select("sku").order("sku")),
  ]);
  return <OmnichannelDeskView tickets={tickets} contacts={contacts} skus={skus.map((s) => s.sku)} />;
}
