import { InventoryAndRmaView } from "@/components/console/InventoryAndRmaView";
import { getConsole, rows } from "@/lib/data";
import type { InventoryItem, Ticket } from "@/lib/types";

export const metadata = { title: "Inventory & RMA" };

export default async function InventoryPage() {
  const { supabase } = await getConsole();
  const [items, rmas, accounts] = await Promise.all([
    rows<InventoryItem[]>(supabase.from("solar_inventory").select("*").order("category").order("sku")),
    rows<Ticket[]>(supabase.from("tickets").select("*").in("status", ["RMA Approved"]).order("created_at", { ascending: false }).limit(8)),
    rows<{ account_name: string }[]>(supabase.from("solar_accounts").select("account_name").order("account_name")),
  ]);
  return (
    <InventoryAndRmaView
      items={items.map((i) => ({ ...i, unit_wholesale_price: Number(i.unit_wholesale_price) }))}
      rmas={rmas}
      accounts={accounts.map((a) => a.account_name)}
    />
  );
}
