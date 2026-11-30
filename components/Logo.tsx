import { cx } from "@/lib/format";

/** SolisGrid One mark: a terracotta sun rising behind a gridded PV module, on a pine tile. */
export function LogoMark({ className, tone = "pine" }: { className?: string; tone?: "pine" | "light" }) {
  const tile = tone === "pine" ? "#0B3B2D" : "#F7F6F2";
  const panel = tone === "pine" ? "#F7F6F2" : "#0B3B2D";
  const lines = tone === "pine" ? "#0B3B2D" : "#F7F6F2";
  return (
    <svg viewBox="0 0 32 32" className={cx("size-8 shrink-0", className)} aria-hidden>
      <rect width="32" height="32" rx="8" fill={tile} />
      <circle cx="16" cy="13" r="5.6" fill="#E05A36" />
      <path d="M16 3.6v2.1M7.6 7.2l1.5 1.5M24.4 7.2l-1.5 1.5M4.4 13.5h2.1M25.5 13.5h2.1" stroke="#E05A36" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M6 27.5 10 18h12l4 9.5Z" fill={panel} />
      <path d="M14 18l-1.33 9.5M18 18l1.33 9.5M8.1 22.75h15.8" stroke={lines} strokeWidth="1.2" />
    </svg>
  );
}

export function Logo({ className, tone = "pine", sub = false }: { className?: string; tone?: "pine" | "light"; sub?: boolean }) {
  return (
    <span className={cx("inline-flex items-center gap-2.5", className)}>
      <LogoMark tone={tone} />
      <span className="leading-none">
        <span className={cx("font-display text-[17px] font-extrabold tracking-tight", tone === "light" ? "text-white" : "text-pine")}>
          SolisGrid<span className="text-terracotta"> One</span>
        </span>
        {sub && <span className={cx("mt-1 block text-[10.5px] font-medium", tone === "light" ? "text-white/60" : "text-muted")}>Solar · Energy · Contact Center</span>}
      </span>
    </span>
  );
}
