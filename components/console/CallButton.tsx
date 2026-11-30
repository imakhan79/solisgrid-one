"use client";
import { Phone } from "lucide-react";
import { cx } from "@/lib/format";
import { useSoftphone, type DialTarget } from "./PersistentSoftphoneDock";

/** Click-to-call through the CTI softphone, with screen-pop for the account. */
export function CallButton({ target, label, className, tone = "light" }: { target: DialTarget; label?: string; className?: string; tone?: "light" | "dark" }) {
  const { dial, phase, busy } = useSoftphone();
  const disabled = busy || phase !== "idle" || !target.accountName;
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); dial(target); }}
      disabled={disabled}
      title={phase !== "idle" ? "Finish the current call first" : `Call ${target.contactName ?? target.accountName}`}
      aria-label={`Call ${target.contactName ?? target.accountName}`}
      className={cx(
        "inline-flex items-center gap-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-40",
        label ? "px-2.5 py-1.5" : "size-8 justify-center",
        tone === "dark" ? "bg-white/10 text-white hover:bg-gridgreen hover:text-white" : "border border-line bg-white text-pine hover:border-gridgreen hover:bg-gridgreen hover:text-white",
        className,
      )}
    >
      <Phone className="size-3.5" />{label}
    </button>
  );
}
