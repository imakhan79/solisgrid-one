"use client";
import { useState } from "react";
import { AlarmClock, CheckCircle2, Loader2, Plus, Send } from "lucide-react";
import { createInvoice, setInvoiceStatus, sweepOverdueInvoices } from "@/app/actions/solisgrid";
import { INVOICE_STATUSES, MILESTONES, type Invoice, type SolarAccount } from "@/lib/types";
import { cx, shortDate, usd } from "@/lib/format";
import { Bar, Kpi, Modal, PageHeader, StatusChip, useAction } from "./ui";

const MILESTONE_TONE: Record<string, string> = { "Equipment Deposit": "bg-pine", "Warehouse Dispatch": "bg-harvest", "PTO Commissioning": "bg-gridgreen", "O&M Retainer": "bg-terracotta" };

export function MilestoneBooksView({ invoices, accounts, today }: { invoices: Invoice[]; accounts: SolarAccount[]; today: string }) {
  const { run, busy } = useAction();
  const [filter, setFilter] = useState("All");
  const [creating, setCreating] = useState(false);

  const outstanding = invoices.filter((i) => i.status === "Sent" || i.status === "Overdue");
  const overdue = invoices.filter((i) => i.status === "Overdue");
  const paid = invoices.filter((i) => i.status === "Paid");
  const sum = (xs: Invoice[]) => xs.reduce((s, i) => s + i.amount, 0);
  const byMilestone = MILESTONES.map((m) => ({ m, total: sum(invoices.filter((i) => i.billing_milestone === m)) }));
  const maxM = Math.max(1, ...byMilestone.map((x) => x.total));
  const shown = invoices.filter((i) => filter === "All" || i.status === filter);
  const pastDue = invoices.filter((i) => i.status === "Sent" && i.due_date < today).length;

  return (
    <div className="grid gap-6">
      <PageHeader eyebrow="Module 5 · Finance" title="Milestone Books" description="Deposit, dispatch, PTO and O&M milestone invoicing on Net-30 terms, tied to installer credit lines.">
        <button type="button" className="btn btn-outline" disabled={busy("sweep")} onClick={() => run(() => sweepOverdueInvoices(), { key: "sweep" })}>
          {busy("sweep") ? <Loader2 className="size-4 animate-spin" /> : <AlarmClock className="size-4" />}Run overdue sweep{pastDue ? ` (${pastDue})` : ""}
        </button>
        <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><Plus className="size-4" />New invoice</button>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Outstanding A/R" value={usd(sum(outstanding))} sub={`${outstanding.length} open invoices`} tone="pine" />
        <Kpi label="Overdue" value={usd(sum(overdue))} sub={`${overdue.length} past Net-30`} tone={overdue.length ? "alert" : "gridgreen"} />
        <Kpi label="Collected" value={usd(sum(paid))} sub={`${paid.length} paid invoices`} tone="gridgreen" />
        <Kpi label="Drafts" value={invoices.filter((i) => i.status === "Draft").length} sub={usd(sum(invoices.filter((i) => i.status === "Draft")))} tone="harvest" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <section className="card overflow-hidden">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
            <h2 className="font-bold text-pine">Invoices</h2>
            <div role="tablist" aria-label="Status" className="flex flex-wrap gap-1">
              {["All", ...INVOICE_STATUSES].map((s) => (
                <button key={s} type="button" role="tab" aria-selected={filter === s} onClick={() => setFilter(s)} className={cx("rounded-md px-2.5 py-1 text-xs font-semibold", filter === s ? "bg-pine text-white" : "text-muted hover:text-pine")}>{s}</button>
              ))}
            </div>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-alabaster text-left text-xs text-muted"><tr><th className="px-5 py-2 font-semibold">Invoice</th><th className="px-4 font-semibold">Account</th><th className="px-4 font-semibold">Milestone</th><th className="px-4 text-right font-semibold">Amount</th><th className="px-4 font-semibold">Due</th><th className="px-4 font-semibold">Status</th><th className="px-5" /></tr></thead>
              <tbody>
                {shown.map((i) => (
                  <tr key={i.id} className="border-t border-line hover:bg-alabaster/60">
                    <td className="kpi px-5 py-2.5 text-[13px] font-semibold text-pine">{i.invoice_number}</td>
                    <td className="px-4">{i.account_name}</td>
                    <td className="px-4"><span className="flex items-center gap-2 text-xs"><span className={cx("size-2 rounded-full", MILESTONE_TONE[i.billing_milestone])} />{i.billing_milestone}</span></td>
                    <td className="kpi px-4 text-right font-semibold">{usd(i.amount, 2)}</td>
                    <td className={cx("kpi px-4 text-xs", i.status !== "Paid" && i.due_date < today ? "text-alert" : "text-muted")}>{shortDate(i.due_date)}</td>
                    <td className="px-4"><StatusChip value={i.status} /></td>
                    <td className="px-5">
                      <div className="flex justify-end gap-1.5">
                        {i.status === "Draft" && <button type="button" className="btn btn-outline btn-sm" disabled={busy(`s-${i.id}`)} onClick={() => run(() => setInvoiceStatus(i.id, "Sent"), { key: `s-${i.id}` })}><Send className="size-3.5" />Send</button>}
                        {(i.status === "Sent" || i.status === "Overdue") && <button type="button" className="btn btn-primary btn-sm" disabled={busy(`p-${i.id}`)} onClick={() => run(() => setInvoiceStatus(i.id, "Paid"), { key: `p-${i.id}` })}><CheckCircle2 className="size-3.5" />Mark paid</button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="grid content-start gap-6">
          <section className="card p-5">
            <h2 className="font-bold text-pine">Billed by milestone</h2>
            <ul className="mt-4 grid gap-3">
              {byMilestone.map(({ m, total }) => (
                <li key={m}>
                  <div className="flex justify-between text-sm"><span>{m}</span><span className="kpi font-semibold">{usd(total)}</span></div>
                  <Bar value={total} max={maxM} tone={MILESTONE_TONE[m]} className="mt-1.5" />
                </li>
              ))}
            </ul>
          </section>
          <section className="card p-5">
            <h2 className="font-bold text-pine">Installer credit exposure</h2>
            <ul className="mt-4 grid gap-3">
              {[...accounts].sort((a, b) => b.credit_used / b.credit_limit - a.credit_used / a.credit_limit).map((a) => {
                const ratio = a.credit_used / Math.max(1, a.credit_limit);
                return (
                  <li key={a.id}>
                    <div className="flex justify-between gap-2 text-sm"><span className="truncate">{a.account_name}</span><span className={cx("kpi text-xs", ratio > 0.9 ? "text-alert" : "text-muted")}>{Math.round(ratio * 100)}%</span></div>
                    <Bar value={a.credit_used} max={a.credit_limit} tone={ratio > 0.9 ? "bg-alert" : ratio > 0.7 ? "bg-harvest" : "bg-gridgreen"} className="mt-1.5" />
                    <p className="kpi mt-0.5 text-[11px] text-muted">{usd(a.credit_used)} of {usd(a.credit_limit)}</p>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>

      <Modal open={creating} onClose={() => setCreating(false)} title="New milestone invoice">
        <form className="grid gap-4" action={async (fd) => { const res = await run(() => createInvoice(fd), { key: "create" }); if (res.ok) setCreating(false); }}>
          <div><label className="label" htmlFor="ni-acct">Account</label><select id="ni-acct" name="account_name" className="field">{accounts.map((a) => <option key={a.id}>{a.account_name}</option>)}</select></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="ni-ms">Milestone</label><select id="ni-ms" name="billing_milestone" className="field">{MILESTONES.map((m) => <option key={m}>{m}</option>)}</select></div>
            <div><label className="label" htmlFor="ni-amt">Amount (USD)</label><input id="ni-amt" name="amount" type="number" min={1} step="0.01" required className="field kpi" /></div>
          </div>
          <div><label className="label" htmlFor="ni-due">Due date</label><input id="ni-due" name="due_date" type="date" className="field kpi" /></div>
          <p className="-mt-2 text-xs text-muted">Leave the due date empty for Net-30.</p>
          <button type="submit" className="btn btn-primary" disabled={busy("create")}>{busy("create") && <Loader2 className="size-4 animate-spin" />}Create draft</button>
        </form>
      </Modal>
    </div>
  );
}
