"use client";
import { useState } from "react";
import { Info } from "lucide-react";
import { useLanding } from "./LandingProviders";

/**
 * Savings model (monthly, USD), with every assumption shown on the page:
 *  A. Voice AI call deflection: 42 support calls per MW/month × 64% resolved by AI × $11.50 per human-handled call
 *  B. Licensing consolidation: seats × ($210 legacy CRM + ERP + CCaaS per seat − $95 SolisGrid One seat)
 *  C. Faster quote-to-dispatch: inventory at $0.30/W × MW/month × 12 days less on hand / 365 × 22% annual carrying cost
 */
const A = { callsPerMw: 42, deflection: 0.64, costPerCall: 11.5 };
const B = { legacySeat: 210, solisSeat: 95 };
const C = { dollarsPerWatt: 0.3, daysSaved: 12, carrying: 0.22 };

export function SolarRoiAndTcoCalculator() {
  const { money, power, openDemo } = useLanding();
  const [mw, setMw] = useState(12);
  const [seats, setSeats] = useState(40);

  const deflection = mw * A.callsPerMw * A.deflection * A.costPerCall;
  const licensing = seats * (B.legacySeat - B.solisSeat);
  const capital = mw * 1_000_000 * C.dollarsPerWatt * (C.daysSaved / 365) * C.carrying;
  const monthly = deflection + licensing + capital;
  const rows = [
    { label: "Voice AI call deflection", value: deflection, color: "bg-terracotta", note: `${Math.round(mw * A.callsPerMw * A.deflection).toLocaleString()} calls/month resolved by AI` },
    { label: "Unified CRM + ERP + CCaaS licensing", value: licensing, color: "bg-pine", note: `${seats} seats consolidated onto one platform` },
    { label: "Faster quote-to-dispatch (working capital)", value: capital, color: "bg-harvest", note: `${C.daysSaved} fewer days of stock on hand` },
  ];
  const max = Math.max(...rows.map((r) => r.value), 1);

  return (
    <section id="roi" className="scroll-mt-20 py-24">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-[0.9fr_1.1fr]">
        <div>
          <p className="eyebrow text-terracotta">ROI & TCO calculator</p>
          <h2 className="mt-2 text-4xl font-bold text-pine sm:text-5xl">What one platform saves you.</h2>
          <p className="mt-4 text-muted">
            Model the combined savings from AI call deflection on RMA and tech support, consolidated licensing, and faster
            quote-to-dispatch. Assumptions are shown below each figure.
          </p>
          <div className="mt-10 grid gap-8">
            <Slider id="mw" label="Monthly distributed / managed capacity" min={1} max={50} value={mw} onChange={setMw} display={power(mw * 1000, mw < 10 ? 1 : 0)} ticks={["1 MW", "25 MW", "50 MW"]} />
            <Slider id="seats" label="Support & sales agent seats" min={5} max={250} step={5} value={seats} onChange={setSeats} display={`${seats} seats`} ticks={["5", "125", "250"]} />
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="sun-grid-bg relative bg-pine p-7 text-white">
            <div aria-hidden className="absolute -right-16 -bottom-24 size-64 rounded-full bg-harvest/30 blur-3xl" />
            <p className="relative text-sm text-white/70">Estimated annual savings</p>
            <p className="kpi relative mt-1 text-5xl font-semibold sm:text-6xl" aria-live="polite">{money(monthly * 12)}</p>
            <p className="relative mt-2 text-sm text-white/70"><span className="kpi text-white">{money(monthly)}</span> per month · <span className="kpi text-white">{money((monthly * 12) / (mw * 12), { digits: 0 })}</span> per MW per year</p>
          </div>
          <ul className="grid gap-5 p-7">
            {rows.map((r) => (
              <li key={r.label}>
                <div className="flex items-baseline justify-between gap-4 text-sm">
                  <span className="font-semibold">{r.label}</span>
                  <span className="kpi font-semibold">{money(r.value * 12)}<span className="font-sans text-xs font-normal text-muted">/yr</span></span>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-alabaster">
                  <div className={`h-full rounded-full ${r.color} transition-[width] duration-300`} style={{ width: `${(r.value / max) * 100}%` }} />
                </div>
                <p className="mt-1 text-xs text-muted">{r.note}</p>
              </li>
            ))}
            <li className="flex gap-2 rounded-lg bg-alabaster p-3 text-xs leading-relaxed text-muted">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              <span>
                Assumes {A.callsPerMw} support calls per MW per month, {A.deflection * 100}% Voice AI resolution at {money(A.costPerCall, { digits: 2 })} per human-handled call,
                {" "}{money(B.legacySeat)} vs {money(B.solisSeat)} per seat per month, and inventory at {money(C.dollarsPerWatt, { digits: 2 })}/W with {C.carrying * 100}% annual carrying cost.
              </span>
            </li>
            <li><button type="button" onClick={() => openDemo("roi")} className="btn btn-primary w-full h-11">Get a detailed TCO model for your business</button></li>
          </ul>
        </div>
      </div>
    </section>
  );
}

function Slider({ id, label, min, max, step = 1, value, onChange, display, ticks }: {
  id: string; label: string; min: number; max: number; step?: number; value: number; onChange: (v: number) => void; display: string; ticks: string[];
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="text-sm font-semibold">{label}</label>
        <output htmlFor={id} className="kpi rounded-md bg-pine px-2 py-0.5 text-sm font-semibold text-white">{display}</output>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-3 w-full" />
      <div className="mt-1 flex justify-between font-mono text-[11px] text-muted">{ticks.map((t) => <span key={t}>{t}</span>)}</div>
    </div>
  );
}
