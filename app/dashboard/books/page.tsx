import { MilestoneBooksView } from "@/components/console/MilestoneBooksView";
import { getConsole, rows } from "@/lib/data";
import type { Invoice, SolarAccount } from "@/lib/types";

export const metadata = { title: "Milestone Books" };

export default async function BooksPage() {
  const { supabase } = await getConsole();
  const [invoices, accounts] = await Promise.all([
    rows<Invoice[]>(supabase.from("invoices").select("*").order("created_at", { ascending: false })),
    rows<SolarAccount[]>(supabase.from("solar_accounts").select("*").order("account_name")),
  ]);
  return (
    <MilestoneBooksView
      invoices={invoices.map((i) => ({ ...i, amount: Number(i.amount) }))}
      accounts={accounts.map((a) => ({ ...a, credit_limit: Number(a.credit_limit), credit_used: Number(a.credit_used) }))}
      today={new Date().toISOString().slice(0, 10)}
    />
  );
}
