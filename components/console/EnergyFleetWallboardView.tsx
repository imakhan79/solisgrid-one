"use client";
import { useEffect, useRef, useState } from "react";
import { BatteryCharging, Bot, Loader2, Radio, Sun, Ticket as TicketIcon, TriangleAlert, Zap } from "lucide-react";
import { createDispatchTicket, pulseTelemetry, simulateSiteFault, triggerAiSiteCheck } from "@/app/actions/solisgrid";
import type { EnergySite, KbArticle } from "@/lib/types";
import { cx, num, power, relTime } from "@/lib/format";
import { CallButton } from "./CallButton";
import { useAction, useNow } from "./ui";

const PULSE_MS = 5000;

export function EnergyFleetWallboardView({ initial, kb }: { initial: EnergySite[]; kb: KbArticle[] }) {
  const [sites, setSites] = useState(initial);
  const [history, setHistory] = useState<number[]>(() => [initial.reduce((s, x) => s + Number(x.live_output_kw), 0)]);
  const [live, setLive] = useState(true);
  const [lastInitial, setLastInitial] = useState(initial);
  const now = useNow(1000);
  const { run, busy } = useAction();
  const inflight = useRef(false);

  // A server refresh (after an action) replaces local telemetry with the database state.
  if (initial !== lastInitial) { setLastInitial(initial); setSites(initial); }

  // Simulated IoT ingestion: the server moves output/SoC and bumps last_ping every few seconds.
  useEffect(() => {
    if (!live) return;
    const id = setInterval(async () => {
      if (inflight.current || document.visibilityState !== "visible") return;
      inflight.current = true;
      const res = await pulseTelemetry();
      inflight.current = false;
      if (res.ok && res.data) {
        setSites(res.data);
        setHistory((h) => [...h.slice(-59), res.data!.reduce((s, x) => s + Number(x.live_output_kw), 0)]);
      }
    }, PULSE_MS);
    return () => clearInterval(id);
  }, [live]);

  const capacity = sites.reduce((s, x) => s + Number(x.capacity_kw), 0);
  const output = sites.reduce((s, x) => s + Number(x.live_output_kw), 0);
  const avgSoc = sites.length ? Math.round(sites.reduce((s, x) => s + x.battery_soc_percent, 0) / sites.length) : 0;
  const faults = sites.filter((s) => s.grid_status === "Inverter Fault");
  const ordered = [...faults, ...sites.filter((s) => s.grid_status !== "Inverter Fault")];

  const simulate = () => run(() => simulateSiteFault(), {
    key: "sim",
    success: (d) => (d ? `${d.site} faulted. Automations: ${d.ran.join(" · ") || "none active"}` : "Fault simulated"),
  });

  return (
    <div className="sun-grid-bg -mx-4 -my-6 min-h-[calc(100vh-3.5rem)] bg-obsidian px-4 py-6 text-white sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-harvest">Module 3 · C&amp;I energy management</p>
          <h1 className="mt-1 text-[28px] font-extrabold">Energy Fleet Wallboard</h1>
          <p className="mt-1 text-sm text-white/60">Live generation, battery state of charge and inverter faults across every managed site.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setLive((l) => !l)} aria-pressed={live} className={cx("btn btn-sm h-9", live ? "bg-gridgreen/15 text-gridgreen" : "bg-white/10 text-white/70")}>
            <Radio className={cx("size-4", live && "animate-pulse-dot")} />{live ? "Live telemetry" : "Paused"}
          </button>
          <button type="button" onClick={simulate} disabled={busy("sim")} className="btn btn-sm h-9 bg-white/10 text-white hover:bg-white/15">
            {busy("sim") ? <Loader2 className="size-4 animate-spin" /> : <Zap className="size-4 text-harvest" />}Simulate inverter fault
          </button>
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Total managed capacity" value={power(capacity)} sub={`${sites.length} C&I sites`} icon={<Sun className="size-4 text-harvest" />} />
        <Tile label="Real-time solar generation" value={power(output)} sub={`${Math.round((output / Math.max(1, capacity)) * 100)}% of capacity`} tone="text-harvest" icon={<Zap className="size-4 text-harvest" />}>
          <Spark values={history} />
        </Tile>
        <Tile label="Average battery SoC" value={`${avgSoc}%`} sub="Across site storage" tone="text-gridgreen" icon={<BatteryCharging className="size-4 text-gridgreen" />}>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gridgreen transition-[width] duration-700" style={{ width: `${avgSoc}%` }} /></div>
        </Tile>
        <Tile label="Active inverter faults" value={String(faults.length)} sub={faults.length ? faults.map((f) => f.fault_code).join(" · ") : "All inverters reporting"} tone={faults.length ? "text-alert" : "text-gridgreen"} icon={<TriangleAlert className={cx("size-4", faults.length ? "text-alert" : "text-white/40")} />} alert={faults.length > 0} />
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {ordered.map((s) => <SiteCard key={s.id} site={s} kb={kb.find((k) => k.error_code === s.fault_code)} now={now} />)}
      </div>
    </div>
  );
}

function Tile({ label, value, sub, icon, tone = "text-white", alert, children }: { label: string; value: string; sub: string; icon: React.ReactNode; tone?: string; alert?: boolean; children?: React.ReactNode }) {
  return (
    <div className={cx("glass rounded-lg p-4", alert && "border-alert/60 bg-alert/10")}>
      <div className="flex items-center justify-between text-[13px] text-white/60">{label}{icon}</div>
      <p className={cx("kpi mt-2 text-3xl leading-none font-semibold", tone)} aria-live="polite">{value}</p>
      <p className="mt-2 truncate text-xs text-white/50">{sub}</p>
      {children}
    </div>
  );
}

