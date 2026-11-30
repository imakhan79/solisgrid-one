"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowRightLeft, BatteryCharging, Bot, Building2, CheckCircle2, ChevronsLeft, ChevronsRight, CircleDot, Delete, FileText, Grid3x3,
  Loader2, Mic, MicOff, Pause, Phone, PhoneCall, PhoneIncoming, PhoneOff, Play, RotateCcw, Search, ShieldCheck, Sparkles, Truck,
  TriangleAlert, Warehouse, Wrench, X,
} from "lucide-react";
import {
  answerCall, dispatchFieldTech, issueInstantRma, remoteResetSite, reserveStock, saveCallWrapUp, setPresence, simulateInboundCall, startOutboundCall,
} from "@/app/actions/solisgrid";
import { matchKb, rollingSentiment, sentimentLabel, summarizeCall, validateSerial, type CallScript, type ScriptLine } from "@/lib/assist";
import { DISPOSITIONS, type Disposition, type KbArticle, type ScreenPop } from "@/lib/types";
import { clock, cx, power, relTime, usd } from "@/lib/format";
import { Bar, StatusChip } from "./ui";

// =====================================================================================
// Softphone state, shared with the whole console (click-to-call, simulate inbound)
// =====================================================================================
type Phase = "idle" | "ringing" | "dialing" | "active" | "wrap";
type Call = {
  script: CallScript; pop: ScreenPop; direction: "Inbound" | "Outbound";
  talk: number; muted: boolean; held: boolean; recording: boolean;
  transfer: null | "consulting" | "joined" | "done"; actions: string[]; done: Set<string>; dtmf: string;
};
export type DialTarget = { accountName: string; contactName?: string | null; phone?: string | null; purpose: string };
export type DirectoryEntry = { account_name: string; contact_name: string | null; contact_phone: string | null };

type Ctx = {
  phase: Phase; call: Call | null; open: boolean; setOpen: (v: boolean) => void;
  startInbound: () => Promise<void>; dial: (t: DialTarget) => Promise<void>; busy: boolean;
  setPhase: (p: Phase) => void; setCall: React.Dispatch<React.SetStateAction<Call | null>>;
};
const SoftphoneCtx = createContext<Ctx | null>(null);
export const useSoftphone = () => {
  const c = useContext(SoftphoneCtx);
  if (!c) throw new Error("useSoftphone must be used inside SoftphoneProvider");
  return c;
};

/** Transcript plays at 2x so a demo call takes about half a minute. */
const SPEED = 2;

export function SoftphoneProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("idle");
  const [call, setCall] = useState<Call | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // Talk timer: counts only while connected and not on hold.
  useEffect(() => {
    if (phase !== "active") return;
    const id = setInterval(() => setCall((c) => (c && !c.held ? { ...c, talk: c.talk + 0.25 } : c)), 250);
    return () => clearInterval(id);
  }, [phase]);

  const fresh = (script: CallScript, pop: ScreenPop, direction: Call["direction"]): Call => ({
    script, pop, direction, talk: 0, muted: false, held: false, recording: true, transfer: null, actions: [], done: new Set(), dtmf: "",
  });

  const startInbound = useCallback(async () => {
    if (phase !== "idle") { toast.info("Finish the current call first."); setOpen(true); return; }
    setBusy(true);
    const res = await simulateInboundCall();
    setBusy(false);
    if (!res.ok || !res.data) { toast.error(res.ok ? "No call" : res.error); return; }
    setCall(fresh(res.data.script, res.data.pop, "Inbound"));
    setPhase("ringing");
    setOpen(true);
    router.refresh();
  }, [phase, router]);

  const dial = useCallback(async (t: DialTarget) => {
    if (phase !== "idle") { toast.info("Finish the current call first."); setOpen(true); return; }
    setBusy(true);
    const res = await startOutboundCall(t);
    setBusy(false);
    if (!res.ok || !res.data) { toast.error(res.ok ? "Could not dial" : res.error); return; }
    setCall(fresh(res.data.script, res.data.pop, "Outbound"));
    setPhase("dialing");
    setOpen(true);
    await setPresence("On Call", res.data.script.callerName, res.data.script.queue);
    router.refresh();
    setTimeout(() => setPhase((p) => (p === "dialing" ? "active" : p)), 2200);
  }, [phase, router]);

  const value = useMemo<Ctx>(
    () => ({ phase, call, open, setOpen, startInbound, dial, busy, setPhase, setCall }),
    [phase, call, open, startInbound, dial, busy],
  );

  return <SoftphoneCtx.Provider value={value}>{children}</SoftphoneCtx.Provider>;
}

/** The right-docked softphone. Lives in the console layout, so calls survive app switches. */
export function SoftphoneDock({ directory }: { directory: DirectoryEntry[] }) {
  const { phase, setPhase, call, setCall, open, setOpen, dial } = useSoftphone();
  return <Dock phase={phase} setPhase={setPhase} call={call} setCall={setCall} open={open} setOpen={setOpen} directory={directory} dial={dial} />;
}

