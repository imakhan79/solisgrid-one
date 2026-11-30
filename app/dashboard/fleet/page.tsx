import { EnergyFleetWallboardView } from "@/components/console/EnergyFleetWallboardView";
import { getConsole, rows } from "@/lib/data";
import type { EnergySite, KbArticle } from "@/lib/types";

export const metadata = { title: "Fleet Wallboard" };

export default async function FleetPage() {
  const { supabase } = await getConsole();
  const [sites, kb] = await Promise.all([
    rows<EnergySite[]>(supabase.from("energy_sites").select("*, account:solar_accounts(account_name, contact_name, contact_phone)").order("site_name")),
    rows<KbArticle[]>(supabase.from("kb_articles").select("*")),
  ]);
  return <EnergyFleetWallboardView initial={sites} kb={kb} />;
}
