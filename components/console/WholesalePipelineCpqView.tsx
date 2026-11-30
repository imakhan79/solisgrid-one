"use client";
import { useState } from "react";
import { Calculator, CheckCircle2, FileText, KanbanSquare, List, Loader2, Plus, Receipt, ShieldAlert, ShieldCheck, Warehouse } from "lucide-react";
import { createDeal, generateMilestoneInvoice, moveDealStage, reserveStock, saveQuote } from "@/app/actions/solisgrid";
import { DEAL_STAGES, MILESTONES, PROJECT_TYPES, type Deal, type DealStage, type InventoryItem, type Milestone, type SolarAccount } from "@/lib/types";
import { compactUsd, cx, num, power, usd } from "@/lib/format";
import { CallButton } from "./CallButton";
import { Bar, Kpi, Modal, PageHeader, StatusChip, useAction } from "./ui";

const STAGE_TONE: Record<DealStage, string> = {
  "Site Survey & Audit": "bg-obsidian/40", "Engineering & Quote": "bg-harvest", "Permitting & Interconnection": "bg-terracotta",
  "Equipment Allocation": "bg-pine", "Commissioned / Won": "bg-gridgreen",
};

export function WholesalePipelineCpqView({ deals, accounts, inventory }: { deals: Deal[]; accounts: SolarAccount[]; inventory: InventoryItem[] }) {
  const [view, setView] = useState<"kanban" | "list">("kanban");
  const [quoteFor, setQuoteFor] = useState<Deal | null>(null);
  const [creating, setCreating] = useState(false);
  const [optimistic, setOptimistic] = useState<Record<string, DealStage>>({});
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<DealStage | null>(null);
  const { run } = useAction();

  const list = deals.map((d) => (optimistic[d.id] && optimistic[d.id] !== d.stage ? { ...d, stage: optimistic[d.id] } : d));
  const open = list.filter((d) => d.stage !== "Commissioned / Won");
  const weighted = open.reduce((s, d) => s + d.amount * (d.ai_win_probability / 100), 0);

  const move = async (id: string, stage: DealStage) => {
    setOptimistic((o) => ({ ...o, [id]: stage }));
    const res = await run(() => moveDealStage(id, stage), { quiet: true });
    if (!res.ok) setOptimistic((o) => { const n = { ...o }; delete n[id]; return n; });
  };

  return (
    <div className="grid gap-6">
      <PageHeader eyebrow="Module 1 · Solar CRM" title="Wholesale Pipeline & CPQ" description="Equipment orders and C&I projects from site survey to commissioning, with per-watt quoting, pallet rounding and credit checks.">
        <div className="flex rounded-lg border border-line bg-white p-0.5" role="radiogroup" aria-label="View">
          <button type="button" role="radio" aria-checked={view === "kanban"} onClick={() => setView("kanban")} className={cx("btn btn-sm", view === "kanban" ? "bg-pine text-white" : "btn-ghost")}><KanbanSquare className="size-4" />Kanban</button>
          <button type="button" role="radio" aria-checked={view === "list"} onClick={() => setView("list")} className={cx("btn btn-sm", view === "list" ? "bg-pine text-white" : "btn-ghost")}><List className="size-4" />List</button>
        </div>
        <button type="button" className="btn btn-outline" onClick={() => setQuoteFor(open[0] ?? null)} disabled={!open.length}><Calculator className="size-4" />Quick Solar Quote</button>
        <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><Plus className="size-4" />New deal</button>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Open pipeline" value={compactUsd(open.reduce((s, d) => s + d.amount, 0))} sub={`${open.length} open deals`} tone="pine" />
        <Kpi label="AI-weighted forecast" value={compactUsd(weighted)} sub="Amount × AI win probability" tone="terracotta" />
        <Kpi label="Pipeline capacity" value={power(open.reduce((s, d) => s + d.system_size_kw, 0))} sub="DC system size in open deals" tone="harvest" />
        <Kpi label="Commissioned / won" value={compactUsd(list.filter((d) => d.stage === "Commissioned / Won").reduce((s, d) => s + d.amount, 0))} sub={`${list.filter((d) => d.stage === "Commissioned / Won").length} deals`} tone="gridgreen" />
      </div>

      {view === "kanban" ? (
        <div className="grid gap-3 overflow-x-auto pb-2 [grid-template-columns:repeat(5,minmax(250px,1fr))]">
          {DEAL_STAGES.map((stage) => {
            const col = list.filter((d) => d.stage === stage);
            return (
              <section
                key={stage}
                aria-label={stage}
                onDragOver={(e) => { e.preventDefault(); setOver(stage); }}
                onDragLeave={() => setOver((s) => (s === stage ? null : s))}
                onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData("text/plain"); if (id) move(id, stage); setDragId(null); }}
                className={cx("flex min-h-[420px] flex-col rounded-lg border bg-white/60 transition-colors", over === stage ? "border-terracotta bg-terracotta/[0.04]" : "border-line")}
              >
                <header className="flex items-center justify-between gap-2 border-b border-line px-3 py-2.5">
                  <span className="flex min-w-0 items-center gap-2 text-sm font-semibold"><span className={cx("size-2 shrink-0 rounded-full", STAGE_TONE[stage])} /><span className="truncate">{stage}</span></span>
                  <span className="kpi shrink-0 text-xs text-muted">{compactUsd(col.reduce((s, d) => s + d.amount, 0))}</span>
                </header>
                <ul className="grid content-start gap-2 p-2">
                  {col.map((d) => (
                    <li
                      key={d.id}
                      draggable
                      onDragStart={(e) => { e.dataTransfer.setData("text/plain", d.id); setDragId(d.id); }}
                      onDragEnd={() => setDragId(null)}
                      className={cx("card cursor-grab p-3 transition-shadow hover:shadow-[0_8px_24px_-14px_rgb(11_59_45/0.4)] active:cursor-grabbing", dragId === d.id && "opacity-50")}
                    >
                      <p className="text-sm leading-snug font-semibold">{d.title}</p>
                      <p className="mt-0.5 truncate text-xs text-muted">{d.account?.account_name ?? "No account"} · {d.project_type}</p>
                      <div className="mt-3 flex items-baseline justify-between">
                        <span className="kpi text-[15px] font-semibold">{usd(d.amount)}</span>
                        <span className="kpi text-xs text-muted">{power(d.system_size_kw)}{d.price_per_watt ? ` · $${d.price_per_watt}/W` : ""}</span>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <Bar value={d.ai_win_probability} max={100} tone={d.ai_win_probability >= 70 ? "bg-gridgreen" : d.ai_win_probability >= 40 ? "bg-harvest" : "bg-terracotta"} className="flex-1" />
                        <span className="kpi text-[11px] text-muted" title="AI win probability">{d.ai_win_probability}%</span>
                      </div>
                      <div className="mt-3 flex items-center gap-1.5">
                        <button type="button" onClick={() => setQuoteFor(d)} className="btn btn-outline btn-sm flex-1"><Calculator className="size-3.5" />Quote</button>
                        {d.account && <CallButton target={{ accountName: d.account.account_name, contactName: d.account.contact_name, phone: d.account.contact_phone, purpose: d.title }} />}
                        <label className="sr-only" htmlFor={`stage-${d.id}`}>Move stage</label>
                        <select id={`stage-${d.id}`} value={d.stage} onChange={(e) => move(d.id, e.target.value as DealStage)} className="h-8 w-8 cursor-pointer appearance-none rounded-lg border border-line bg-white text-center text-xs" title="Move to stage">
                          {DEAL_STAGES.map((s, i) => <option key={s} value={s}>{i + 1}. {s}</option>)}
                        </select>
                      </div>
                    </li>
                  ))}
                  {!col.length && <li className="rounded-lg border border-dashed border-line px-3 py-6 text-center text-xs text-muted">Drop deals here</li>}
                </ul>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="bg-alabaster text-left text-xs text-muted">
              <tr><th className="px-4 py-2.5 font-semibold">Deal</th><th className="px-4 font-semibold">Account</th><th className="px-4 font-semibold">Type</th><th className="px-4 text-right font-semibold">Size</th><th className="px-4 text-right font-semibold">Amount</th><th className="px-4 font-semibold">AI win</th><th className="px-4 font-semibold">Stage</th><th className="px-4" /></tr>
            </thead>
            <tbody>
              {list.map((d) => (
                <tr key={d.id} className="border-t border-line hover:bg-alabaster/60">
                  <td className="px-4 py-2.5 font-semibold">{d.title}</td>
                  <td className="px-4 text-muted">{d.account?.account_name ?? "—"}</td>
                  <td className="px-4 text-muted">{d.project_type}</td>
                  <td className="kpi px-4 text-right">{power(d.system_size_kw)}</td>
                  <td className="kpi px-4 text-right font-semibold">{usd(d.amount)}</td>
                  <td className="px-4"><span className="kpi text-xs">{d.ai_win_probability}%</span></td>
                  <td className="px-4">
                    <label className="sr-only" htmlFor={`lstage-${d.id}`}>Stage</label>
                    <select id={`lstage-${d.id}`} value={d.stage} onChange={(e) => move(d.id, e.target.value as DealStage)} className="field h-8 py-0 text-xs">
                      {DEAL_STAGES.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </td>
                  <td className="px-4">
                    <div className="flex justify-end gap-1.5">
                      <button type="button" onClick={() => setQuoteFor(d)} className="btn btn-outline btn-sm"><Calculator className="size-3.5" />Quote</button>
                      {d.account && <CallButton target={{ accountName: d.account.account_name, contactName: d.account.contact_name, phone: d.account.contact_phone, purpose: d.title }} />}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={!!quoteFor} onClose={() => setQuoteFor(null)} title="Quick Solar Quote · CPQ Builder" subtitle="Per-watt tier pricing, pallet rounding, live stock and credit validation." wide>
        {quoteFor && <CpqBuilder key={quoteFor.id} deals={open} initial={quoteFor} inventory={inventory} onDone={() => setQuoteFor(null)} />}
      </Modal>
      <Modal open={creating} onClose={() => setCreating(false)} title="New deal">
        <NewDealForm accounts={accounts} onDone={() => setCreating(false)} />
      </Modal>
    </div>
  );
}

// ------------------------------------------------------------------ CPQ
const parseNum = (s: string | null) => Number(String(s ?? "").replace(/[^\d.]/g, "")) || 0;
/** Volume tiers on DC kW. */
const TIERS = [
  { min: 0, discount: 0, label: "List" }, { min: 100, discount: 0.03, label: "Tier 2 (100 kW+)" },
  { min: 500, discount: 0.06, label: "Tier 3 (500 kW+)" }, { min: 1000, discount: 0.09, label: "Tier 4 (1 MW+)" },
];
const FREIGHT_PER_PALLET = 185;

function CpqBuilder({ deals, initial, inventory, onDone }: { deals: Deal[]; initial: Deal; inventory: InventoryItem[]; onDone: () => void }) {
  const { run, busy } = useAction();
  const [dealId, setDealId] = useState(initial.id);
  const deal = deals.find((d) => d.id === dealId) ?? initial;
  const panels = inventory.filter((i) => i.category === "Solar Panels");
  const inverters = inventory.filter((i) => i.category === "Hybrid Inverters");
  const batteries = inventory.filter((i) => i.category === "LFP Battery Storage");
  const racking = inventory.find((i) => i.sku === "SG-BOS-BALFR") ?? inventory.find((i) => i.category === "Racking & BOS");

  const initialPanel = panels.find((p) => p.sku === "SG-PNL-580TB") ?? panels[0];
  const targetKw = initial.system_size_kw || 300;
  const [panelSku, setPanelSku] = useState(initialPanel?.sku ?? "");
  const panel = panels.find((p) => p.sku === panelSku);
  const watts = parseNum(panel?.wattage_or_capacity ?? "0");
  const [pallets, setPallets] = useState(() => (panel && watts ? Math.max(1, Math.ceil((targetKw * 1000) / watts / panel.units_per_pallet)) : 1));
  const [invSku, setInvSku] = useState(inverters.find((i) => i.sku === "SG-INV-50T3")?.sku ?? inverters[0]?.sku ?? "");
  const inv = inverters.find((i) => i.sku === invSku);
  const modules = panel ? pallets * panel.units_per_pallet : 0;
  const kw = (modules * watts) / 1000;
  const invKw = parseNum(inv?.wattage_or_capacity ?? "0");
  const [invQty, setInvQty] = useState(() => (invKw ? Math.max(1, Math.ceil((kw / 1.25) / invKw)) : 0));
  const [batSku, setBatSku] = useState(batteries[0]?.sku ?? "");
  const bat = batteries.find((b) => b.sku === batSku);
  const [batQty, setBatQty] = useState(0);
  const [withRacking, setWithRacking] = useState(true);
  const [milestone, setMilestone] = useState<Milestone>("Equipment Deposit");
  const [pct, setPct] = useState(30);

  const tier = [...TIERS].reverse().find((t) => kw >= t.min) ?? TIERS[0];
  const lines = (() => {
    const out: { sku: string; label: string; qty: number; unit: number; total: number; avail: number }[] = [];
    if (panel) out.push({ sku: panel.sku, label: `${panel.product_name} ${panel.wattage_or_capacity}`, qty: modules, unit: panel.unit_wholesale_price, total: modules * panel.unit_wholesale_price, avail: panel.stock_units - panel.reserved_units });
    if (inv && invQty > 0) out.push({ sku: inv.sku, label: `${inv.product_name} ${inv.wattage_or_capacity}`, qty: invQty, unit: inv.unit_wholesale_price, total: invQty * inv.unit_wholesale_price, avail: inv.stock_units - inv.reserved_units });
    if (bat && batQty > 0) out.push({ sku: bat.sku, label: `${bat.product_name} ${bat.wattage_or_capacity}`, qty: batQty, unit: bat.unit_wholesale_price, total: batQty * bat.unit_wholesale_price, avail: bat.stock_units - bat.reserved_units });
    if (withRacking && racking) { const q = Math.ceil(kw); out.push({ sku: racking.sku, label: racking.product_name, qty: q, unit: racking.unit_wholesale_price, total: q * racking.unit_wholesale_price, avail: racking.stock_units - racking.reserved_units }); }
    return out;
  })();

  const equipment = lines.reduce((s, l) => s + l.total, 0);
  const discount = equipment * tier.discount;
  const freight = pallets * FREIGHT_PER_PALLET;
  const total = equipment - discount + freight;
  const ppw = kw > 0 ? total / (kw * 1000) : 0;
  const acct = deal.account;
  const available = acct ? acct.credit_limit - acct.credit_used : 0;
  const invoiceAmount = (total * pct) / 100;
  const creditOk = !!acct && invoiceAmount <= available;
  const short = lines.filter((l) => l.qty > l.avail);

  const save = () => run(() => saveQuote(deal.id, { systemKw: Number(kw.toFixed(2)), pricePerWatt: Number(ppw.toFixed(3)), amount: total }), { key: "save" });
  const reserveAll = async () => {
    for (const l of lines) {
      const res = await run(() => reserveStock(l.sku, l.qty, deal.account?.account_name), { key: "reserve", quiet: true });
      if (!res.ok) return;
    }
    const { toast } = await import("sonner");
    toast.success(`Reserved ${lines.length} line items for ${deal.account?.account_name ?? deal.title}.`);
  };
  const invoice = async () => {
    const saved = await run(() => saveQuote(deal.id, { systemKw: Number(kw.toFixed(2)), pricePerWatt: Number(ppw.toFixed(3)), amount: total }), { key: "invoice", quiet: true });
    if (!saved.ok) return;
    const res = await run(() => generateMilestoneInvoice(deal.id, milestone, pct), { key: "invoice" });
    if (res.ok) onDone();
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="grid content-start gap-4">
        <div>
          <label className="label" htmlFor="cpq-deal">Deal</label>
          <select id="cpq-deal" className="field" value={dealId} onChange={(e) => setDealId(e.target.value)}>
            {deals.map((d) => <option key={d.id} value={d.id}>{d.title} · {d.account?.account_name ?? "No account"}</option>)}
          </select>
        </div>
        <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
          <div>
            <label className="label" htmlFor="cpq-panel">Module SKU</label>
            <select id="cpq-panel" className="field" value={panelSku} onChange={(e) => setPanelSku(e.target.value)}>
              {panels.map((p) => <option key={p.sku} value={p.sku}>{p.sku} · {p.wattage_or_capacity} · {p.units_per_pallet}/pallet</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="cpq-pallets">Pallets</label>
            <input id="cpq-pallets" type="number" min={1} max={500} className="field kpi" value={pallets} onChange={(e) => setPallets(Math.max(1, Math.min(500, Number(e.target.value) || 1)))} />
          </div>
        </div>
        <p className="-mt-2 text-xs text-muted">
          Pallet rounding: <span className="kpi text-ink">{pallets} × {panel?.units_per_pallet ?? 0} = {num(modules)}</span> modules · <span className="kpi text-ink">{power(kw)}</span> DC
        </p>
        <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
          <div>
            <label className="label" htmlFor="cpq-inv">Inverter</label>
            <select id="cpq-inv" className="field" value={invSku} onChange={(e) => setInvSku(e.target.value)}>
              {inverters.map((i) => <option key={i.sku} value={i.sku}>{i.sku} · {i.wattage_or_capacity}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="cpq-invq">Qty</label>
            <input id="cpq-invq" type="number" min={0} className="field kpi" value={invQty} onChange={(e) => setInvQty(Math.max(0, Number(e.target.value) || 0))} />
          </div>
        </div>
        <p className="-mt-2 text-xs text-muted">DC/AC ratio <span className="kpi text-ink">{invKw && invQty ? (kw / (invKw * invQty)).toFixed(2) : "—"}</span> (target 1.15 to 1.35)</p>
        <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
          <div>
            <label className="label" htmlFor="cpq-bat">LFP storage</label>
            <select id="cpq-bat" className="field" value={batSku} onChange={(e) => setBatSku(e.target.value)}>
              {batteries.map((b) => <option key={b.sku} value={b.sku}>{b.sku} · {b.wattage_or_capacity}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="cpq-batq">Qty</label>
            <input id="cpq-batq" type="number" min={0} className="field kpi" value={batQty} onChange={(e) => setBatQty(Math.max(0, Number(e.target.value) || 0))} />
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={withRacking} onChange={(e) => setWithRacking(e.target.checked)} className="size-4 accent-terracotta" />Include racking &amp; BOS ({racking?.product_name})</label>

        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="bg-alabaster text-left text-xs text-muted"><tr><th className="px-3 py-2 font-semibold">Line</th><th className="px-3 text-right font-semibold">Qty</th><th className="px-3 text-right font-semibold">Unit</th><th className="px-3 text-right font-semibold">Total</th><th className="px-3 font-semibold">Stock</th></tr></thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.sku} className="border-t border-line">
                  <td className="px-3 py-2"><span className="kpi block text-xs text-muted">{l.sku}</span>{l.label}</td>
                  <td className="kpi px-3 text-right">{num(l.qty)}</td>
                  <td className="kpi px-3 text-right">{usd(l.unit, 2)}</td>
                  <td className="kpi px-3 text-right font-semibold">{usd(l.total)}</td>
                  <td className="px-3">{l.qty <= l.avail ? <span className="chip bg-gridgreen/12 text-[#047857]">{num(l.avail)} avail.</span> : <span className="chip bg-alert/12 text-alert">Short {num(l.qty - l.avail)}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <aside className="grid content-start gap-4">
        <div className="rounded-lg bg-pine p-5 text-white">
          <p className="text-xs text-white/65">Quote total</p>
          <p className="kpi mt-1 text-3xl font-semibold">{usd(total)}</p>
          <p className="kpi mt-1 text-sm text-harvest">{usd(ppw, 3)} / W</p>
          <dl className="mt-4 grid gap-1.5 border-t border-white/15 pt-3 text-xs">
            <div className="flex justify-between"><dt className="text-white/65">Equipment</dt><dd className="kpi">{usd(equipment)}</dd></div>
            <div className="flex justify-between"><dt className="text-white/65">{tier.label} discount</dt><dd className="kpi">−{usd(discount)}</dd></div>
            <div className="flex justify-between"><dt className="text-white/65">Freight ({pallets} pallets × {usd(FREIGHT_PER_PALLET)})</dt><dd className="kpi">{usd(freight)}</dd></div>
          </dl>
        </div>

        <div className={cx("rounded-lg border p-4", creditOk ? "border-gridgreen/40 bg-gridgreen/[0.06]" : "border-alert/40 bg-alert/[0.05]")}>
          <p className={cx("flex items-center gap-1.5 text-sm font-semibold", creditOk ? "text-[#047857]" : "text-alert")}>
            {creditOk ? <ShieldCheck className="size-4" /> : <ShieldAlert className="size-4" />}
            {acct ? (creditOk ? "Credit check passed" : "Exceeds available credit") : "No account on deal"}
          </p>
          {acct && (
            <>
              <p className="mt-1 text-xs text-muted">{acct.account_name}: <span className="kpi text-ink">{usd(available)}</span> available of <span className="kpi">{usd(acct.credit_limit)}</span></p>
              <Bar value={acct.credit_used + invoiceAmount} max={acct.credit_limit} tone={creditOk ? "bg-harvest" : "bg-alert"} className="mt-2" />
            </>
          )}
        </div>
        {short.length > 0 && <p className="flex gap-1.5 rounded-lg bg-harvest/10 p-3 text-xs text-[#92400e]"><Warehouse className="size-3.5 shrink-0" />{short.length} line(s) exceed available stock; reduce quantities or receive stock before reserving.</p>}

        <div className="grid gap-2">
          <button type="button" className="btn btn-outline" onClick={save} disabled={busy("save") || total <= 0}>{busy("save") ? <Loader2 className="size-4 animate-spin" /> : <FileText className="size-4" />}Save quote to deal</button>
          <button type="button" className="btn btn-outline" onClick={reserveAll} disabled={busy("reserve") || short.length > 0 || !lines.length}>{busy("reserve") ? <Loader2 className="size-4 animate-spin" /> : <Warehouse className="size-4" />}Reserve all stock</button>
        </div>

        <div className="rounded-lg border border-line p-4">
          <p className="text-sm font-semibold">Milestone invoice</p>
          <div className="mt-3 grid grid-cols-[1fr_80px] gap-2">
            <label className="sr-only" htmlFor="cpq-ms">Milestone</label>
            <select id="cpq-ms" className="field h-9 py-0 text-sm" value={milestone} onChange={(e) => setMilestone(e.target.value as Milestone)}>
              {MILESTONES.map((m) => <option key={m}>{m}</option>)}
            </select>
            <label className="sr-only" htmlFor="cpq-pct">Percent</label>
            <div className="relative"><input id="cpq-pct" type="number" min={1} max={100} className="field kpi h-9 pr-6" value={pct} onChange={(e) => setPct(Math.max(1, Math.min(100, Number(e.target.value) || 1)))} /><span className="absolute top-2 right-2.5 text-xs text-muted">%</span></div>
          </div>
          <p className="mt-2 text-xs text-muted">Invoice <span className="kpi text-ink">{usd(invoiceAmount)}</span> · Net-30</p>
          <button type="button" className="btn btn-primary mt-3 w-full" onClick={invoice} disabled={busy("invoice") || !creditOk || total <= 0}>
            {busy("invoice") ? <Loader2 className="size-4 animate-spin" /> : <Receipt className="size-4" />}Generate Milestone Invoice →
          </button>
        </div>
        {acct && <CallButton target={{ accountName: acct.account_name, contactName: acct.contact_name, phone: acct.contact_phone, purpose: `the quote for ${deal.title}` }} label={`Call ${acct.contact_name ?? acct.account_name}`} className="w-full justify-center py-2" />}
        <p className="flex items-center gap-1.5 text-[11px] text-muted"><CheckCircle2 className="size-3.5 text-gridgreen" />Current deal value <span className="kpi">{usd(deal.amount)}</span> · <StatusChip value={deal.stage} /></p>
      </aside>
    </div>
  );
}

function NewDealForm({ accounts, onDone }: { accounts: SolarAccount[]; onDone: () => void }) {
  const { run, pending } = useAction();
  return (
    <form
      className="grid gap-4"
      action={async (fd) => { const res = await run(() => createDeal(fd)); if (res.ok) onDone(); }}
    >
      <div><label className="label" htmlFor="nd-title">Title</label><input id="nd-title" name="title" required className="field" placeholder="e.g. 2 MW rooftop + storage" /></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="nd-acct">Account</label>
          <select id="nd-acct" name="account_id" className="field" defaultValue={accounts[0]?.id}>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.account_name}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="nd-type">Project type</label>
          <select id="nd-type" name="project_type" className="field">{PROJECT_TYPES.map((p) => <option key={p}>{p}</option>)}</select>
        </div>
        <div><label className="label" htmlFor="nd-kw">System size (kW DC)</label><input id="nd-kw" name="system_size_kw" type="number" min={0} step="any" className="field kpi" defaultValue={250} /></div>
        <div><label className="label" htmlFor="nd-amt">Estimated amount (USD)</label><input id="nd-amt" name="amount" type="number" min={0} step="any" className="field kpi" defaultValue={75000} /></div>
      </div>
      <button type="submit" className="btn btn-primary" disabled={pending}>{pending && <Loader2 className="size-4 animate-spin" />}Create deal</button>
    </form>
  );
}
