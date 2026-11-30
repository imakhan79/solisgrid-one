"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Bell, Check, ChevronDown, Grid3x3, Loader2, LogOut, PhoneIncoming, RotateCcw, Users } from "lucide-react";
import { markNotificationsRead, resetWorkspace, setPresence, signOut } from "@/app/actions/solisgrid";
import { LogoMark } from "@/components/Logo";
import { PRESENCES, type AppNotification, type Presence } from "@/lib/types";
import { clock, cx, relTime } from "@/lib/format";
import { APPS } from "./apps";
import { LiveSync } from "./LiveSync";
import { SoftphoneDock, SoftphoneProvider, useSoftphone, type DirectoryEntry } from "./PersistentSoftphoneDock";
import { PRESENCE_DOT, useNow } from "./ui";

type Props = {
  children: React.ReactNode;
  user: { name: string; email: string };
  presence: { value: Presence; since: string };
  queue: { waiting: number; avgWait: number };
  notifications: AppNotification[];
  directory: DirectoryEntry[];
};

export function ConsoleShell({ children, user, presence, queue, notifications, directory }: Props) {
  return (
    <SoftphoneProvider>
      <TopBar user={user} presence={presence} queue={queue} notifications={notifications} />
      <div className="flex min-h-[calc(100vh-3.5rem)]">
        <Sidebar />
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
        <SoftphoneDock directory={directory} />
      </div>
      <LiveSync tables={["agent_roster", "call_queues", "notifications"]} />
    </SoftphoneProvider>
  );
}

function TopBar({ user, presence, queue, notifications }: Omit<Props, "children" | "directory">) {
  const { startInbound, busy, phase } = useSoftphone();
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 bg-pine px-3 text-white sm:px-4">
      <AppLauncher />
      <Link href="/dashboard" className="flex items-center gap-2" aria-label="SolisGrid One command center">
        <LogoMark tone="light" className="size-7" />
        <span className="hidden font-display text-[15px] font-extrabold tracking-tight sm:inline">SolisGrid<span className="text-terracotta"> One</span></span>
      </Link>

      <div className="ml-2 hidden items-center gap-2 rounded-lg bg-white/10 px-3 py-1.5 text-xs md:flex" aria-live="polite">
        <span className={cx("size-2 rounded-full", queue.waiting ? "animate-pulse-dot bg-harvest" : "bg-gridgreen")} />
        <Users className="size-3.5 text-white/60" />
        <span><span className="kpi font-semibold">{queue.waiting}</span> {queue.waiting === 1 ? "Installer" : "Installers"} Waiting</span>
        <span className="text-white/40">•</span>
        <span><span className="kpi font-semibold">{clock(queue.avgWait)}</span> Avg Wait</span>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <button
          type="button"
          onClick={startInbound}
          disabled={busy || phase !== "idle"}
          className="btn btn-primary btn-sm h-9 max-sm:px-2"
          title="Simulate an installer calling about an inverter fault or an urgent pallet order"
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : <PhoneIncoming className="size-4" />}
          <span className="hidden sm:inline">Simulate Inbound Support Call</span>
        </button>
        <PresenceSelector presence={presence} />
        <Notifications items={notifications} />
        <UserMenu user={user} />
      </div>
    </header>
  );
}

function useClickAway<T extends HTMLElement>(open: boolean, close: () => void) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open, close]);
  return ref;
}

