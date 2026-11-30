"use client";
import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, PackagePlus, Search, ShieldAlert, ShieldCheck, TriangleAlert } from "lucide-react";
import { checkSerial, processWarrantyRma, receiveStock, reserveStock } from "@/app/actions/solisgrid";
import { INVENTORY_CATEGORIES, type InventoryItem, type Ticket } from "@/lib/types";
import { cx, num, relTime, usd } from "@/lib/format";
import { Bar, Empty, Kpi, Modal, PageHeader, StatusChip, useAction } from "./ui";

export function InventoryAndRmaView({ items, rmas, accounts }: { items: InventoryItem[]; rmas: Ticket[]; accounts: string[] }) {
  const [cat, setCat] = useState<string>("All");
  const [q, setQ] = useState("");
  const [alloc, setAlloc] = useState<{ item: InventoryItem; mode: "reserve" | "release" | "receive" } | null>(null);
  const [rmaOpen, setRmaOpen] = useState(false);

  const shown = items.filter((i) => (cat === "All" || i.category === cat) && (!q || `${i.sku} ${i.product_name}`.toLowerCase().includes(q.toLowerCase())));
  const value = items.reduce((s, i) => s + i.stock_units * i.unit_wholesale_price, 0);
  const reservedValue = items.reduce((s, i) => s + i.reserved_units * i.unit_wholesale_price, 0);
  const low = items.filter((i) => i.stock_units - i.reserved_units < i.reorder_point);

  return (
    <div className="grid gap-6">
      <PageHeader eyebrow="Module 2 · Solar warehouse ERP" title="Inventory & Warranty RMA" description="Available vs. reserved units by SKU and bay, with stock allocation and one-click warranty swaps.">
        <button type="button" className="btn btn-primary" onClick={() => setRmaOpen(true)}><ShieldCheck className="size-4" />Process Warranty RMA</button>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Inventory value" value={usd(value)} sub={`${items.length} SKUs across 2 warehouses`} tone="pine" />
        <Kpi label="Reserved for orders" value={usd(reservedValue)} sub={`${Math.round((reservedValue / Math.max(1, value)) * 100)}% of stock value`} tone="harvest" />
        <Kpi label="Below reorder point" value={low.length} sub={low.map((l) => l.sku).slice(0, 3).join(", ") || "All SKUs healthy"} tone={low.length ? "alert" : "gridgreen"} />
        <Kpi label="Open RMAs" value={rmas.filter((r) => r.status !== "Resolved").length} sub="Replacement units reserved" tone="terracotta" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Category" className="flex flex-wrap gap-1 rounded-lg border border-line bg-white p-1">
          {["All", ...INVENTORY_CATEGORIES].map((c) => (
            <button key={c} type="button" role="tab" aria-selected={cat === c} onClick={() => setCat(c)} className={cx("rounded-md px-3 py-1.5 text-sm font-semibold", cat === c ? "bg-pine text-white" : "text-ink/70 hover:text-pine")}>{c}</button>
          ))}
        </div>
        <div className="flex h-10 w-full max-w-xs items-center gap-2 rounded-lg border border-line bg-white px-3">
          <Search className="size-4 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search SKU or product" aria-label="Search inventory" className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[1080px] text-sm">
          <thead className="bg-alabaster text-left text-xs text-muted">
            <tr>
              <th className="px-4 py-2.5 font-semibold">SKU</th><th className="px-4 font-semibold">Product</th><th className="px-4 font-semibold">Bay</th>
              <th className="px-4 text-right font-semibold">Stock</th><th className="px-4 text-right font-semibold">Reserved</th><th className="w-48 px-4 font-semibold">Available</th>
              <th className="px-4 text-right font-semibold">Pallets</th><th className="px-4 text-right font-semibold">Wholesale</th><th className="px-4" />
            </tr>
          </thead>
          <tbody>
            {shown.map((i) => {
              const avail = i.stock_units - i.reserved_units;
              const isLow = avail < i.reorder_point;
              return (
                <tr key={i.id} className="border-t border-line hover:bg-alabaster/60">
                  <td className="kpi px-4 py-3 text-[13px] font-semibold text-pine">{i.sku}</td>
                  <td className="px-4"><span className="font-medium">{i.product_name}</span><span className="block text-xs text-muted">{i.category} · {i.wattage_or_capacity}</span></td>
                  <td className="kpi px-4 text-xs text-muted">{i.warehouse_location}</td>
                  <td className="kpi px-4 text-right">{num(i.stock_units)}</td>
                  <td className="kpi px-4 text-right text-harvest">{num(i.reserved_units)}</td>
                  <td className="px-4">
                    <div className="flex items-center gap-2">
                      <Bar value={avail} max={i.stock_units} tone={isLow ? "bg-alert" : "bg-gridgreen"} className="flex-1" />
                      <span className={cx("kpi w-14 text-right text-xs font-semibold", isLow && "text-alert")}>{num(avail)}</span>
                    </div>
                    {isLow && <span className="mt-1 flex items-center gap-1 text-[11px] text-alert"><TriangleAlert className="size-3" />Below reorder point ({num(i.reorder_point)})</span>}
                  </td>
                  <td className="kpi px-4 text-right text-xs">{i.units_per_pallet > 1 ? `${num(Math.floor(avail / i.units_per_pallet))} × ${i.units_per_pallet}` : "—"}</td>
                  <td className="kpi px-4 text-right">{usd(i.unit_wholesale_price, 2)}</td>
                  <td className="px-4">
                    <div className="flex justify-end gap-1.5">
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => setAlloc({ item: i, mode: "reserve" })} disabled={avail <= 0}>Reserve</button>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => setAlloc({ item: i, mode: "release" })} disabled={i.reserved_units <= 0}>Release</button>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => setAlloc({ item: i, mode: "receive" })} aria-label={`Receive stock for ${i.sku}`}><PackagePlus className="size-3.5" /></button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!shown.length && <div className="p-6"><Empty>No SKUs match.</Empty></div>}
      </div>

      <section className="card p-5">
        <h2 className="text-lg font-bold text-pine">Recent warranty RMAs</h2>
        <ul className="mt-4 grid gap-2">
          {rmas.length === 0 && <Empty>No RMAs yet.</Empty>}
          {rmas.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold"><span className="kpi text-muted">{r.ticket_number}</span> · {r.subject}</p>
                <p className="text-xs text-muted">{r.account_name} · <span className="font-mono">{r.equipment_sku}</span> · {relTime(r.created_at)}</p>
              </div>
              <StatusChip value={r.status} />
            </li>
          ))}
        </ul>
      </section>

      <Modal open={!!alloc} onClose={() => setAlloc(null)} title={alloc ? `${alloc.mode === "reserve" ? "Reserve" : alloc.mode === "release" ? "Release" : "Receive"} ${alloc.item.sku}` : ""} subtitle={alloc?.item.product_name}>
        {alloc && <AllocForm key={`${alloc.item.id}-${alloc.mode}`} item={alloc.item} mode={alloc.mode} accounts={accounts} onDone={() => setAlloc(null)} />}
      </Modal>
      <Modal open={rmaOpen} onClose={() => setRmaOpen(false)} title="Process Warranty RMA" subtitle="Validate the serial, approve the RMA and reserve a replacement in one step.">
        <RmaForm items={items} accounts={accounts} onDone={() => setRmaOpen(false)} />
      </Modal>
    </div>
  );
}