// =====================================================================================
// DTMF tones (real dual-tone frequencies via Web Audio)
// =====================================================================================
const DTMF: Record<string, [number, number]> = {
  "1": [697, 1209], "2": [697, 1336], "3": [697, 1477], "4": [770, 1209], "5": [770, 1336], "6": [770, 1477],
  "7": [852, 1209], "8": [852, 1336], "9": [852, 1477], "*": [941, 1209], "0": [941, 1336], "#": [941, 1477],
};
let audio: AudioContext | null = null;
function tone(key: string) {
  const f = DTMF[key];
  if (!f || typeof window === "undefined") return;
  try {
    audio ??= new AudioContext();
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.08, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.16);
    gain.connect(audio.destination);
    for (const hz of f) {
      const o = audio.createOscillator();
      o.frequency.value = hz;
      o.connect(gain);
      o.start();
      o.stop(audio.currentTime + 0.16);
    }
  } catch { /* audio unavailable (e.g. autoplay policy): the keypad still works silently */ }
}

const KEYS = [["1", ""], ["2", "ABC"], ["3", "DEF"], ["4", "GHI"], ["5", "JKL"], ["6", "MNO"], ["7", "PQRS"], ["8", "TUV"], ["9", "WXYZ"], ["*", ""], ["0", "+"], ["#", ""]];

function Keypad({ onKey, dark }: { onKey: (k: string) => void; dark?: boolean }) {
  return (
    <div className="grid grid-cols-3 gap-2" role="group" aria-label="Keypad">
      {KEYS.map(([k, sub]) => (
        <button
          key={k}
          type="button"
          onClick={() => { tone(k); onKey(k); }}
          className={cx("flex h-12 flex-col items-center justify-center rounded-lg border font-mono text-lg font-semibold transition-colors active:scale-95",
            dark ? "border-white/10 bg-white/5 text-white hover:bg-white/10" : "border-line bg-white hover:bg-alabaster")}
          aria-label={`Key ${k}`}
        >
          {k}<span className={cx("text-[9px] leading-none tracking-widest", dark ? "text-white/40" : "text-muted")}>{sub}</span>
        </button>
      ))}
    </div>
  );
}

// =====================================================================================
// Dock
// =====================================================================================
function Dock({ phase, setPhase, call, setCall, open, setOpen, directory, dial }: {
  phase: Phase; setPhase: (p: Phase) => void; call: Call | null; setCall: React.Dispatch<React.SetStateAction<Call | null>>;
  open: boolean; setOpen: (v: boolean) => void; directory: DirectoryEntry[]; dial: (t: DialTarget) => Promise<void>;
}) {
  const live = phase !== "idle";
  const width = !open ? "w-14" : live ? "w-[440px]" : "w-[320px]";

  return (
    <aside
      aria-label="Softphone"
      className={cx(
        "sticky top-14 z-20 flex h-[calc(100vh-3.5rem)] shrink-0 flex-col border-l border-white/10 bg-obsidian text-white transition-[width] duration-200",
        width,
        open && "max-lg:fixed max-lg:right-0 max-lg:shadow-2xl",
      )}
    >
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="flex flex-1 flex-col items-center gap-3 pt-4 text-white/70 hover:text-white" aria-label="Open softphone">
          <span className={cx("relative flex size-10 items-center justify-center rounded-lg", live ? "bg-terracotta" : "bg-white/10")}>
            <Phone className={cx("size-5", phase === "ringing" && "animate-ring")} />
            {live && <span className="absolute -top-1 -right-1 size-3 animate-pulse-dot rounded-full border-2 border-obsidian bg-gridgreen" />}
          </span>
          {phase === "active" && call && <span className="kpi text-[11px]">{clock(call.talk)}</span>}
          <ChevronsLeft className="mt-auto mb-4 size-4" />
        </button>
      ) : (
        <>
          <div className="flex h-12 shrink-0 items-center justify-between border-b border-white/10 px-4">
            <p className="flex items-center gap-2 text-sm font-semibold"><PhoneCall className="size-4 text-terracotta" />CTI Softphone</p>
            <div className="flex items-center gap-2">
              {call?.recording && live && phase !== "wrap" && <span className="flex items-center gap-1 text-[11px] text-alert"><CircleDot className="size-3 animate-pulse-dot" />REC</span>}
              <button type="button" onClick={() => setOpen(false)} className="rounded p-1 text-white/60 hover:bg-white/10 hover:text-white" aria-label="Collapse softphone"><ChevronsRight className="size-4" /></button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {phase === "idle" && <IdlePanel directory={directory} dial={dial} />}
            {phase === "ringing" && call && <Ringing call={call} setPhase={setPhase} setCall={setCall} />}
            {(phase === "dialing" || phase === "active") && call && <ActiveCall phase={phase} call={call} setCall={setCall} setPhase={setPhase} />}
            {phase === "wrap" && call && <WrapUp call={call} onDone={() => { setCall(null); setPhase("idle"); }} />}
          </div>
        </>
      )}
    </aside>
  );
}

