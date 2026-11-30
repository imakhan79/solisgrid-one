import Link from "next/link";
import { ArrowRight, Bot, Receipt, TriangleAlert, Wrench } from "lucide-react";
import { APPS } from "@/components/console/apps";
import { Kpi, PageHeader, StatusChip } from "@/components/console/ui";
import { getConsole, rows } from "@/lib/data";
import { DEAL_STAGES, type Deal, type EnergySite, type Invoice, type Ticket, type VoiceCall } from "@/lib/types";
import { clock, compactUsd, cx, power, relTime, usd } from "@/lib/format";

export default async function CommandCenter() {
  const { supabase, user } = await getConsole();
  const [deals, sites, tickets, invoices, calls, queues] = await Promise.all([
    rows<Deal[]>(supabase.from("deals").select("id, title, amount, stage, ai_win_probability, system_size_kw")),
    rows<EnergySite[]>(supabase.from("energy_sites").select("*, account:solar_accounts(account_name, contact_name, contact_phone)")),
    rows<Ticket[]>(supabase.from("tickets").select("*").neq("status", "Resolved").order("created_at", { ascending: false })),
    rows<Invoice[]>(supabase.from("invoices").select("*")),
    rows<VoiceCall[]>(supabase.from("voice_calls").select("*").order("created_at", { ascending: false }).limit(6)),
    rows<{ waiting_calls: number; service_level_percent: number }[]>(supabase.from("call_queues").select("waiting_calls, service_level_percent")),
  ]);
  const open = deals.filter((d) => d.stage !== "Commissioned / Won");
  const faults = sites.filter((s) => s.grid_status === "Inverter Fault");
  const overdue = invoices.filter((i) => i.status === "Overdue");
  const critical = tickets.filter((t) => t.priority === "Critical" || t.priority === "High");
  const output = sites.reduce((s, x) => s + Number(x.live_output_kw), 0);
  const capacity = sites.reduce((s, x) => s + Number(x.capacity_kw), 0);
  const sl = queues.length ? Math.round(queues.reduce((s, q) => s + q.service_level_percent, 0) / queues.length) : 0;
  const first = ((user.user_metadata?.full_name as string | undefined) ?? "").split(" ")[0];
  const byStage = DEAL_STAGES.map((s) => ({ s, total: deals.filter((d) => d.stage === s).reduce((a, d) => a + Number(d.amount), 0) }));
  const maxStage = Math.max(1, ...byStage.map((x) => x.total));

  return (
    <div className="grid gap-6">
      <PageHeader eyebrow="Command Center" title={`Good to see you${first ? `, ${first}` : ""}.`} description="Everything that needs you across distribution, energy assets and the contact center." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
        <Kpi label="Open pipeline" value={compactUsd(open.reduce((s, d) => s + Number(d.amount), 0))} sub={`${open.length} deals`} tone="pine" />
        <Kpi label="Fleet generation" value={power(output)} sub={`of ${power(capacity)} managed`} tone="harvest" />
        <Kpi label="Inverter faults" value={faults.length} sub={faults.map((f) => f.fault_code).join(" · ") || "All sites online"} tone={faults.length ? "alert" : "gridgreen"} />
        <Kpi label="Calls waiting" value={queues.reduce((s, q) => s + q.waiting_calls, 0)} sub={`Service level ${sl}%`} tone="terracotta" />
        <Kpi label="High-priority tickets" value={critical.length} sub={`${tickets.length} open in total`} tone={critical.length ? "harvest" : "gridgreen"} />
        <Kpi label="Overdue A/R" value={compactUsd(overdue.reduce((s, i) => s + Number(i.amount), 0))} sub={`${overdue.length} invoices`} tone={overdue.length ? "alert" : "gridgreen"} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <section className="card p-5">
          <h2 className="font-bold text-pine">Needs attention</h2>
          <ul className="mt-4 grid gap-2">
            {faults.map((s) => (
              <Attention key={s.id} href="/dashboard/fleet" icon={<TriangleAlert className="size-4" />} tone="alert" title={`${s.fault_code} at ${s.site_name}`} sub={`${s.account?.account_name ?? ""} · last ping ${relTime(s.last_ping)}`} />
            ))}
            {critical.slice(0, 4).map((t) => (
              <Attention key={t.id} href="/dashboard/desk" icon={<Wrench className="size-4" />} tone="harvest" title={t.subject} sub={`${t.ticket_number} · ${t.account_name} · ${t.status}`} />
            ))}
            {overdue.map((i) => (
              <Attention key={i.id} href="/dashboard/books" icon={<Receipt className="size-4" />} tone="terracotta" title={`${i.invoice_number} overdue · ${usd(Number(i.amount))}`} sub={`${i.account_name} · ${i.billing_milestone}`} />
            ))}
            {!faults.length && !critical.length && !overdue.length && <li className="text-sm text-muted">Nothing urgent. Nice work.</li>}
          </ul>
        </section>

        <section className="card p-5">
          <h2 className="font-bold text-pine">Pipeline by stage</h2>
          <ul className="mt-4 grid gap-3">
            {byStage.map(({ s, total }) => (
              <li key={s} className="grid grid-cols-[150px_1fr_auto] items-center gap-3 text-sm">
                <span className="truncate text-muted">{s}</span>
                <span className="h-2.5 overflow-hidden rounded-full bg-obsidian/[0.06]"><span className="block h-full rounded-full bg-pine" style={{ width: `${Math.max(2, (total / maxStage) * 100)}%` }} /></span>
                <span className="kpi w-20 text-right font-semibold">{compactUsd(total)}</span>
              </li>
            ))}
          </ul>
          <Link href="/dashboard/pipeline" className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-terracotta hover:underline">Open pipeline &amp; CPQ <ArrowRight className="size-4" /></Link>
        </section>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
        <section className="card p-5">
          <h2 className="font-bold text-pine">Recent calls</h2>
          <ul className="mt-4 grid gap-3">
            {calls.map((c) => (
              <li key={c.id} className="flex items-start gap-3">
                <span className={cx("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full text-white", c.direction === "AI Voice Triage" ? "bg-terracotta" : "bg-pine")}>
                  {c.direction === "AI Voice Triage" ? <Bot className="size-4" /> : <span className="text-[11px] font-bold">{(c.caller_name ?? "?").split(" ").map((w) => w[0]).slice(0, 2).join("")}</span>}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{c.caller_name} · {c.account_name}</p>
                  <p className="line-clamp-2 text-xs text-muted">{c.ai_summary}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5"><StatusChip value={c.disposition} /><StatusChip value={c.sentiment} /><span className="kpi text-[11px] text-muted">{clock(c.duration_seconds)} · {relTime(c.created_at)}</span></p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="card p-5">
          <h2 className="font-bold text-pine">Apps</h2>
          <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {APPS.filter((a) => a.href !== "/dashboard").map((a) => (
              <li key={a.href}>
                <Link href={a.href} className="flex flex-col items-center gap-2 rounded-lg border border-line p-3 text-center text-xs font-semibold transition-colors hover:border-pine/40 hover:bg-alabaster">
                  <span className={cx("flex size-10 items-center justify-center rounded-lg text-white", a.tint)}><a.icon className="size-5" /></span>{a.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

function Attention({ href, icon, tone, title, sub }: { href: string; icon: React.ReactNode; tone: "alert" | "harvest" | "terracotta"; title: string; sub: string }) {
  const bg = { alert: "bg-alert", harvest: "bg-harvest", terracotta: "bg-terracotta" }[tone];
  return (
    <li>
      <Link href={href} className="flex items-center gap-3 rounded-lg border border-line px-3 py-2.5 transition-colors hover:bg-alabaster">
        <span className={cx("flex size-8 shrink-0 items-center justify-center rounded-lg text-white", bg)}>{icon}</span>
        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{title}</span><span className="block truncate text-xs text-muted">{sub}</span></span>
        <ArrowRight className="size-4 text-muted" />
      </Link>
    </li>
  );
}