function AllocForm({ item, mode, accounts, onDone }: { item: InventoryItem; mode: "reserve" | "release" | "receive"; accounts: string[]; onDone: () => void }) {
  const { run, pending } = useAction();
  const avail = item.stock_units - item.reserved_units;
  const max = mode === "reserve" ? avail : mode === "release" ? item.reserved_units : 100000;
  const [qty, setQty] = useState(Math.min(max, mode === "receive" ? item.units_per_pallet * 10 : item.units_per_pallet));
  const [account, setAccount] = useState(accounts[0] ?? "");
  const submit = async () => {
    const res = mode === "receive"
      ? await run(() => receiveStock(item.sku, qty))
      : await run(() => reserveStock(item.sku, mode === "reserve" ? qty : -qty, mode === "reserve" ? account : undefined));
    if (res.ok) onDone();
  };
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-3 gap-3 rounded-lg bg-alabaster p-3 text-center text-xs">
        <div><p className="text-muted">Stock</p><p className="kpi mt-0.5 text-base font-semibold">{num(item.stock_units)}</p></div>
        <div><p className="text-muted">Reserved</p><p className="kpi mt-0.5 text-base font-semibold text-harvest">{num(item.reserved_units)}</p></div>
        <div><p className="text-muted">Available</p><p className="kpi mt-0.5 text-base font-semibold text-[#047857]">{num(avail)}</p></div>
      </div>
      <div>
        <label className="label" htmlFor="alloc-qty">Units</label>
        <input id="alloc-qty" type="number" min={1} max={max} className="field kpi" value={qty} onChange={(e) => setQty(Math.max(1, Math.min(max, Number(e.target.value) || 1)))} />
        {item.units_per_pallet > 1 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {[1, 2, 5, 10].map((p) => p * item.units_per_pallet <= max && (
              <button key={p} type="button" onClick={() => setQty(p * item.units_per_pallet)} className="chip border border-line bg-white text-ink hover:border-pine">{p} pallet{p > 1 ? "s" : ""} ({p * item.units_per_pallet})</button>
            ))}
          </div>
        )}
      </div>
      {mode === "reserve" && (
        <div>
          <label className="label" htmlFor="alloc-acct">For account</label>
          <select id="alloc-acct" className="field" value={account} onChange={(e) => setAccount(e.target.value)}>{accounts.map((a) => <option key={a}>{a}</option>)}</select>
        </div>
      )}
      <button type="button" className="btn btn-primary" onClick={submit} disabled={pending || qty < 1 || qty > max}>
        {pending && <Loader2 className="size-4 animate-spin" />}{mode === "reserve" ? `Reserve ${num(qty)} units` : mode === "release" ? `Release ${num(qty)} units` : `Receive ${num(qty)} units`}
      </button>
    </div>
  );
}