function IdlePanel({ directory, dial }: { directory: DirectoryEntry[]; dial: (t: DialTarget) => Promise<void> }) {
  const [number, setNumber] = useState("");
  const [q, setQ] = useState("");
  const [pending, setPending] = useState(false);
  const digits = (s: string | null) => (s ?? "").replace(/\D/g, "");
  const match = number.length >= 4 ? directory.find((d) => digits(d.contact_phone).endsWith(digits(number)) || digits(d.contact_phone).includes(digits(number))) : undefined;
  const results = directory.filter((d) => !q || `${d.account_name} ${d.contact_name}`.toLowerCase().includes(q.toLowerCase())).slice(0, 6);

  const go = async (t: DialTarget) => { setPending(true); await dial(t); setPending(false); };
  return (
    <div className="grid gap-5 p-4">
      <div>
        <label htmlFor="dialpad-input" className="sr-only">Number to dial</label>
        <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3">
          <input
            id="dialpad-input"
            value={number}
            onChange={(e) => setNumber(e.target.value.replace(/[^\d+*#()\s-]/g, ""))}
            placeholder="Enter a number"
            inputMode="tel"
            className="h-11 min-w-0 flex-1 bg-transparent font-mono text-lg outline-none placeholder:font-sans placeholder:text-sm placeholder:text-white/35"
          />
          {number && <button type="button" onClick={() => setNumber((n) => n.slice(0, -1))} aria-label="Delete digit" className="text-white/50 hover:text-white"><Delete className="size-4" /></button>}
        </div>
        <p className="mt-1.5 h-4 text-xs text-white/50">{match ? <>Matches <span className="text-white">{match.contact_name} · {match.account_name}</span></> : number ? "Unknown number" : ""}</p>
      </div>
      <Keypad dark onKey={(k) => setNumber((n) => (n + k).slice(0, 20))} />
      <button
        type="button"
        disabled={!number || pending}
        onClick={() => go({ accountName: match?.account_name ?? "", contactName: match?.contact_name ?? number, phone: match?.contact_phone ?? number, purpose: match ? "a follow-up" : "an outbound call" })}
        className="btn btn-primary h-11"
      >
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Phone className="size-4" />}Call
      </button>
      <div>
        <p className="mb-2 text-xs font-semibold tracking-wide text-white/50 uppercase">Directory</p>
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5">
          <Search className="size-3.5 text-white/40" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search accounts" aria-label="Search directory" className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-white/35" />
        </div>
        <ul className="grid gap-1">
          {results.map((d) => (
            <li key={d.account_name}>
              <button
                type="button"
                disabled={pending}
                onClick={() => go({ accountName: d.account_name, contactName: d.contact_name, phone: d.contact_phone, purpose: "an account check-in" })}
                className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-white/5"
              >
                <span className="min-w-0"><span className="block truncate">{d.contact_name}</span><span className="block truncate text-xs text-white/45">{d.account_name}</span></span>
                <Phone className="size-3.5 shrink-0 text-gridgreen" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function CallerHeader({ call, children }: { call: Call; children?: React.ReactNode }) {
  return (
    <div className="border-b border-white/10 p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-pine font-display text-sm font-bold">
          {call.script.callerName.split(" ").map((w) => w[0]).slice(0, 2).join("")}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{call.script.callerName}</p>
          <p className="truncate text-xs text-white/55">{call.script.accountName || "Unknown account"} · <span className="font-mono">{call.script.callerPhone}</span></p>
          <p className="mt-1 flex flex-wrap gap-1.5">
            <span className="chip bg-white/10 text-white/80">{call.direction}</span>
            <span className="chip bg-white/10 text-white/80">{call.script.queue}</span>
          </p>
        </div>
        {children}
      </div>
    </div>
  );
}

function Ringing({ call, setPhase, setCall }: { call: Call; setPhase: (p: Phase) => void; setCall: (c: Call | null) => void }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const a = call.pop.account;
  const answer = async () => {
    setPending(true);
    await Promise.all([answerCall(call.script.queue), setPresence("On Call", call.script.callerName, call.script.queue)]);
    setPending(false);
    setPhase("active");
    router.refresh();
  };
  return (
    <div>
      <div className="sun-grid-bg relative overflow-hidden p-5 text-center">
        <div aria-hidden className="absolute inset-x-0 -top-10 mx-auto size-48 rounded-full bg-terracotta/30 blur-3xl" />
        <PhoneIncoming className="relative mx-auto size-8 animate-ring text-terracotta" />
        <p className="relative mt-3 text-xs tracking-wide text-white/60 uppercase">Incoming · {call.script.queue}</p>
        <p className="relative mt-1 font-display text-xl font-bold">{call.script.callerName}</p>
        <p className="relative text-sm text-white/60">{call.script.accountName}</p>
        <p className="relative mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs"><Sparkles className="size-3 text-harvest" />{call.script.reason}</p>
      </div>
      {a && (
        <div className="mx-4 grid grid-cols-3 gap-2 rounded-lg border border-white/10 bg-white/5 p-3 text-center text-xs">
          <div><p className="text-white/50">Credit left</p><p className="kpi mt-0.5 text-sm">{usd(a.credit_limit - a.credit_used)}</p></div>
          <div><p className="text-white/50">Open tickets</p><p className="kpi mt-0.5 text-sm">{call.pop.tickets.length}</p></div>
          <div><p className="text-white/50">Sites</p><p className="kpi mt-0.5 text-sm">{call.pop.sites.length}</p></div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 p-4">
        <button type="button" onClick={() => { setCall(null); setPhase("idle"); }} className="btn h-12 bg-alert text-white hover:bg-alert/90"><PhoneOff className="size-4" />Decline</button>
        <button type="button" onClick={answer} disabled={pending} className="btn h-12 bg-gridgreen text-white hover:bg-gridgreen/90">
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Phone className="size-4" />}Answer
        </button>
      </div>
    </div>
  );
}

function ActiveCall({ phase, call, setCall, setPhase }: { phase: Phase; call: Call; setCall: React.Dispatch<React.SetStateAction<Call | null>>; setPhase: (p: Phase) => void }) {
  const router = useRouter();
  const [tab, setTab] = useState<"live" | "c360">("live");
  const [keypad, setKeypad] = useState(false);
  const shown = useMemo(() => call.script.lines.filter((l) => l.t / SPEED <= call.talk), [call.script.lines, call.talk]);
  const score = rollingSentiment(shown);
  const transcriptRef = useRef<HTMLOListElement>(null);
  useEffect(() => { transcriptRef.current?.scrollTo({ top: transcriptRef.current.scrollHeight, behavior: "smooth" }); }, [shown.length]);

  const patch = (p: Partial<Call>) => setCall((c) => (c ? { ...c, ...p } : c));
  const record = (key: string, label: string) => setCall((c) => (c ? { ...c, actions: [...c.actions, label], done: new Set(c.done).add(key) } : c));

  const end = async () => {
    setPhase("wrap");
    await setPresence("After-Call Work");
    router.refresh();
  };

  const transfer = () => {
    patch({ transfer: "consulting", held: true });
    setTimeout(() => setCall((c) => (c && c.transfer === "consulting" ? { ...c, transfer: "joined" } : c)), 2600);
  };
  const completeTransfer = () => {
    setCall((c) => (c ? { ...c, transfer: "done", held: false, actions: [...c.actions, "Warm transferred to Engineering (Tier 2)"] } : c));
    setTimeout(end, 400);
  };

  return (
    <div className="flex min-h-full flex-col">
      <CallerHeader call={call}>
        <div className="text-right">
          <p className={cx("kpi text-lg font-semibold", call.held ? "text-harvest" : "text-white")}>{phase === "dialing" ? "--:--" : clock(call.talk)}</p>
          <p className="text-[11px] text-white/50">{phase === "dialing" ? "Dialing…" : call.held ? "On hold" : "Connected"}</p>
        </div>
      </CallerHeader>

      {phase === "dialing" ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-white/70">
          <Loader2 className="size-8 animate-spin text-terracotta" />
          <p className="text-sm">Calling {call.script.callerPhone}…</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-6 gap-1.5 border-b border-white/10 p-3">
            <Ctl label={call.muted ? "Unmute" : "Mute"} active={call.muted} onClick={() => patch({ muted: !call.muted })} icon={call.muted ? <MicOff className="size-4" /> : <Mic className="size-4" />} />
            <Ctl label={call.held ? "Resume" : "Hold"} active={call.held} onClick={() => patch({ held: !call.held })} icon={call.held ? <Play className="size-4" /> : <Pause className="size-4" />} />
            <Ctl label="Keypad" active={keypad} onClick={() => setKeypad((k) => !k)} icon={<Grid3x3 className="size-4" />} />
            <Ctl label="Transfer" active={!!call.transfer} onClick={transfer} disabled={!!call.transfer} icon={<ArrowRightLeft className="size-4" />} />
            <Ctl label={call.recording ? "Rec on" : "Rec off"} active={call.recording} onClick={() => patch({ recording: !call.recording })} icon={<CircleDot className="size-4" />} tone="alert" />
            <button type="button" onClick={end} className="flex flex-col items-center gap-1 rounded-lg bg-alert py-2 text-[10px] font-semibold text-white hover:bg-alert/90" aria-label="End call">
              <PhoneOff className="size-4" />End
            </button>
          </div>

          {call.transfer && call.transfer !== "done" && (
            <div className="m-3 rounded-lg border border-harvest/40 bg-harvest/10 p-3 text-sm">
              {call.transfer === "consulting" ? (
                <p className="flex items-center gap-2"><Loader2 className="size-4 animate-spin text-harvest" />Consulting Engineering (Tier 2). Caller is on hold…</p>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <p><span className="font-semibold">Engineering joined.</span> <span className="text-white/60">Brief them, then complete.</span></p>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => patch({ transfer: null, held: false })} className="btn btn-sm bg-white/10 text-white hover:bg-white/15">Cancel</button>
                    <button type="button" onClick={completeTransfer} className="btn btn-sm btn-primary">Complete</button>
                  </div>
                </div>
              )}
            </div>
          )}

          {keypad && (
            <div className="border-b border-white/10 p-3">
              <p className="mb-2 h-5 text-center font-mono text-sm text-white/70">{call.dtmf || "Send DTMF tones"}</p>
              <Keypad dark onKey={(k) => patch({ dtmf: (call.dtmf + k).slice(-24) })} />
            </div>
          )}

          <div role="tablist" className="flex gap-1 border-b border-white/10 px-3 pt-2">
            {([["live", "Live assist"], ["c360", "Customer 360"]] as const).map(([id, label]) => (
              <button key={id} role="tab" type="button" aria-selected={tab === id} onClick={() => setTab(id)}
                className={cx("rounded-t-md px-3 py-2 text-sm font-semibold", tab === id ? "bg-white/10 text-white" : "text-white/55 hover:text-white")}>{label}</button>
            ))}
          </div>

          {tab === "live" ? (
            <div className="grid gap-3 p-3">
              <SentimentMeter score={score} />
              <section aria-label="Live transcript" className="rounded-lg border border-white/10 bg-white/[0.03]">
                <p className="flex items-center justify-between border-b border-white/10 px-3 py-2 text-xs text-white/55">
                  Real-time transcript<span className="flex items-center gap-1 text-gridgreen"><span className="size-1.5 animate-pulse-dot rounded-full bg-gridgreen" />live</span>
                </p>
                <ol ref={transcriptRef} className="grid max-h-56 gap-2 overflow-y-auto p-3 text-[13px]" aria-live="polite">
                  {shown.map((l, i) => <TranscriptRow key={i} line={l} />)}
                  {shown.length < call.script.lines.length && !call.held && <li className="text-xs text-white/35">…</li>}
                </ol>
              </section>
              <AssistCards call={call} shown={shown} record={record} />
            </div>
          ) : (
            <Customer360 pop={call.pop} />
          )}
        </>
      )}
    </div>
  );
}

function Ctl({ label, icon, onClick, active, disabled, tone = "terracotta" }: { label: string; icon: React.ReactNode; onClick: () => void; active?: boolean; disabled?: boolean; tone?: "terracotta" | "alert" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={cx("flex flex-col items-center gap-1 rounded-lg py-2 text-[10px] font-semibold transition-colors disabled:opacity-40",
        active ? (tone === "alert" ? "bg-alert/20 text-alert" : "bg-terracotta/20 text-terracotta") : "bg-white/5 text-white/75 hover:bg-white/10")}
    >
      {icon}{label}
    </button>
  );
}

function TranscriptRow({ line }: { line: ScriptLine }) {
  if (line.speaker === "System") return <li className="rounded-md bg-white/5 px-2 py-1 text-[11.5px] text-white/50">{line.text}</li>;
  const caller = line.speaker === "Caller";
  return (
    <li className="animate-rise">
      <span className={cx("mr-1.5 text-xs font-semibold", caller ? "text-harvest" : "text-gridgreen")}>{caller ? "Caller" : line.speaker === "AI" ? "Helios AI" : "You"}</span>
      <span className="text-white/85">{line.text}</span>
    </li>
  );
}

function SentimentMeter({ score }: { score: number }) {
  const label = sentimentLabel(score);
  const pct = ((score + 1) / 2) * 100;
  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
      <div className="flex items-center justify-between text-xs">
        <span className="text-white/55">Sentiment meter</span>
        <span className={cx("font-semibold", label === "Frustrated" ? "text-alert" : label === "Positive" ? "text-gridgreen" : "text-harvest")}>{label} <span className="kpi text-white/45">{score >= 0 ? "+" : ""}{score.toFixed(2)}</span></span>
      </div>
      <div className="relative mt-2 h-2 rounded-full bg-gradient-to-r from-alert via-harvest to-gridgreen" role="meter" aria-valuemin={-1} aria-valuemax={1} aria-valuenow={Number(score.toFixed(2))} aria-label="Caller sentiment">
        <span className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-obsidian transition-[left] duration-700" style={{ left: `${pct}%` }} />
      </div>
    </div>
  );
}

/** AI real-time troubleshooting: KB matches from error codes heard on the call, plus order/RMA intent. */
function AssistCards({ call, shown, record }: { call: Call; shown: ScriptLine[]; record: (key: string, label: string) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const router = useRouter();
  const kb = matchKb(shown, call.pop.kb);
  const site = call.pop.sites.find((s) => s.id === call.script.meta.siteId) ?? call.pop.sites.find((s) => s.grid_status === "Inverter Fault");
  const orderIntent = call.script.kind === "pallet" && shown.some((l) => /pallet/i.test(l.text));
  const serialHeard = call.script.meta.serial && shown.some((l) => l.text.includes(call.script.meta.serial!));
  const serialCheck = serialHeard ? validateSerial(call.script.meta.serial!, "Hybrid Inverters") : null;

  const act = async (key: string, fn: () => Promise<{ ok: boolean; error?: string; message?: string }>, label: (m?: string) => string) => {
    setBusy(key);
    const res = await fn();
    setBusy(null);
    if (!res.ok) { toast.error(res.error ?? "Action failed"); return; }
    toast.success(res.message ?? "Done");
    record(key, label(res.message));
    router.refresh();
  };

  if (!kb.length && !orderIntent) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-dashed border-white/15 p-3 text-xs text-white/50">
        <Bot className="size-4 shrink-0 text-gridgreen" />Listening for error codes, SKUs and order intent…
      </div>
    );
  }

  return (
    <div className="grid gap-3">
      {orderIntent && call.script.meta.sku && (
        <AssistCard icon={<Warehouse className="size-3.5" />} title={`Order intent: ${call.script.meta.qty} × ${call.script.meta.sku}`} tone="harvest">
          <p className="text-xs text-white/65">
            Credit available: <span className="kpi text-white">{call.pop.account ? usd(call.pop.account.credit_limit - call.pop.account.credit_used) : "—"}</span>. Reserve now so nobody else takes the allocation.
          </p>
          <ActionRow>
            <ActBtn primary k="reserve" busy={busy} done={call.done} onClick={() => act("reserve", () => reserveStock(call.script.meta.sku!, call.script.meta.qty!, call.script.accountName), () => `Reserved ${call.script.meta.qty} × ${call.script.meta.sku}`)} icon={<Warehouse className="size-3.5" />}>Reserve Warehouse Stock</ActBtn>
          </ActionRow>
        </AssistCard>
      )}
      {kb.map((k) => <KbCard key={k.id} k={k} call={call} siteId={site?.id} skuFallback={site?.inverter_sku ?? call.script.meta.sku ?? null} busy={busy} act={act} serialCheck={serialCheck} />)}
    </div>
  );
}

type Act = (key: string, fn: () => Promise<{ ok: boolean; error?: string; message?: string }>, label: (m?: string) => string) => Promise<void>;

function KbCard({ k, call, siteId, skuFallback, busy, act, serialCheck }: {
  k: KbArticle; call: Call; siteId?: string; skuFallback: string | null; busy: string | null; act: Act;
  serialCheck: ReturnType<typeof validateSerial> | null;
}) {
  const sku = k.applies_to_sku ?? skuFallback;
  const rec = k.recommended_action;
  return (
    <AssistCard icon={<Wrench className="size-3.5" />} title={`${k.error_code} · ${k.title}`} tone="terracotta">
      <ol className="grid gap-1 text-xs text-white/70">
        {k.resolution_steps.slice(0, 3).map((s, i) => <li key={i}><span className="kpi mr-1 text-white/40">{i + 1}.</span>{s}</li>)}
      </ol>
      {serialCheck && (
        <p className={cx("mt-2 flex items-center gap-1.5 text-xs", serialCheck.ok ? "text-gridgreen" : "text-alert")}>
          <ShieldCheck className="size-3.5" />
          {serialCheck.ok ? <>Serial <span className="font-mono">{call.script.meta.serial}</span> in warranty until {serialCheck.expires}</> : serialCheck.error}
        </p>
      )}
      <p className="mt-2 text-[11px] text-white/45">Recommended: <span className="font-semibold text-white/80">{rec}</span></p>
      <ActionRow>
        {rec === "Remote Reset" && siteId && (
          <ActBtn primary k={`reset-${k.error_code}`} busy={busy} done={call.done} icon={<RotateCcw className="size-3.5" />}
            onClick={() => act(`reset-${k.error_code}`, () => remoteResetSite(siteId), () => `Remote reset cleared ${k.error_code}`)}>Remote Reset</ActBtn>
        )}
        {sku && (
          <ActBtn primary={rec === "Issue Instant RMA"} k={`rma-${k.error_code}`} busy={busy} done={call.done} icon={<ShieldCheck className="size-3.5" />}
            onClick={() => act(`rma-${k.error_code}`, () => issueInstantRma({ accountName: call.script.accountName, sku, reason: `${k.error_code} ${k.title}`, serial: serialCheck?.ok ? call.script.meta.serial : undefined }), (m) => m ?? `RMA issued for ${sku}`)}>Issue Instant RMA</ActBtn>
        )}
        {sku && (
          <ActBtn primary={rec === "Reserve Warehouse Stock"} k={`reserve-${k.error_code}`} busy={busy} done={call.done} icon={<Warehouse className="size-3.5" />}
            onClick={() => act(`reserve-${k.error_code}`, () => reserveStock(sku, 1, call.script.accountName), () => `Reserved 1 × ${sku}`)}>Reserve Warehouse Stock</ActBtn>
        )}
        <ActBtn primary={rec === "Dispatch Field Tech"} k={`dispatch-${k.error_code}`} busy={busy} done={call.done} icon={<Truck className="size-3.5" />}
          onClick={() => act(`dispatch-${k.error_code}`, () => dispatchFieldTech({ accountName: call.script.accountName, subject: `${k.error_code} ${k.title}`, sku, siteId }), (m) => m ?? "Field tech dispatched")}>Dispatch Field Tech</ActBtn>
      </ActionRow>
    </AssistCard>
  );
}

function AssistCard({ icon, title, tone, children }: { icon: React.ReactNode; title: string; tone: "terracotta" | "harvest"; children: React.ReactNode }) {
  return (
    <div className={cx("rounded-lg border p-3 animate-rise", tone === "terracotta" ? "border-terracotta/40 bg-terracotta/[0.08]" : "border-harvest/40 bg-harvest/[0.08]")}>
      <p className={cx("mb-2 flex items-center gap-1.5 text-xs font-semibold", tone === "terracotta" ? "text-terracotta" : "text-harvest")}>
        <Sparkles className="size-3.5" />AI assist<span className="text-white/30">·</span>{icon}<span className="text-white">{title}</span>
      </p>
      {children}
    </div>
  );
}

const ActionRow = ({ children }: { children: React.ReactNode }) => <div className="mt-3 flex flex-wrap gap-1.5">{children}</div>;

function ActBtn({ k, busy, done, onClick, icon, children, primary }: { k: string; busy: string | null; done: Set<string>; onClick: () => void; icon: React.ReactNode; children: React.ReactNode; primary?: boolean }) {
  const isDone = done.has(k);
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!!busy || isDone}
      className={cx("btn btn-sm", isDone ? "bg-gridgreen/20 text-gridgreen" : primary ? "btn-primary" : "bg-white/10 text-white hover:bg-white/15")}
    >
      {busy === k ? <Loader2 className="size-3.5 animate-spin" /> : isDone ? <CheckCircle2 className="size-3.5" /> : icon}{children}
    </button>
  );
}

function Customer360({ pop }: { pop: ScreenPop }) {
  const a = pop.account;
  if (!a) return <p className="p-4 text-sm text-white/55">No account matches this caller yet.</p>;  const avail = a.credit_limit - a.credit_used;
  return (
    <div className="grid gap-3 p-3 text-sm">
      <div className="rounded-lg border border-white/10 bg-white/[0.04] p-3">
        <p className="flex items-center gap-2 font-semibold"><Building2 className="size-4 text-harvest" />{a.account_name}</p>
        <p className="mt-0.5 text-xs text-white/55">{a.account_type} · {a.region} · {power(a.active_capacity_kw)} active</p>
        <div className="mt-3 flex justify-between text-xs"><span className="text-white/55">Credit used</span><span className="kpi">{usd(a.credit_used)} / {usd(a.credit_limit)}</span></div>
        <Bar value={a.credit_used} max={a.credit_limit} tone={avail < a.credit_limit * 0.1 ? "bg-alert" : "bg-harvest"} className="mt-1 bg-white/10" />
        <p className={cx("mt-1 text-xs", avail < a.credit_limit * 0.1 ? "text-alert" : "text-gridgreen")}>{usd(avail)} available</p>
      </div>
      <Section title="Energy sites" icon={<BatteryCharging className="size-3.5" />} empty="No managed sites">
        {pop.sites.map((s) => (
          <li key={s.id} className={cx("rounded-md border px-2.5 py-2", s.grid_status === "Inverter Fault" ? "border-alert/50 bg-alert/10" : "border-white/10")}>
            <div className="flex items-center justify-between gap-2"><span className="truncate text-[13px]">{s.site_name}</span>
              {s.grid_status === "Inverter Fault" ? <span className="chip bg-alert text-white"><TriangleAlert className="size-3" />{s.fault_code}</span> : <span className="kpi text-xs text-harvest">{power(s.live_output_kw)}</span>}
            </div>
            <p className="mt-0.5 text-[11px] text-white/45">SoC {s.battery_soc_percent}% · ping {relTime(s.last_ping)}</p>
          </li>
        ))}
      </Section>
      <Section title="Open deals" icon={<FileText className="size-3.5" />} empty="No open deals">
        {pop.deals.filter((d) => d.stage !== "Commissioned / Won").map((d) => (
          <li key={d.id} className="rounded-md border border-white/10 px-2.5 py-2">
            <p className="truncate text-[13px]">{d.title}</p>
            <p className="mt-0.5 flex justify-between text-[11px] text-white/45"><span>{d.stage}</span><span className="kpi text-white/70">{usd(d.amount)}</span></p>
          </li>
        ))}
      </Section>
      <Section title="Open tickets" icon={<Wrench className="size-3.5" />} empty="No open tickets">
        {pop.tickets.map((t) => (
          <li key={t.id} className="rounded-md border border-white/10 px-2.5 py-2">
            <p className="truncate text-[13px]"><span className="font-mono text-white/50">{t.ticket_number}</span> {t.subject}</p>
            <p className="mt-1 flex gap-1.5"><StatusChip value={t.priority} /><StatusChip value={t.status} /></p>
          </li>
        ))}
      </Section>
    </div>
  );
}

function Section({ title, icon, empty, children }: { title: string; icon: React.ReactNode; empty: string; children: React.ReactNode }) {
  const items = Array.isArray(children) ? children.filter(Boolean) : children ? [children] : [];
  return (
    <section>
      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-white/55">{icon}{title}</p>
      {items.length ? <ul className="grid gap-1.5">{children}</ul> : <p className="text-xs text-white/35">{empty}</p>}
    </section>
  );
}

function WrapUp({ call, onDone }: { call: Call; onDone: () => void }) {
  const router = useRouter();
  const shown = call.script.lines.filter((l) => l.t / SPEED <= call.talk);
  const lines = shown.length ? shown : call.script.lines.slice(0, 2);
  const suggested: Disposition =
    call.done.has("reserve") ? "Order Placed"
    : [...call.done].some((k) => k.startsWith("rma-")) ? "RMA Issued"
    : [...call.done].some((k) => k.startsWith("dispatch-")) || call.transfer === "done" ? "Field Tech Dispatched"
    : [...call.done].some((k) => k.startsWith("reset-")) ? "Resolved"
    : call.script.suggested;
  const [disposition, setDisposition] = useState<Disposition>(suggested);
  const auto = (d: Disposition) => summarizeCall({
    accountName: call.script.accountName || "an unknown account", callerName: call.script.callerName, queue: call.script.queue,
    lines, actions: call.actions, disposition: d, kb: call.pop.kb,
  });
  const [summary, setSummary] = useState(() => auto(suggested));
  const [edited, setEdited] = useState(false);
  const [saving, setSaving] = useState(false);
  const sentiment = sentimentLabel(rollingSentiment(lines));
  const duration = Math.max(1, Math.round(call.talk));

  const save = async () => {
    setSaving(true);
    const res = await saveCallWrapUp({
      callerName: call.script.callerName, callerPhone: call.script.callerPhone, accountName: call.script.accountName,
      direction: call.direction, queue: call.script.queue, durationSeconds: duration, sentiment, disposition,
      transcript: lines.map(({ speaker, text, t }) => ({ speaker, text, t })), summary,
    });
    setSaving(false);
    if (!res.ok) { toast.error(res.error); return; }
    toast.success(res.message ?? "Call saved");
    router.refresh();
    onDone();
  };

  return (
    <div className="grid gap-4 p-4">
      <div className="flex items-center justify-between rounded-lg border border-harvest/40 bg-harvest/10 px-3 py-2 text-sm">
        <span className="font-semibold text-harvest">After-Call Work</span>
        <span className="kpi text-white/70">{clock(duration)} talk</span>
      </div>
      <div>
        <p className="font-semibold">{call.script.callerName}</p>
        <p className="text-xs text-white/55">{call.script.accountName} · {call.script.queue} · <StatusChip value={sentiment} /></p>
      </div>
      {call.actions.length > 0 && (
        <ul className="grid gap-1 text-xs text-white/75">
          {call.actions.map((a, i) => <li key={i} className="flex items-start gap-1.5"><CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-gridgreen" />{a}</li>)}
        </ul>
      )}
      <fieldset>
        <legend className="mb-2 text-xs font-semibold text-white/60">Disposition</legend>
        <div className="grid grid-cols-2 gap-1.5">
          {DISPOSITIONS.map((d) => (
            <button key={d} type="button" aria-pressed={disposition === d}
              onClick={() => { setDisposition(d); if (!edited) setSummary(auto(d)); }}
              className={cx("rounded-lg border px-2 py-2 text-xs font-semibold transition-colors", disposition === d ? "border-terracotta bg-terracotta text-white" : "border-white/10 bg-white/5 text-white/75 hover:bg-white/10")}>
              {d}
            </button>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="acw-summary" className="mb-2 flex items-center justify-between text-xs font-semibold text-white/60">
          <span className="flex items-center gap-1.5"><Sparkles className="size-3.5 text-harvest" />AI call summary</span>
          {edited && <button type="button" onClick={() => { setSummary(auto(disposition)); setEdited(false); }} className="font-normal text-white/50 hover:text-white">Regenerate</button>}
        </label>
        <textarea id="acw-summary" rows={6} value={summary} onChange={(e) => { setSummary(e.target.value); setEdited(true); }}
          className="w-full rounded-lg border border-white/10 bg-white/5 p-3 text-sm leading-relaxed outline-none focus:border-terracotta" />
      </div>
      <button type="button" onClick={save} disabled={saving || summary.trim().length < 10} className="btn btn-primary h-11">
        {saving ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}Save to call log &amp; go Available
      </button>
      <button type="button" onClick={async () => { await setPresence("Available"); router.refresh(); onDone(); }} className="text-xs text-white/40 hover:text-white/70"><X className="mr-1 inline size-3" />Discard wrap-up</button>
    </div>
  );
}
