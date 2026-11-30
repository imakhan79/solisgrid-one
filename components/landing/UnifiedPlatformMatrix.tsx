"use client";
import { useState } from "react";
import { Bot, Boxes, Calculator, FileCheck2, Gauge, NotebookTabs, PhoneCall, PhoneOutgoing, ShieldCheck, Truck, Waypoints, Workflow } from "lucide-react";
import { cx } from "@/lib/format";

const FILTERS = ["All Modules", "Solar Distribution", "Energy Management", "AI Contact Center & CRM"] as const;
type Filter = (typeof FILTERS)[number];

const APPS: { n: number; icon: typeof Bot; title: string; body: string; group: Exclude<Filter, "All Modules"> }[] = [
  { n: 1, icon: Calculator, title: "Wholesale Solar CPQ", body: "Per-watt pricing, pallet rounding & installer credit checks", group: "Solar Distribution" },
  { n: 2, icon: Boxes, title: "Warehouse & SKU Allocation", body: "Real-time panel, inverter & LFP battery stock reservation", group: "Solar Distribution" },
  { n: 3, icon: Gauge, title: "C&I Fleet Telemetry", body: "Live kW output, battery SoC % & automated inverter fault alerts", group: "Energy Management" },
  { n: 4, icon: FileCheck2, title: "Permitting & PTO Tracker", body: "Utility interconnection milestones & engineering doc vaults", group: "Energy Management" },
  { n: 5, icon: Bot, title: "AI Voice Tech Support", body: "Natural-language phone agent diagnosing inverter error codes 24/7", group: "AI Contact Center & CRM" },
  { n: 6, icon: PhoneCall, title: "Embedded CTI Softphone", body: "Click-to-call installers/sites with instant Customer 360 screen-pop", group: "AI Contact Center & CRM" },
  { n: 7, icon: Waypoints, title: "Visual IVR & Omni-Routing", body: "Skills-based routing for Orders, Tech Support, Permitting & RMA", group: "AI Contact Center & CRM" },
  { n: 8, icon: PhoneOutgoing, title: "Commercial Power Dialer", body: "High-velocity outbound dialing for C&I roof & storage prospects", group: "AI Contact Center & CRM" },
  { n: 9, icon: ShieldCheck, title: "RMA & Warranty Engine", body: "Instant serial-number validation & replacement dispatch", group: "Solar Distribution" },
  { n: 10, icon: NotebookTabs, title: "Milestone & Net-30 Books", body: "Deposit, shipping & PTO milestone invoicing", group: "Solar Distribution" },
  { n: 11, icon: Truck, title: "Field Service Dispatch", body: "Route certified O&M technicians when remote reset fails", group: "Energy Management" },
  { n: 12, icon: Workflow, title: "Cross-App Energy Flow Builder", body: "No-code triggers linking grid alerts, CRM & inventory", group: "AI Contact Center & CRM" },
];

const TONE: Record<string, string> = {
  "Solar Distribution": "bg-harvest/10 text-harvest",
  "Energy Management": "bg-gridgreen/10 text-gridgreen",
  "AI Contact Center & CRM": "bg-terracotta/10 text-terracotta",
};

export function UnifiedPlatformMatrix() {
  const [filter, setFilter] = useState<Filter>("All Modules");
  const shown = APPS.filter((a) => filter === "All Modules" || a.group === filter);
  return (
    <section id="platform" className="scroll-mt-20 border-y border-line bg-white py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="eyebrow text-terracotta">The unified platform</p>
            <h2 className="mt-2 text-4xl font-bold text-pine sm:text-5xl">12 apps. One record of every watt, site and caller.</h2>
            <p className="mt-4 text-muted">Distribution, energy assets and the contact center share one zero-copy data layer, so nothing is re-keyed, synced or stale.</p>
          </div>
          <div role="tablist" aria-label="Filter modules" className="flex flex-wrap gap-1 rounded-lg border border-line bg-alabaster p-1">
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                role="tab"
                aria-selected={filter === f}
                onClick={() => setFilter(f)}
                className={cx("rounded-md px-3 py-1.5 text-sm font-semibold transition-colors", filter === f ? "bg-pine text-white" : "text-ink/70 hover:text-pine")}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {shown.map((a) => (
            <li key={a.n} className="group card relative p-5 transition-all hover:-translate-y-0.5 hover:border-pine/30 hover:shadow-[0_20px_40px_-24px_rgb(11_59_45/0.4)] animate-rise">
              <div className="flex items-start justify-between">
                <span className="flex size-10 items-center justify-center rounded-lg bg-pine text-white transition-colors group-hover:bg-terracotta"><a.icon className="size-5" /></span>
                <span className="font-mono text-xs text-muted">{String(a.n).padStart(2, "0")}</span>
              </div>
              <h3 className="mt-5 text-[17px] font-bold text-ink">{a.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{a.body}</p>
              <span className={cx("chip mt-4", TONE[a.group])}>{a.group}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