function AppLauncher() {
  const [open, setOpen] = useState(false);
  const ref = useClickAway<HTMLDivElement>(open, () => setOpen(false));
  const path = usePathname();
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="App launcher" className="flex size-9 items-center justify-center rounded-lg hover:bg-white/10">
        <Grid3x3 className="size-5" />
      </button>
      {open && (
        <div className="absolute top-11 left-0 w-[340px] rounded-lg border border-line bg-white p-3 text-ink shadow-2xl animate-rise">
          <p className="px-1 pb-2 text-xs font-semibold text-muted">SolisGrid One apps</p>
          <ul className="grid grid-cols-3 gap-1">
            {APPS.map((a) => {
              const active = a.href === "/dashboard" ? path === "/dashboard" : path.startsWith(a.href);
              return (
                <li key={a.href}>
                  <Link href={a.href} onClick={() => setOpen(false)} className={cx("flex flex-col items-center gap-2 rounded-lg p-3 text-center text-[11.5px] font-semibold transition-colors hover:bg-alabaster", active && "bg-alabaster")}>
                    <span className={cx("flex size-10 items-center justify-center rounded-lg text-white", a.tint)}><a.icon className="size-5" /></span>
                    {a.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function PresenceSelector({ presence }: { presence: Props["presence"] }) {
  const router = useRouter();
  const now = useNow(1000);
  const [open, setOpen] = useState(false);
  const [optimistic, setOptimistic] = useState<{ value: Presence; since: string } | null>(null);
  const [lastServer, setLastServer] = useState(presence);
  // Server state wins whenever it changes (e.g. the softphone moved us to On Call).
  if (lastServer.value !== presence.value || lastServer.since !== presence.since) { setLastServer(presence); setOptimistic(null); }
  const current = optimistic ?? presence;
  const ref = useClickAway<HTMLDivElement>(open, () => setOpen(false));
  const { phase } = useSoftphone();

  const choose = async (p: Presence) => {
    setOpen(false);
    if (phase !== "idle" && p !== "On Call" && phase !== "wrap") { toast.info("End the call before changing presence."); return; }
    setOptimistic({ value: p, since: new Date().toISOString() });
    const res = await setPresence(p);
    if (!res.ok) { toast.error(res.error); setOptimistic(null); }
    router.refresh();
  };

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={`Presence: ${current.value}`}
        className="flex h-9 items-center gap-2 rounded-lg bg-white/10 px-2.5 text-sm hover:bg-white/15">
        <span className={cx("size-2.5 rounded-full ring-2 ring-white/20", PRESENCE_DOT[current.value])} />
        <span className="hidden font-semibold lg:inline">{current.value}</span>
        <span className="kpi hidden text-xs text-white/60 xl:inline">{clock((now - new Date(current.since).getTime()) / 1000)}</span>
        <ChevronDown className="size-3.5 text-white/60" />
      </button>
      {open && (
        <ul role="listbox" aria-label="Set presence" className="absolute top-11 right-0 w-52 rounded-lg border border-line bg-white p-1 text-ink shadow-2xl animate-rise">
          {PRESENCES.map((p) => (
            <li key={p}>
              <button type="button" role="option" aria-selected={current.value === p} onClick={() => choose(p)}
                className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm hover:bg-alabaster">
                <span className={cx("size-2.5 rounded-full", PRESENCE_DOT[p])} />{p}
                {current.value === p && <Check className="ml-auto size-4 text-pine" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Notifications({ items }: { items: AppNotification[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useClickAway<HTMLDivElement>(open, () => setOpen(false));
  const unread = items.filter((n) => !n.is_read).length;
  const tone = { critical: "bg-alert", warning: "bg-harvest", success: "bg-gridgreen", info: "bg-pine" };
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        className="relative flex size-9 items-center justify-center rounded-lg hover:bg-white/10">
        <Bell className="size-4.5" />
        {unread > 0 && <span className="kpi absolute -top-0.5 -right-0.5 flex min-w-4.5 items-center justify-center rounded-full bg-terracotta px-1 text-[10px] leading-4.5 font-semibold">{unread}</span>}
      </button>
      {open && (
        <div className="absolute top-11 right-0 w-[360px] rounded-lg border border-line bg-white text-ink shadow-2xl animate-rise">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold">Notifications</p>
            {unread > 0 && <button type="button" className="text-xs font-semibold text-pine hover:underline" onClick={async () => { await markNotificationsRead(); router.refresh(); }}>Mark all read</button>}
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {items.length === 0 && <li className="px-4 py-8 text-center text-sm text-muted">You&apos;re all caught up.</li>}
            {items.map((n) => (
              <li key={n.id} className={cx("flex gap-3 border-b border-line px-4 py-3 last:border-0", !n.is_read && "bg-alabaster/70")}>
                <span className={cx("mt-1.5 size-2 shrink-0 rounded-full", tone[n.kind])} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{n.title}</p>
                  {n.body && <p className="mt-0.5 text-xs text-muted">{n.body}</p>}
                  <p className="mt-1 text-[11px] text-muted">{relTime(n.created_at)}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function UserMenu({ user }: { user: Props["user"] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const ref = useClickAway<HTMLDivElement>(open, () => { setOpen(false); setConfirm(false); });
  const initials = user.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Account menu"
        className="flex size-9 items-center justify-center rounded-full bg-terracotta font-display text-xs font-bold">{initials}</button>
      {open && (
        <div className="absolute top-11 right-0 w-64 rounded-lg border border-line bg-white p-1 text-ink shadow-2xl animate-rise">
          <div className="border-b border-line px-3 py-2.5">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>
          {confirm ? (
            <div className="grid gap-2 p-3 text-sm">
              <p>Replace all workspace data with the original sample data? This can&apos;t be undone.</p>
              <div className="flex gap-2">
                <button type="button" className="btn btn-outline btn-sm flex-1" onClick={() => setConfirm(false)}>Cancel</button>
                <button type="button" className="btn btn-primary btn-sm flex-1" disabled={resetting} onClick={async () => {
                  setResetting(true);
                  const res = await resetWorkspace();
                  setResetting(false);
                  setOpen(false); setConfirm(false);
                  if (res.ok) { toast.success(res.message); router.refresh(); } else toast.error(res.error);
                }}>{resetting && <Loader2 className="size-3.5 animate-spin" />}Reset</button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirm(true)} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-alabaster"><RotateCcw className="size-4" />Reset sample workspace</button>
          )}
          <form action={signOut}>
            <button type="submit" className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-alabaster"><LogOut className="size-4" />Sign out</button>
          </form>
        </div>
      )}
    </div>
  );
}

function Sidebar() {
  const path = usePathname();
  return (
    <nav aria-label="Workspace apps" className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-16 shrink-0 flex-col gap-1 border-r border-line bg-white px-2 py-3 md:flex xl:w-56">
      {APPS.map((a) => {
        const active = a.href === "/dashboard" ? path === "/dashboard" : path.startsWith(a.href);
        return (
          <Link key={a.href} href={a.href} aria-current={active ? "page" : undefined} title={a.label}
            className={cx("group flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors max-xl:justify-center",
              active ? "bg-pine text-white" : "text-ink/70 hover:bg-alabaster hover:text-pine")}>
            <a.icon className={cx("size-[18px] shrink-0", active ? "text-white" : "text-pine/70 group-hover:text-pine")} />
            <span className="hidden truncate xl:inline">{a.label}</span>
          </Link>
        );
      })}
      <p className="mt-auto hidden px-2.5 text-[11px] leading-snug text-muted xl:block">Tip: every phone icon is click-to-call through the softphone.</p>
    </nav>
  );
}
