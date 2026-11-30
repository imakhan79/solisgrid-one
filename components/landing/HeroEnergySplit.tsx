"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, BatteryCharging, Boxes, CheckCircle2, Headphones, Mic, PhoneCall, ShieldCheck, Sun, TriangleAlert, Truck, Wrench } from "lucide-react";
import { signInDemo } from "@/app/actions/solisgrid";
import { clock, cx } from "@/lib/format";
import { useLanding } from "./LandingProviders";

const TABS = [
  { id: "cpq", label: "Wholesale CPQ & Stock", icon: Boxes },
  { id: "fleet", label: "Live C&I Fleet Telemetry", icon: Sun },
  { id: "voice", label: "AI Voice Fault Triage", icon: Headphones },
] as const;
type Tab = (typeof TABS)[number]["id"];

export function HeroEnergySplit({ signedIn }: { signedIn: boolean }) {
  const { openDemo } = useLanding();
  const [tab, setTab] = useState<Tab>("fleet");

  return (
    <section className="relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -top-40 right-[-10%] size-[640px] rounded-full bg-harvest/15 blur-[120px]" />
      <div aria-hidden className="pointer-events-none absolute top-40 left-[-15%] size-[520px] rounded-full bg-pine/10 blur-[120px]" />
      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 pt-14 pb-20 sm:px-6 lg:grid-cols-[1.02fr_1fr] lg:pt-20 lg:pb-28">
        <div className="animate-rise">
          <p className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1 text-xs font-semibold text-pine">
            <span className="size-1.5 animate-pulse-dot rounded-full bg-gridgreen" />
            Solar ERP · Energy Telemetry · AI Contact Center
          </p>
          <h1 className="mt-6 font-display text-[2.6rem] leading-[1.05] font-extrabold text-pine sm:text-6xl">
            Every megawatt quoted. Every inverter monitored. <span className="text-terracotta">Every installer supported.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
            SolisGrid One runs wholesale CPQ and warehouse ERP, live C&amp;I fleet telemetry, and an AI-native contact center on one
            zero-copy data layer. When an inverter faults, the agent on the phone already sees the site, the stock and the credit line.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <button type="button" onClick={() => openDemo("hero")} className="btn btn-primary h-12 px-6 text-[15px]">
              Request Enterprise Demo <ArrowRight className="size-4" />
            </button>
            {signedIn ? (
              <Link href="/dashboard" className="btn btn-outline h-12 px-6 text-[15px]">Launch Interactive Console</Link>
            ) : (
              <form action={signInDemo}>
                <button type="submit" className="btn btn-outline h-12 px-6 text-[15px]">Launch Interactive Console</button>
              </form>
            )}
          </div>
          <dl className="mt-10 grid max-w-lg grid-cols-3 gap-6 border-t border-line pt-6">
            {[["64%", "tech calls resolved by Voice AI"], ["3.2x", "faster quote-to-dispatch"], ["99.2%", "fleet telemetry uptime"]].map(([v, l]) => (
              <div key={l}>
                <dt className="sr-only">{l}</dt>
                <dd className="kpi text-2xl font-semibold text-pine">{v}</dd>
                <dd className="mt-1 text-xs leading-snug text-muted">{l}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="relative animate-rise [animation-delay:120ms]">
          <div className="overflow-hidden rounded-lg bg-obsidian text-white shadow-[0_40px_80px_-30px_rgb(11_59_45/0.55)] ring-1 ring-obsidian/80">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <div className="flex items-center gap-2 text-xs text-white/60">
                <span className="size-2 animate-pulse-dot rounded-full bg-gridgreen" />Live Operations Preview
              </div>
              <span className="font-mono text-[11px] text-white/40">solisgrid.one/console</span>
            </div>
            <div role="tablist" aria-label="Preview" className="flex gap-1 border-b border-white/10 p-2">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  type="button"
                  aria-selected={tab === t.id}
                  onClick={() => setTab(t.id)}
                  className={cx("flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-2 text-[12.5px] font-semibold transition-colors", tab === t.id ? "bg-white text-obsidian" : "text-white/65 hover:bg-white/5 hover:text-white")}
                >
                  <t.icon className="size-3.5 shrink-0" /><span className="truncate">{t.label}</span>
                </button>
              ))}
            </div>
            <div role="tabpanel" className="sun-grid-bg min-h-[400px] p-4 sm:p-5">
              {tab === "cpq" && <CpqPreview />}
              {tab === "fleet" && <FleetPreview />}
              {tab === "voice" && <VoicePreview />}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function useTick(ms: number) {
  const [n, setN] = useState(0);
  useEffect(() => { const id = setInterval(() => setN((x) => x + 1), ms); return () => clearInterval(id); }, [ms]);
  return n;
}

function CpqPreview() {
  const { money, power } = useLanding();
  const pallets = 18, perPallet = 31, watts = 580, ppw = 0.29;
  const modules = pallets * perPallet, kw = (modules * watts) / 1000, total = modules * watts * ppw;
  const credit = { limit: 250000, used: 182400 };
  const stock = [
    { sku: "SG-PNL-580TB", name: "TOPCon 580 W", avail: 2046, total: 2604 },
    { sku: "SG-INV-50T3", name: "Hybrid inverter 50 kW", avail: 22, total: 36 },
    { sku: "SG-BAT-215C", name: "LFP cabinet 215 kWh", avail: 5, total: 14 },
  ];
  return (
    <div className="grid gap-3 animate-rise">
      <div className="glass rounded-lg p-4">
        <div className="flex items-center justify-between text-xs text-white/60"><span>Quote · Sunbelt Solar Installers</span><span className="font-mono">Q-2026-1184</span></div>
        <div className="mt-3 grid grid-cols-3 gap-3">
          <Metric label="Pallets × modules" value={`${pallets} × ${perPallet}`} />
          <Metric label="System size" value={power(kw * 1, 1)} />
          <Metric label="Per-watt tier" value={`${money(ppw, { digits: 2 })}/W`} />
        </div>
        <div className="mt-4 flex items-end justify-between border-t border-white/10 pt-3">
          <div><p className="text-xs text-white/55">Quote total</p><p className="kpi text-2xl font-semibold">{money(total)}</p></div>
          <span className="chip bg-gridgreen/15 text-gridgreen"><ShieldCheck className="size-3.5" />Credit check passed</span>
        </div>
        <div className="mt-3">
          <div className="flex justify-between text-[11px] text-white/55"><span>Credit used {money(credit.used, { compact: true })}</span><span>Limit {money(credit.limit, { compact: true })}</span></div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-harvest" style={{ width: `${(credit.used / credit.limit) * 100}%` }} /></div>
        </div>
      </div>
      <div className="glass rounded-lg p-4">
        <p className="mb-3 text-xs text-white/60">Phoenix warehouse · available vs. reserved</p>
        <ul className="grid gap-3">
          {stock.map((s) => (
            <li key={s.sku} className="text-xs">
              <div className="flex justify-between"><span><span className="font-mono text-white/50">{s.sku}</span> · {s.name}</span><span className="font-mono">{s.avail}/{s.total}</span></div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gridgreen" style={{ width: `${(s.avail / s.total) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex items-center gap-2 text-xs text-white/60"><Truck className="size-3.5 text-harvest" />18 pallets reserved · Warehouse Dispatch invoice queued (Net-30)</div>
    </div>
  );
}

function FleetPreview() {
  const { power } = useLanding();
  const tick = useTick(1400);
  const sites = [
    { name: "Harborview Cold Storage", cap: 1850, base: 0.71, soc: 78, status: "Exporting" },
    { name: "Meridian Logistics · Bldg A", cap: 2000, base: 0.74, soc: 66, status: "Peak Shaving" },
    { name: "Northstar Co-op Microgrid", cap: 2600, base: 0.66, soc: 92, status: "Self-Consumption" },
    { name: "Meridian Logistics · Bldg C", cap: 1400, base: 0, soc: 41, status: "Inverter Fault" },
  ];
  // Deterministic wobble from the tick so values move like live telemetry.
  const wobble = (i: number) => 1 + Math.sin(tick * 0.9 + i * 1.7) * 0.035;
  const outputs = sites.map((s, i) => s.cap * s.base * wobble(i));
  const total = outputs.reduce((a, b) => a + b, 0);
  const spark = Array.from({ length: 28 }, (_, k) => 0.62 + Math.sin((tick + k) * 0.45) * 0.12 + Math.sin((tick + k) * 0.17) * 0.08);
  const path = spark.map((v, k) => `${(k / 27) * 100},${40 - v * 40}`).join(" ");
  return (
    <div className="grid gap-3 animate-rise">
      <div className="grid grid-cols-3 gap-3">
        <div className="glass col-span-2 rounded-lg p-4">
          <p className="text-xs text-white/60">Fleet generation now</p>
          <p className="kpi mt-1 text-3xl font-semibold text-harvest">{power(total, 2)}</p>
          <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="mt-2 h-12 w-full" aria-hidden>
            <polyline points={`0,40 ${path} 100,40`} fill="rgb(217 119 6 / 0.18)" stroke="none" />
            <polyline points={path} fill="none" stroke="#D97706" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
          </svg>
        </div>
        <div className="glass rounded-lg p-4">
          <p className="text-xs text-white/60">Avg. battery SoC</p>
          <p className="kpi mt-1 text-3xl font-semibold text-gridgreen">69%</p>
          <BatteryCharging className="mt-3 size-6 text-gridgreen" />
        </div>
      </div>
      <ul className="grid gap-2">
        {sites.map((s, i) => {
          const fault = s.status === "Inverter Fault";
          return (
            <li key={s.name} className={cx("glass flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm", fault && "border-alert/60 bg-alert/10")}>
              <span className="flex min-w-0 items-center gap-2">
                <span className={cx("size-2 shrink-0 rounded-full", fault ? "animate-pulse-dot bg-alert" : "bg-gridgreen")} />
                <span className="truncate">{s.name}</span>
              </span>
              {fault ? (
                <span className="chip bg-alert text-white"><TriangleAlert className="size-3" />F-217</span>
              ) : (
                <span className="flex items-center gap-3 font-mono text-xs"><span className="text-harvest">{power(outputs[i], 2)}</span><span className="text-white/50">{s.soc}%</span></span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const VOICE_LINES = [
  { who: "Caller", text: "Building C inverter won't reconnect. Display says F-217.", mood: -0.6 },
  { who: "Helios AI", text: "F-217 is low DC insulation resistance, usually a wet string connector after rain.", mood: -0.4 },
  { who: "Caller", text: "We're losing the whole morning peak.", mood: -0.7 },
  { who: "Helios AI", text: "Replacement reserved and a certified tech can be on site in 4 hours.", mood: 0.1 },
  { who: "Caller", text: "Great, please book it. Thanks for the quick help.", mood: 0.6 },
];

function VoicePreview() {
  const tick = useTick(1600);
  const shown = Math.min(VOICE_LINES.length, 1 + (tick % (VOICE_LINES.length + 2)));
  const mood = VOICE_LINES[shown - 1].mood;
  const pct = ((mood + 1) / 2) * 100;
  return (
    <div className="grid gap-3 animate-rise">
      <div className="glass flex items-center justify-between rounded-lg p-3">
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-full bg-terracotta"><PhoneCall className="size-4" /></span>
          <div>
            <p className="text-sm font-semibold">Priya Raman · Meridian Logistics</p>
            <p className="text-xs text-white/55">Inverter &amp; Battery Tech Support · AI Voice Triage</p>
          </div>
        </div>
        <span className="kpi rounded-md bg-white/10 px-2 py-1 text-sm">{clock(41 + tick * 2)}</span>
      </div>
      <div className="glass rounded-lg p-3">
        <div className="flex items-center justify-between text-xs text-white/60"><span>Live sentiment</span><span className={mood < -0.25 ? "text-alert" : mood > 0.25 ? "text-gridgreen" : "text-harvest"}>{mood < -0.25 ? "Frustrated" : mood > 0.25 ? "Positive" : "Neutral"}</span></div>
        <div className="relative mt-2 h-2 rounded-full bg-gradient-to-r from-alert via-harvest to-gridgreen">
          <span className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-obsidian transition-[left] duration-700" style={{ left: `${pct}%` }} />
        </div>
      </div>
      <ol className="glass grid max-h-40 gap-2 overflow-hidden rounded-lg p-3 text-[13px]">
        {VOICE_LINES.slice(0, shown).map((l, i) => (
          <li key={i} className="animate-rise">
            <span className={cx("mr-1.5 font-semibold", l.who === "Caller" ? "text-harvest" : "text-gridgreen")}>{l.who === "Helios AI" ? <Mic className="mr-1 inline size-3" /> : null}{l.who}:</span>
            <span className="text-white/85">{l.text}</span>
          </li>
        ))}
      </ol>
      <div className="rounded-lg border border-terracotta/40 bg-terracotta/10 p-3">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-terracotta"><Wrench className="size-3.5" />KB match · F-217 DC insulation fault</p>
        <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
          <span className="chip bg-white text-obsidian">Dispatch Field Tech</span>
          <span className="chip bg-white/10 text-white">Reserve SG-INV-50T3</span>
          <span className="chip bg-white/10 text-white"><CheckCircle2 className="size-3" />Ticket SG-10421</span>
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] text-white/55">{label}</p>
      <p className="kpi mt-0.5 text-[15px] font-semibold">{value}</p>
    </div>
  );
}