function RmaForm({ items, accounts, onDone }: { items: InventoryItem[]; accounts: string[]; onDone: () => void }) {
  const { run, pending } = useAction();
  const [sku, setSku] = useState(items.find((i) => i.sku === "SG-INV-11.4H")?.sku ?? items[0]?.sku ?? "");
  const [serial, setSerial] = useState("");
  const [check, setCheck] = useState<{ state: "idle" | "checking" | "ok" | "bad"; text?: string }>({ state: "idle" });

  // Instant serial validation as the agent types (debounced).
  useEffect(() => {
    if (serial.trim().length < 10) return;
    const id = setTimeout(async () => {
      setCheck({ state: "checking" });
      const res = await checkSerial(sku, serial);
      setCheck(res.ok ? { state: "ok", text: `Built ${res.data!.built} · warranty until ${res.data!.expires}` } : { state: "bad", text: res.error });
    }, 350);
    return () => clearTimeout(id);
  }, [serial, sku]);

  const status = serial.trim().length < 10 ? { state: "idle" as const } : check;
  const item = items.find((i) => i.sku === sku);

  return (
    <form className="grid gap-4" action={async (fd) => { const res = await run(() => processWarrantyRma(fd)); if (res.ok) onDone(); }}>
      <div>
        <label className="label" htmlFor="rma-sku">Product SKU</label>
        <select id="rma-sku" name="sku" className="field" value={sku} onChange={(e) => setSku(e.target.value)}>
          {items.map((i) => <option key={i.sku} value={i.sku}>{i.sku} · {i.product_name}</option>)}
        </select>
        {item && <p className="mt-1 text-xs text-muted">{num(item.stock_units - item.reserved_units)} replacements available at <span className="font-mono">{item.warehouse_location}</span></p>}
      </div>
      <div>
        <label className="label" htmlFor="rma-serial">Serial number</label>
        <input id="rma-serial" name="serial" required className="field font-mono uppercase" placeholder="SGI-2023-04-118742" value={serial} onChange={(e) => setSerial(e.target.value)} autoComplete="off" />
        <p className={cx("mt-1.5 flex items-center gap-1.5 text-xs", status.state === "ok" ? "text-[#047857]" : status.state === "bad" ? "text-alert" : "text-muted")} aria-live="polite">
          {status.state === "checking" && <Loader2 className="size-3.5 animate-spin" />}
          {status.state === "ok" && <ShieldCheck className="size-3.5" />}
          {status.state === "bad" && <ShieldAlert className="size-3.5" />}
          {status.state === "idle" ? "Format SG{P|I|B|R}-YYYY-MM-NNNNNN. Panels 25 y, inverters & batteries 10 y, BOS 5 y." : status.text ?? "Checking…"}
        </p>
      </div>
      <div>
        <label className="label" htmlFor="rma-acct">Account</label>
        <select id="rma-acct" name="account_name" className="field">{accounts.map((a) => <option key={a}>{a}</option>)}</select>
      </div>
      <div>
        <label className="label" htmlFor="rma-reason">Failure reason</label>
        <input id="rma-reason" name="reason" required className="field" placeholder="e.g. F-260 relay self-test failure" />
      </div>
      <button type="submit" className="btn btn-primary" disabled={pending || status.state !== "ok"}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}Approve RMA &amp; reserve replacement
      </button>
    </form>
  );
}
