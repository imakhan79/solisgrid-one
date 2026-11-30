"use client";
import { useState } from "react";
import { BatteryCharging, Building2, Car, CheckCircle2, Factory, Truck } from "lucide-react";
import { cx } from "@/lib/format";

const INDUSTRIES = [
  {
    id: "dist", icon: Truck, label: "Wholesale Solar Distributors",
    headline: "Move more pallets with less margin leakage.",
    body: "Tiered per-watt pricing, pallet rounding and live credit exposure in every quote, with reservations that hold stock the moment an installer says yes.",
    points: ["Per-watt CPQ with automatic pallet rounding", "Installer credit lines checked before every invoice", "Instant RMA with serial validation and same-day replacement"],
    stat: ["3.2x", "faster quote-to-dispatch"], apps: ["Wholesale CPQ", "Warehouse ERP", "RMA Engine", "Milestone Books"],
  },
  {
    id: "ci", icon: Factory, label: "C&I Energy Management Firms",
    headline: "Keep every commercial site producing.",
    body: "Fleet telemetry, peak-shaving schedules and fault response live next to the customer record, so O&M teams act on faults in minutes, not days.",
    points: ["Live kW, SoC and grid status per site", "Faults open tickets and reserve replacements automatically", "AI outbound site checks before customers notice"],
    stat: ["38 min", "average fault-to-dispatch"], apps: ["Fleet Telemetry", "Field Dispatch", "Flow Builder", "Voice AI"],
  },
  {
    id: "epc", icon: Building2, label: "Residential EPC Networks",
    headline: "Support thousands of installers without hiring a call center.",
    body: "Helios Voice AI handles error-code calls around the clock while permitting and PTO milestones stay visible to every installer in the network.",
    points: ["24/7 Voice AI for inverter and battery error codes", "Permitting & PTO tracker per project", "Installer portal tickets with AI-drafted replies"],
    stat: ["64%", "tech calls resolved by Voice AI"], apps: ["Voice AI", "Permitting Tracker", "Omnichannel Desk", "IVR"],
  },
  {
    id: "storage", icon: BatteryCharging, label: "Battery Storage & Microgrid Operators",
    headline: "Dispatch storage with the whole picture.",
    body: "State of charge, interconnection status and service history in one place, so dispatch decisions and maintenance never conflict.",
    points: ["SoC-aware peak shaving and VPP dispatch", "Interconnection studies in the document vault", "BMS fault playbooks in the knowledge base"],
    stat: ["11%", "more demand-charge savings captured"], apps: ["Fleet Telemetry", "Peak Shaving", "Permitting Tracker"],
  },
  {
    id: "ev", icon: Car, label: "EV Fleet Charging Providers",
    headline: "Charger uptime is customer experience.",
    body: "Pair on-site solar and storage with charger fleets, and route charger faults through the same AI contact center and field dispatch.",
    points: ["Charger and PV faults in one alert stream", "Load management alongside on-site storage", "Field technician routing with parts reserved"],
    stat: ["99.2%", "site uptime across managed fleets"], apps: ["Fleet Telemetry", "Field Dispatch", "Voice AI"],
  },
];

export function IndustryTabs() {
  const [id, setId] = useState(INDUSTRIES[0].id);
  const ind = INDUSTRIES.find((i) => i.id === id)!;
  return (
    <section id="industries" className="scroll-mt-20 border-y border-line bg-white py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <p className="eyebrow text-terracotta">Industries</p>
        <h2 className="mt-2 max-w-3xl text-4xl font-bold text-pine sm:text-5xl">Built for the whole solar & storage value chain.</h2>
        <div role="tablist" aria-label="Industries" className="mt-10 flex gap-2 overflow-x-auto pb-2">
          {INDUSTRIES.map((i) => (
            <button
              key={i.id}
              type="button"
              role="tab"
              aria-selected={id === i.id}
              aria-controls={`ind-${i.id}`}
              onClick={() => setId(i.id)}
              className={cx("flex shrink-0 items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold transition-colors", id === i.id ? "border-pine bg-pine text-white" : "border-line bg-white text-ink/75 hover:border-pine/40 hover:text-pine")}
            >
              <i.icon className="size-4" />{i.label}
            </button>
          ))}
        </div>
        <div id={`ind-${ind.id}`} role="tabpanel" key={ind.id} className="mt-8 grid gap-8 animate-rise lg:grid-cols-[1.2fr_0.8fr]">
          <div className="card p-8">
            <h3 className="text-3xl font-bold text-ink">{ind.headline}</h3>
            <p className="mt-4 max-w-2xl leading-relaxed text-muted">{ind.body}</p>
            <ul className="mt-6 grid gap-3">
              {ind.points.map((p) => <li key={p} className="flex items-start gap-2.5"><CheckCircle2 className="mt-0.5 size-5 shrink-0 text-gridgreen" />{p}</li>)}
            </ul>
            <div className="mt-7 flex flex-wrap gap-2">
              {ind.apps.map((a) => <span key={a} className="chip border border-line bg-alabaster text-ink/80">{a}</span>)}
            </div>
          </div>
          <div className="sun-grid-bg relative flex flex-col justify-end overflow-hidden rounded-lg bg-obsidian p-8 text-white">
            <div aria-hidden className="absolute -top-20 -left-10 size-64 rounded-full bg-terracotta/30 blur-3xl" />
            <ind.icon className="relative size-10 text-harvest" />
            <p className="kpi relative mt-10 text-6xl font-semibold">{ind.stat[0]}</p>
            <p className="relative mt-2 text-white/70">{ind.stat[1]}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