function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return <div className="mt-2 h-8 text-[11px] text-white/35">Collecting samples…</div>;
  const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${30 - ((v - min) / span) * 26 - 2}`).join(" ");
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="mt-2 h-8 w-full" role="img" aria-label="Generation trend">
      <polyline points={`0,30 ${pts} 100,30`} fill="rgb(217 119 6 / 0.18)" />
      <polyline points={pts} fill="none" stroke="#D97706" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

const STATUS_STYLE: Record<string, string> = {
  Exporting: "bg-gridgreen/15 text-gridgreen", "Self-Consumption": "bg-white/10 text-white/80", "Peak Shaving": "bg-harvest/15 text-harvest", "Inverter Fault": "bg-alert text-white",
};

function SiteCard({ site, kb, now }: { site: EnergySite; kb?: KbArticle; now: number }) {
  const { run, busy } = useAction();
  const fault = site.grid_status === "Inverter Fault";
  const pct = Math.min(100, (Number(site.live_output_kw) / Number(site.capacity_kw)) * 100);
  const stale = (now - new Date(site.last_ping).getTime()) / 1000 > 60;

  return (
    <article className={cx("glass rounded-lg p-4 transition-colors", fault && "border-alert/70 bg-alert/[0.12] shadow-[0_0_0_1px_rgb(220_38_38/0.5),0_20px_40px_-20px_rgb(220_38_38/0.6)]")} aria-label={site.site_name}>
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-[15px] font-bold">{site.site_name}</h2>
          <p className="truncate text-xs text-white/55">{site.account?.account_name ?? "Unassigned"} · <span className="font-mono">{site.inverter_sku}</span></p>
        </div>
        <span className={cx("chip shrink-0", STATUS_STYLE[site.grid_status])}>
          {fault ? <TriangleAlert className="size-3" /> : <span className="size-1.5 rounded-full bg-current" />}{site.grid_status}
        </span>
      </header>

      {fault ? (
        <div className="mt-4 rounded-lg border border-alert/50 bg-alert/15 p-3">
          <p className="kpi text-2xl font-semibold text-white">{site.fault_code}</p>
          <p className="text-sm text-white/85">{kb?.title ?? "Inverter fault reported"}</p>
          {kb && <p className="mt-1 text-xs text-white/55">Recommended: {kb.recommended_action}</p>}
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-4">
          <div>
            <p className="text-[11px] text-white/50">Live output</p>
            <p className="kpi text-xl font-semibold text-harvest" aria-live="polite">{power(site.live_output_kw)}</p>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-harvest transition-[width] duration-700" style={{ width: `${pct}%` }} /></div>
            <p className="kpi mt-1 text-[11px] text-white/45">of {power(site.capacity_kw)}</p>
          </div>
          <div>
            <p className="text-[11px] text-white/50">Battery SoC</p>
            <Battery soc={site.battery_soc_percent} />
          </div>
        </div>
      )}

      <p className={cx("kpi mt-3 text-[11px]", stale ? "text-alert" : "text-white/45")}>
        Last ping {relTime(site.last_ping, now)}{fault ? "" : ` · ${num(Number(site.capacity_kw) * 4.6 / 1000, 1)} MWh/day est.`}
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {fault && (
          <>
            <button type="button" className="btn btn-primary btn-sm" disabled={busy("ai")} onClick={() => run(() => triggerAiSiteCheck(site.id), { key: "ai" })}>
              {busy("ai") ? <Loader2 className="size-3.5 animate-spin" /> : <Bot className="size-3.5" />}Trigger AI Outbound Site Check
            </button>
            <button type="button" className="btn btn-sm bg-white/10 text-white hover:bg-white/15" disabled={busy("ticket")} onClick={() => run(() => createDispatchTicket(site.id), { key: "ticket" })}>
              {busy("ticket") ? <Loader2 className="size-3.5 animate-spin" /> : <TicketIcon className="size-3.5" />}Create High-Priority Dispatch Ticket
            </button>
          </>
        )}
        {site.account && (
          <CallButton tone="dark" label="Call site" target={{ accountName: site.account.account_name, contactName: site.account.contact_name, phone: site.account.contact_phone, purpose: fault ? `the ${site.fault_code} fault at ${site.site_name}` : `${site.site_name} performance` }} />
        )}
      </div>
      {fault && (
        <p className="mt-2 text-[11px] text-white/55">
          {kb?.recommended_action === "Remote Reset"
            ? "The AI site check can clear this fault remotely."
            : "The AI site check will book a technician and reserve the replacement part."}
        </p>
      )}
    </article>
  );
}

function Battery({ soc }: { soc: number }) {
  const tone = soc < 20 ? "bg-alert" : soc < 50 ? "bg-harvest" : "bg-gridgreen";
  return (
    <div className="mt-1 flex items-center gap-2">
      <div className="relative h-7 flex-1 rounded-md border border-white/25 p-0.5" role="meter" aria-valuenow={soc} aria-valuemin={0} aria-valuemax={100} aria-label="Battery state of charge">
        <div className={cx("h-full rounded-[4px] transition-[width] duration-700", tone)} style={{ width: `${soc}%` }} />
        <span className="absolute top-1.5 -right-1.5 h-3.5 w-1 rounded-r bg-white/25" />
      </div>
      <span className="kpi w-11 text-right text-lg font-semibold">{soc}%</span>
    </div>
  );
}
