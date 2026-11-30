"use client";
import { ArrowRight, Sparkles } from "lucide-react";
import { CURRENCIES, useLanding, type Currency } from "./LandingProviders";
import { cx } from "@/lib/format";

export function TopAnnouncementBar() {
  const { unit, setUnit, currency, setCurrency } = useLanding();
  return (
    <div className="bg-obsidian text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-2 text-[13px] sm:px-6">
        <a href="#platform" className="group inline-flex min-w-0 items-center gap-2 text-white/85 hover:text-white">
          <Sparkles className="size-3.5 shrink-0 text-harvest" />
          <span className="truncate">
            <strong className="font-semibold text-white">SolisGrid One 2026:</strong> AI Voice Tech-Support Agents + Real-Time Fleet Telemetry &amp; Wholesale ERP
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-terracotta group-hover:underline">
            Explore Platform <ArrowRight className="size-3.5" />
          </span>
        </a>
        <div className="flex items-center gap-3">
          <div role="radiogroup" aria-label="Power unit" className="flex rounded-md bg-white/10 p-0.5">
            {(["kW", "MW"] as const).map((u) => (
              <button
                key={u}
                type="button"
                role="radio"
                aria-checked={unit === u}
                onClick={() => setUnit(u)}
                className={cx("rounded px-2 py-0.5 font-mono text-xs font-semibold transition-colors", unit === u ? "bg-white text-obsidian" : "text-white/70 hover:text-white")}
              >
                {u}
              </button>
            ))}
          </div>
          <label className="sr-only" htmlFor="currency">Currency</label>
          <select
            id="currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value as Currency)}
            className="rounded-md border border-white/15 bg-white/10 px-2 py-1 font-mono text-xs font-semibold text-white outline-none"
          >
            {CURRENCIES.map((c) => <option key={c} value={c} className="text-ink">{c}</option>)}
          </select>
        </div>
      </div>
    </div>
  );
}
