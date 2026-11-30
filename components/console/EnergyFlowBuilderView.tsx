"use client";
import { useState } from "react";
import { ArrowDown, FlaskConical, Loader2, Plus, Power, Trash2, Workflow, X, Zap } from "lucide-react";
import { createAutomation, deleteAutomation, testAutomation, toggleAutomation } from "@/app/actions/solisgrid";
import { ACTIONS, TRIGGERS, type ActionKey, type Automation, type TriggerEvent } from "@/lib/types";
import { cx, relTime } from "@/lib/format";
import { Empty, PageHeader, useAction } from "./ui";

const APP_TONE: Record<string, string> = {
  "Omnichannel Desk": "bg-pine", "Warehouse ERP": "bg-harvest", "Customer 360": "bg-gridgreen", "AI Contact Center": "bg-terracotta", "Milestone Books": "bg-obsidian",
};

export function EnergyFlowBuilderView({ flows }: { flows: Automation[] }) {
  return (
    <div className="grid gap-6">
      <PageHeader eyebrow="Module 5 · No-code automation" title="Cross-App Energy Flow Builder" description="Link grid alerts, the contact center, the warehouse and the books with trigger → action flows. Active flows run automatically when their trigger fires." />
      <div className="grid gap-6 2xl:grid-cols-[1fr_420px]">
        <section className="grid content-start gap-4" aria-label="Published flows">
          {flows.length === 0 && <Empty>No flows yet. Build one on the right.</Empty>}
          {flows.map((f) => <FlowCard key={f.id} f={f} />)}
        </section>
        <Builder />
      </div>
    </div>
  );
}

function Node({ kind, title, app }: { kind: "trigger" | "action"; title: string; app: string }) {
  return (
    <div className={cx("flex items-center gap-3 rounded-lg border px-3 py-2.5", kind === "trigger" ? "border-terracotta/40 bg-terracotta/[0.06]" : "border-line bg-white")}>
      <span className={cx("flex size-8 shrink-0 items-center justify-center rounded-lg text-white", kind === "trigger" ? "bg-terracotta" : APP_TONE[app] ?? "bg-pine")}>
        {kind === "trigger" ? <Zap className="size-4" /> : <Workflow className="size-4" />}
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold tracking-wide text-muted uppercase">{kind === "trigger" ? "Trigger" : app}</p>
        <p className="text-sm font-semibold">{title}</p>
      </div>
    </div>
  );
}

const Connector = () => <div className="flex justify-center py-1 text-line" aria-hidden><ArrowDown className="size-4 text-muted" /></div>;

function FlowCard({ f }: { f: Automation }) {
  const { run, busy } = useAction();
  const [ran, setRan] = useState<string[] | null>(null);
  return (
    <article className={cx("card p-5", !f.is_active && "opacity-75")}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-bold">{f.name}</h2>
          <p className="kpi mt-0.5 text-xs text-muted">{f.run_count} runs · last {f.last_run_at ? relTime(f.last_run_at) : "never"}</p>
        </div>
        <div className="flex gap-1.5">
          <button type="button" aria-pressed={f.is_active} className={cx("btn btn-sm", f.is_active ? "bg-gridgreen/12 text-[#047857]" : "btn-outline")} disabled={busy("t")}
            onClick={() => run(() => toggleAutomation(f.id, !f.is_active), { key: "t", success: f.is_active ? "Flow paused." : "Flow activated." })}>
            <Power className="size-3.5" />{f.is_active ? "Active" : "Paused"}
          </button>
          <button type="button" className="btn btn-outline btn-sm" disabled={busy("test")} onClick={() => run(() => testAutomation(f.id), { key: "test", onOk: (d) => d && setRan(d.ran) })}>
            {busy("test") ? <Loader2 className="size-3.5 animate-spin" /> : <FlaskConical className="size-3.5" />}Test run
          </button>
          <button type="button" className="btn btn-ghost btn-sm text-alert" aria-label={`Delete ${f.name}`} disabled={busy("d")} onClick={() => { if (confirm(`Delete the flow "${f.name}"?`)) run(() => deleteAutomation(f.id), { key: "d" }); }}>
            <Trash2 className="size-3.5" />
          </button>
        </div>
      </header>
      <div className="mt-4 max-w-md">
        <Node kind="trigger" title={TRIGGERS[f.trigger_event]} app="" />
        {f.actions.map((a) => (
          <div key={a}><Connector /><Node kind="action" title={ACTIONS[a].label} app={ACTIONS[a].app} /></div>
        ))}
      </div>
      {ran && (
        <ul className="mt-4 grid gap-1 rounded-lg bg-alabaster p-3 text-xs" aria-live="polite">
          {ran.map((r, i) => <li key={i} className="text-[#047857]">✓ {r}</li>)}
        </ul>
      )}
    </article>
  );
}

function Builder() {
  const { run, pending } = useAction();
  const [name, setName] = useState("When a site faults: ticket, stock and site alert");
  const [trigger, setTrigger] = useState<TriggerEvent>("energy_site.inverter_fault");
  const [actions, setActions] = useState<ActionKey[]>(["create_critical_ticket", "reserve_replacement_sku", "notify_site_manager"]);
  const add = (a: ActionKey) => setActions((xs) => (xs.includes(a) || xs.length >= 6 ? xs : [...xs, a]));

  const publish = async () => {
    const res = await run(() => createAutomation({ name, trigger, actions }));
    if (res.ok) { setName(""); setActions([]); }
  };

  return (
    <section className="card sticky top-20 h-fit p-5" aria-label="Flow builder">
      <h2 className="font-bold text-pine">Build a flow</h2>
      <div className="mt-4 grid gap-4">
        <div><label className="label" htmlFor="fb-name">Name</label><input id="fb-name" className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Describe what this flow does" /></div>
        <div>
          <label className="label" htmlFor="fb-trigger">Trigger</label>
          <select id="fb-trigger" className="field" value={trigger} onChange={(e) => setTrigger(e.target.value as TriggerEvent)}>
            {Object.entries(TRIGGERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div className="rounded-lg bg-alabaster p-3">
          <Node kind="trigger" title={TRIGGERS[trigger]} app="" />
          {actions.map((a) => (
            <div key={a}>
              <Connector />
              <div className="relative">
                <Node kind="action" title={ACTIONS[a].label} app={ACTIONS[a].app} />
                <button type="button" onClick={() => setActions((xs) => xs.filter((x) => x !== a))} aria-label={`Remove ${ACTIONS[a].label}`} className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted hover:bg-alabaster hover:text-alert"><X className="size-3.5" /></button>
              </div>
            </div>
          ))}
          {!actions.length && <p className="mt-3 text-center text-xs text-muted">Add actions from the palette below.</p>}
        </div>
        <div>
          <p className="label">Action palette</p>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(ACTIONS) as ActionKey[]).map((a) => (
              <button key={a} type="button" disabled={actions.includes(a)} onClick={() => add(a)} className="chip border border-line bg-white py-1 text-ink hover:border-pine disabled:opacity-40">
                <Plus className="size-3" />{ACTIONS[a].label}
              </button>
            ))}
          </div>
        </div>
        <button type="button" className="btn btn-primary" disabled={pending || !name.trim() || !actions.length} onClick={publish}>
          {pending && <Loader2 className="size-4 animate-spin" />}Publish flow
        </button>
      </div>
    </section>
  );
}
