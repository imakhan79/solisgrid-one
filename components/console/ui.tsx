"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { X } from "lucide-react";
import type { ActionResult } from "@/lib/types";
import { cx } from "@/lib/format";

/** Runs a server action with a pending flag, a toast for the outcome, and a router refresh. */
export function useAction() {
  const [pending, start] = useTransition();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const router = useRouter();
  const run = <T,>(fn: () => Promise<ActionResult<T>>, opts?: { key?: string; success?: string | ((d: T | undefined) => string); quiet?: boolean; onOk?: (d: T | undefined) => void }) =>
    new Promise<ActionResult<T>>((resolve) => {
      setBusyKey(opts?.key ?? "default");
      start(async () => {
        const res = await fn();
        setBusyKey(null);
        if (!res.ok) toast.error(res.error);
        else {
          const msg = typeof opts?.success === "function" ? opts.success(res.data) : opts?.success ?? res.message;
          if (msg && !opts?.quiet) toast.success(msg);
          opts?.onOk?.(res.data);
          router.refresh();
        }
        resolve(res);
      });
    });
  return { run, pending, busy: (key = "default") => pending && busyKey === key };
}

export function Modal({ open, onClose, title, subtitle, children, wide = false, tone = "light" }: {
  open: boolean; onClose: () => void; title: string; subtitle?: string; children: React.ReactNode; wide?: boolean; tone?: "light" | "dark";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const dark = tone === "dark";
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      aria-label={title}
      className={cx(
        "m-auto max-h-[90vh] rounded-lg border p-0 shadow-2xl backdrop:bg-obsidian/55 backdrop:backdrop-blur-[2px]",
        wide ? "w-[min(880px,calc(100vw-2rem))]" : "w-[min(520px,calc(100vw-2rem))]",
        dark ? "border-white/10 bg-obsidian text-white" : "border-line bg-white text-ink",
      )}
    >
      {open && (
        <div className="p-6">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold">{title}</h2>
              {subtitle && <p className={cx("mt-1 text-sm", dark ? "text-white/60" : "text-muted")}>{subtitle}</p>}
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className={cx("btn btn-sm -mr-2", dark ? "text-white/70 hover:bg-white/10" : "btn-ghost")}><X className="size-4" /></button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

export function PageHeader({ eyebrow, title, description, children }: { eyebrow: string; title: string; description?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="eyebrow text-terracotta">{eyebrow}</p>
        <h1 className="mt-1 text-[28px] font-extrabold text-pine">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Kpi({ label, value, sub, tone = "ink", icon }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: "ink" | "harvest" | "gridgreen" | "alert" | "pine" | "terracotta"; icon?: React.ReactNode }) {
  const color = { ink: "text-ink", harvest: "text-harvest", gridgreen: "text-gridgreen", alert: "text-alert", pine: "text-pine", terracotta: "text-terracotta" }[tone];
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between text-[13px] text-muted">{label}{icon}</div>
      <p className={cx("kpi mt-2 text-[26px] leading-none font-semibold", color)}>{value}</p>
      {sub && <p className="mt-2 text-xs text-muted">{sub}</p>}
    </div>
  );
}

const STATUS_TONES: Record<string, string> = {
  // deals / generic
  "Commissioned / Won": "bg-gridgreen/12 text-[#047857]",
  // grid
  Exporting: "bg-gridgreen/12 text-[#047857]", "Self-Consumption": "bg-pine/10 text-pine", "Peak Shaving": "bg-harvest/12 text-[#b45309]", "Inverter Fault": "bg-alert text-white",
  // tickets
  Open: "bg-terracotta/12 text-terracotta-hover", "AI Triaged": "bg-pine/10 text-pine", "RMA Approved": "bg-harvest/12 text-[#b45309]", "Tech Dispatched": "bg-obsidian/8 text-obsidian", Resolved: "bg-gridgreen/12 text-[#047857]",
  // priority
  Low: "bg-obsidian/6 text-muted", Medium: "bg-pine/10 text-pine", High: "bg-harvest/12 text-[#b45309]", Critical: "bg-alert text-white",
  // invoices
  Draft: "bg-obsidian/6 text-muted", Sent: "bg-pine/10 text-pine", Paid: "bg-gridgreen/12 text-[#047857]", Overdue: "bg-alert/12 text-alert",
  // presence
  Available: "bg-gridgreen/12 text-[#047857]", "On Call": "bg-terracotta/12 text-terracotta-hover", "After-Call Work": "bg-harvest/12 text-[#b45309]", Break: "bg-obsidian/8 text-muted", Offline: "bg-obsidian/6 text-muted",
  // sentiment
  Positive: "bg-gridgreen/12 text-[#047857]", Neutral: "bg-obsidian/6 text-muted", Frustrated: "bg-alert/12 text-alert",
  // campaigns
  Running: "bg-gridgreen/12 text-[#047857]", Paused: "bg-harvest/12 text-[#b45309]", Completed: "bg-pine/10 text-pine",
};

export function StatusChip({ value, className }: { value: string | null | undefined; className?: string }) {
  if (!value) return null;
  return <span className={cx("chip", STATUS_TONES[value] ?? "bg-obsidian/6 text-muted", className)}>{value}</span>;
}

export const PRESENCE_DOT: Record<string, string> = {
  Available: "bg-gridgreen", "On Call": "bg-terracotta", "After-Call Work": "bg-harvest", Break: "bg-muted", Offline: "bg-line",
};

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed border-line px-4 py-8 text-center text-sm text-muted">{children}</p>;
}

/** Re-renders every `ms` so relative times and timers stay live. */
export function useNow(ms = 1000) {
  // 0 on the server and first client render (so hydration matches); live after mount.
  const [now, setNow] = useState(0);
  useEffect(() => {
    const first = setTimeout(() => setNow(Date.now()), 0);
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => { clearTimeout(first); clearInterval(id); };
  }, [ms]);
  return now;
}

export function Bar({ value, max, tone = "bg-pine", className }: { value: number; max: number; tone?: string; className?: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className={cx("h-1.5 overflow-hidden rounded-full bg-obsidian/[0.07]", className)} role="meter" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cx("h-full rounded-full transition-[width] duration-500", tone)} style={{ width: `${pct}%` }} />
    </div>
  );
}
