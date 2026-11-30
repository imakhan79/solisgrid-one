import { CallButton } from "@/components/console/CallButton";
import { Bar, PageHeader } from "@/components/console/ui";
import { getConsole, rows } from "@/lib/data";
import type { Deal, EnergySite, SolarAccount, Ticket } from "@/lib/types";
import { cx, power, usd } from "@/lib/format";

export const metadata = { title: "Customer 360" };

export default async function AccountsPage() {
  const { supabase } = await getConsole();
  const [accounts, deals, sites, tickets] = await Promise.all([
    rows<SolarAccount[]>(supabase.from("solar_accounts").select("*").order("account_name")),
    rows<Pick<Deal, "account_id" | "amount" | "stage">[]>(supabase.from("deals").select("account_id, amount, stage")),
    rows<Pick<EnergySite, "account_id" | "grid_status">[]>(supabase.from("energy_sites").select("account_id, grid_status")),
    rows<Pick<Ticket, "account_name" | "status">[]>(supabase.from("tickets").select("account_name, status").neq("status", "Resolved")),
  ]);

  return (
    <div className="grid gap-6">
      <PageHeader eyebrow="Customer 360" title="Installer & Energy Accounts" description="Credit, pipeline, energy sites and service history for every installer partner, distributor and commercial site." />
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[980px] text-sm">
          <thead className="bg-alabaster text-left text-xs text-muted">
            <tr><th className="px-5 py-2.5 font-semibold">Account</th><th className="px-4 font-semibold">Contact</th><th className="px-4 text-right font-semibold">Active capacity</th><th className="w-52 px-4 font-semibold">Credit line</th><th className="px-4 text-right font-semibold">Open pipeline</th><th className="px-4 font-semibold">Sites</th><th className="px-4 text-right font-semibold">Tickets</th><th className="px-5" /></tr>
          </thead>
          <tbody>
            {accounts.map((a) => {
              const limit = Number(a.credit_limit), used = Number(a.credit_used), ratio = used / Math.max(1, limit);
              const pipe = deals.filter((d) => d.account_id === a.id && d.stage !== "Commissioned / Won").reduce((s, d) => s + Number(d.amount), 0);
              const own = sites.filter((s) => s.account_id === a.id);
              const faults = own.filter((s) => s.grid_status === "Inverter Fault").length;
              const open = tickets.filter((t) => t.account_name === a.account_name).length;
              return (
                <tr key={a.id} className="border-t border-line hover:bg-alabaster/60">
                  <td className="px-5 py-3"><p className="font-semibold">{a.account_name}</p><p className="text-xs text-muted">{a.account_type} · {a.region}</p></td>
                  <td className="px-4"><p>{a.contact_name}</p><p className="kpi text-xs text-muted">{a.contact_phone}</p></td>
                  <td className="kpi px-4 text-right">{power(Number(a.active_capacity_kw))}</td>
                  <td className="px-4">
                    <Bar value={used} max={limit} tone={ratio > 0.9 ? "bg-alert" : ratio > 0.7 ? "bg-harvest" : "bg-gridgreen"} />
                    <p className={cx("kpi mt-1 text-[11px]", ratio > 0.9 ? "text-alert" : "text-muted")}>{usd(limit - used)} available of {usd(limit)}</p>
                  </td>
                  <td className="kpi px-4 text-right font-semibold">{usd(pipe)}</td>
                  <td className="px-4 text-xs">{own.length ? <>{own.length} site{own.length > 1 ? "s" : ""}{faults ? <span className="chip ml-1.5 bg-alert text-white">{faults} fault</span> : null}</> : <span className="text-muted">—</span>}</td>
                  <td className="kpi px-4 text-right">{open}</td>
                  <td className="px-5 text-right"><CallButton label="Call" target={{ accountName: a.account_name, contactName: a.contact_name, phone: a.contact_phone, purpose: "an account check-in" }} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
