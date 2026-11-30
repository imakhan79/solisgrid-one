import { WholesalePipelineCpqView } from "@/components/console/WholesalePipelineCpqView";
import { getConsole, rows } from "@/lib/data";
import type { Deal, InventoryItem, SolarAccount } from "@/lib/types";

export const metadata = { title: "Pipeline & CPQ" };

export default async function PipelinePage() {
  const { supabase } = await getConsole();
  const [deals, accounts, inventory] = await Promise.all([
    rows<Deal[]>(supabase.from("deals").select("*, account:solar_accounts(id, account_name, contact_name, contact_phone, credit_limit, credit_used)").order("created_at", { ascending: false })),
    rows<SolarAccount[]>(supabase.from("solar_accounts").select("*").order("account_name")),
    rows<InventoryItem[]>(supabase.from("solar_inventory").select("*").order("sku")),
  ]);
  const num = (d: Deal): Deal => ({
    ...d, amount: Number(d.amount), system_size_kw: Number(d.system_size_kw), price_per_watt: d.price_per_watt == null ? null : Number(d.price_per_watt),
    account: d.account ? { ...d.account, credit_limit: Number(d.account.credit_limit), credit_used: Number(d.account.credit_used) } : null,
  });
  return (
    <WholesalePipelineCpqView
      deals={deals.map(num)}
      accounts={accounts}
      inventory={inventory.map((i) => ({ ...i, unit_wholesale_price: Number(i.unit_wholesale_price) }))}
    />
  );
}
