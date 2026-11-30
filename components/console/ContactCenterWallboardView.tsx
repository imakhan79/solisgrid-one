"use client";
import { useEffect, useState } from "react";
import {
  Bot, ChevronDown, Ear, Headphones, Loader2, Megaphone, MessageSquareText, Pause, PhoneForwarded, PhoneOutgoing, Play, Plus, Save, Voicemail, Waypoints,
} from "lucide-react";
import { createCampaign, dialNextLead, setCampaignStatus, setMonitorMode, updateQueue } from "@/app/actions/solisgrid";
import type { Agent, CallQueue, DialerCampaign, MonitorMode, VoiceCall } from "@/lib/types";
import { clock, cx, num, relTime } from "@/lib/format";
import { Bar, Kpi, Modal, PageHeader, PRESENCE_DOT, StatusChip, useAction, useNow } from "./ui";

export function ContactCenterWallboardView({ agents, queues, campaigns, calls }: { agents: Agent[]; queues: CallQueue[]; campaigns: DialerCampaign[]; calls: VoiceCall[] }) {
  const now = useNow(1000);
  const [monitor, setMonitor] = useState<Agent | null>(null);
  const [newCampaign, setNewCampaign] = useState(false);
  const humans = agents.filter((a) => a.agent_type === "Human");
  const ai = agents.filter((a) => a.agent_type === "AI Voice");
  const handledHuman = humans.reduce((s, a) => s + a.calls_handled_today, 0);
  const handledAi = ai.reduce((s, a) => s + a.calls_handled_today, 0);
  const deflection = handledAi + handledHuman ? Math.round((handledAi / (handledAi + handledHuman)) * 100) : 0;
  const aht = handledHuman ? Math.round(humans.reduce((s, a) => s + a.avg_handle_seconds * a.calls_handled_today, 0) / handledHuman) : 0;
  const totalWaiting = queues.reduce((s, q) => s + q.waiting_calls, 0);
  const sl = queues.length ? Math.round(queues.reduce((s, q) => s + q.service_level_percent, 0) / queues.length) : 0;
  const slTarget = queues.length ? Math.round(queues.reduce((s, q) => s + q.sla_target_percent, 0) / queues.length) : 80;

  return (
    <div className="grid gap-6">
      <PageHeader eyebrow="Module 4 · CCaaS" title="Contact Center Wallboard" description="Service levels, human and AI agent presence, live call monitoring, IVR routing and the outbound power dialer." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Kpi label="Service level" value={`${sl}%`} sub={`Target ${slTarget}% answered in SLA`} tone={sl >= slTarget ? "gridgreen" : "alert"} />
        <Kpi label="Average handle time" value={clock(aht)} sub={`${handledHuman} human-handled calls today`} tone="pine" />
        <Kpi label="AI Voice deflection" value={`${deflection}%`} sub={`${handledAi} calls resolved by Helios AI`} tone="terracotta" icon={<Bot className="size-4 text-terracotta" />} />
        <Kpi label="Calls waiting" value={totalWaiting} sub={`${queues.filter((q) => q.waiting_calls).length} queues with callers`} tone={totalWaiting ? "harvest" : "gridgreen"} />
        <Kpi label="Agents available" value={`${agents.filter((a) => a.presence === "Available").length}/${agents.length}`} sub={`${agents.filter((a) => a.presence === "On Call").length} on calls now`} tone="ink" />
      </div>

      <section className="card overflow-hidden">
        <header className="flex items-center justify-between border-b border-line px-5 py-3">
          <h2 className="font-bold text-pine">Agent roster · live presence</h2>
          <span className="flex items-center gap-1.5 text-xs text-muted"><span className="size-1.5 animate-pulse-dot rounded-full bg-gridgreen" />Live</span>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-alabaster text-left text-xs text-muted">
              <tr><th className="px-5 py-2 font-semibold">Agent</th><th className="px-4 font-semibold">Presence</th><th className="px-4 font-semibold">In state</th><th className="px-4 font-semibold">Current call</th><th className="px-4 text-right font-semibold">Handled</th><th className="px-4 text-right font-semibold">AHT</th><th className="px-5" /></tr>
            </thead>
            <tbody>
              {agents.map((a) => (
                <tr key={a.id} className="border-t border-line">
                  <td className="px-5 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className={cx("flex size-8 items-center justify-center rounded-full text-xs font-bold text-white", a.agent_type === "AI Voice" ? "bg-terracotta" : "bg-pine")}>
                        {a.agent_type === "AI Voice" ? <Bot className="size-4" /> : a.agent_name.split(" ").map((w) => w[0]).slice(0, 2).join("")}
                      </span>
                      <div>
                        <p className="font-semibold">{a.agent_name}{a.is_self && <span className="ml-1.5 text-xs font-normal text-muted">(you)</span>}</p>
                        <p className="text-xs text-muted">{a.skills.join(" · ")}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4"><span className="flex items-center gap-2"><span className={cx("size-2 rounded-full", PRESENCE_DOT[a.presence])} /><StatusChip value={a.presence} /></span></td>
                  <td className="kpi px-4 text-xs">{clock((now - new Date(a.status_since).getTime()) / 1000)}</td>
                  <td className="px-4 text-xs">{a.current_caller ? <><span className="font-semibold">{a.current_caller}</span><span className="block text-muted">{a.current_queue}</span></> : <span className="text-muted">—</span>}</td>
                  <td className="kpi px-4 text-right">{a.calls_handled_today}</td>
                  <td className="kpi px-4 text-right">{clock(a.avg_handle_seconds)}</td>
                  <td className="px-5 text-right">
                    {a.presence === "On Call" && !a.is_self && (
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => setMonitor(a)}>
                        <Headphones className="size-3.5" />{a.monitor_mode ? `Monitoring: ${a.monitor_mode}` : "Monitor"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-6 2xl:grid-cols-[1.1fr_0.9fr]">
        <IvrQueueManager queues={queues} />
        <PowerDialer campaigns={campaigns} onNew={() => setNewCampaign(true)} />
      </div>

      <CallLog calls={calls} />

      <Modal open={!!monitor} onClose={async () => { if (monitor) await setMonitorMode(monitor.id, null); setMonitor(null); }} title={monitor ? `Live monitor · ${monitor.agent_name}` : ""} subtitle={monitor ? `${monitor.current_caller ?? "Caller"} · ${monitor.current_queue ?? ""}` : undefined} wide tone="dark">
        {monitor && <MonitorPanel key={monitor.id} agent={monitor} />}
      </Modal>
      <Modal open={newCampaign} onClose={() => setNewCampaign(false)} title="New outbound campaign" subtitle="C&I solar and storage prospects, with a voicemail drop script.">
        <CampaignForm onDone={() => setNewCampaign(false)} />
      </Modal>
    </div>
  );
}

// ------------------------------------------------------------------ supervisor monitor
const MONITOR_SCRIPTS: Record<string, { who: "Caller" | "Agent"; text: string }[]> = {
  "Wholesale Orders": [
    { who: "Caller", text: "Can you confirm the 580 watt pallets ship Friday?" },
    { who: "Agent", text: "Yes, 18 pallets are reserved in Phoenix bay A14." },
    { who: "Caller", text: "And the per-watt price holds if we add six more pallets?" },
    { who: "Agent", text: "Adding six keeps you in the 500 kW tier, so the price holds." },
    { who: "Caller", text: "Great, send the updated quote." },
  ],
  "Inverter & Battery Tech Support": [
    { who: "Caller", text: "The inverter derates to sixty percent every afternoon." },
    { who: "Agent", text: "I see the fan RPM at zero in telemetry. That's a W-302 derate." },
    { who: "Caller", text: "This is the second time this month, it's frustrating." },
    { who: "Agent", text: "Understood. I'm reserving a fan assembly and booking a technician for tomorrow morning." },
    { who: "Caller", text: "Okay, morning works." },
  ],
};
const fallbackScript = MONITOR_SCRIPTS["Wholesale Orders"];

function MonitorPanel({ agent }: { agent: Agent }) {
  const [mode, setMode] = useState<MonitorMode>(agent.monitor_mode ?? "Listen");
  const [shown, setShown] = useState(1);
  const [extra, setExtra] = useState<{ who: string; text: string; private?: boolean }[]>([]);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const script = MONITOR_SCRIPTS[agent.current_queue ?? ""] ?? fallbackScript;
  const now = useNow(1000);

  useEffect(() => { setMonitorMode(agent.id, agent.monitor_mode ?? "Listen"); }, [agent.id, agent.monitor_mode]);
  useEffect(() => {
    const id = setInterval(() => setShown((n) => Math.min(script.length, n + 1)), 3200);
    return () => clearInterval(id);
  }, [script.length]);

  const choose = async (m: MonitorMode) => {
    setMode(m);
    setSaving(true);
    await setMonitorMode(agent.id, m);
    setSaving(false);
    if (m === "Barge-In") setExtra((e) => [...e, { who: "System", text: "Supervisor joined the call. All parties can hear you." }]);
  };
  const send = () => {
    if (!draft.trim()) return;
    setExtra((e) => [...e, mode === "Whisper" ? { who: "You (whisper)", text: draft.trim(), private: true } : { who: "You (supervisor)", text: draft.trim() }]);
    setDraft("");
  };

  const MODES: { m: MonitorMode; icon: typeof Ear; body: string }[] = [
    { m: "Listen", icon: Ear, body: "Silent: neither party hears you" },
    { m: "Whisper", icon: MessageSquareText, body: "Coach the agent; caller can't hear" },
    { m: "Barge-In", icon: Megaphone, body: "Join the call: everyone hears you" },
  ];

  return (
    <div className="grid gap-5 md:grid-cols-[1fr_260px]">
      <div className="rounded-lg border border-white/10 bg-white/[0.03]">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 text-xs text-white/60">
          <span className="flex items-center gap-1.5"><span className="size-1.5 animate-pulse-dot rounded-full bg-alert" />Live audio · {mode}</span>
          <span className="kpi">{clock((now - new Date(agent.status_since).getTime()) / 1000)}</span>
        </div>
        <ol className="grid max-h-80 gap-2.5 overflow-y-auto p-4 text-sm" aria-live="polite">
          {script.slice(0, shown).map((l, i) => (
            <li key={i} className="animate-rise"><span className={cx("mr-1.5 text-xs font-semibold", l.who === "Caller" ? "text-harvest" : "text-gridgreen")}>{l.who === "Agent" ? agent.agent_name : agent.current_caller ?? "Caller"}</span>{l.text}</li>
          ))}
          {extra.map((l, i) => (
            <li key={`x${i}`} className={cx("animate-rise rounded-md px-2 py-1", l.private ? "bg-terracotta/15" : l.who === "System" ? "bg-white/5 text-white/60" : "bg-gridgreen/10")}>
              <span className="mr-1.5 text-xs font-semibold text-terracotta">{l.who}</span>{l.text}
            </li>
          ))}
        </ol>
        {mode !== "Listen" && (
          <form className="flex gap-2 border-t border-white/10 p-3" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <label htmlFor="sup-msg" className="sr-only">{mode === "Whisper" ? "Whisper to agent" : "Speak on the call"}</label>
            <input id="sup-msg" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={mode === "Whisper" ? "Whisper to the agent…" : "Speak to everyone on the call…"} className="h-9 min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 px-3 text-sm outline-none focus:border-terracotta" />
            <button type="submit" className="btn btn-primary btn-sm">Send</button>
          </form>
        )}
      </div>
      <div className="grid content-start gap-2">
        {MODES.map(({ m, icon: Icon, body }) => (
          <button key={m} type="button" onClick={() => choose(m)} aria-pressed={mode === m}
            className={cx("flex items-start gap-3 rounded-lg border p-3 text-left transition-colors", mode === m ? "border-terracotta bg-terracotta/15" : "border-white/10 bg-white/5 hover:bg-white/10")}>
            <Icon className={cx("mt-0.5 size-4", mode === m ? "text-terracotta" : "text-white/60")} />
            <span><span className="block text-sm font-semibold">{m}</span><span className="text-xs text-white/55">{body}</span></span>
          </button>
        ))}
        <p className="mt-1 flex items-center gap-1.5 text-[11px] text-white/45">{saving ? <Loader2 className="size-3 animate-spin" /> : <span className="size-1.5 rounded-full bg-gridgreen" />}Monitor mode is logged to the agent roster.</p>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ IVR & queues
function IvrQueueManager({ queues }: { queues: CallQueue[] }) {
  return (
    <section className="card p-5">
      <h2 className="flex items-center gap-2 font-bold text-pine"><Waypoints className="size-4" />IVR &amp; queue manager</h2>
      <p className="mt-1 text-sm text-muted">Skills-based routing from the main menu to each queue. Edit prompts, skills and SLA targets.</p>
      <div className="mt-4 flex flex-col items-start gap-0">
        <div className="rounded-lg bg-pine px-3 py-2 text-xs font-semibold text-white">Main menu · &ldquo;Thanks for calling SolisGrid…&rdquo;</div>
        <div className="ml-4 h-3 border-l-2 border-line" />
      </div>
      <ul className="ml-4 grid gap-3 border-l-2 border-line pl-4">
        {[...queues].sort((a, b) => a.ivr_digit - b.ivr_digit).map((q) => <QueueRow key={q.id} q={q} />)}
      </ul>
    </section>
  );
}

function QueueRow({ q }: { q: CallQueue }) {
  const { run, pending } = useAction();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ prompt: q.ivr_prompt, skills: q.skills.join(", "), sec: q.sla_target_seconds, pct: q.sla_target_percent, ai: q.ai_deflection_enabled });
  const dirty = form.prompt !== q.ivr_prompt || form.skills !== q.skills.join(", ") || form.sec !== q.sla_target_seconds || form.pct !== q.sla_target_percent || form.ai !== q.ai_deflection_enabled;
  const meets = q.service_level_percent >= q.sla_target_percent;
  return (
    <li className="relative rounded-lg border border-line bg-white">
      <span className="absolute top-5 -left-[18px] h-0.5 w-4 bg-line" aria-hidden />
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <span className="kpi flex size-8 shrink-0 items-center justify-center rounded-lg bg-alabaster text-sm font-semibold text-pine">{q.ivr_digit}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{q.queue_name}</span>
          <span className="block text-xs text-muted">SLA {q.sla_target_percent}% in {q.sla_target_seconds}s · {q.ai_deflection_enabled ? "Voice AI first" : "Human only"}</span>
        </span>
        <span className="text-right">
          <span className={cx("kpi block text-sm font-semibold", meets ? "text-[#047857]" : "text-alert")}>{q.service_level_percent}%</span>
          <span className="kpi block text-[11px] text-muted">{q.waiting_calls} waiting{q.waiting_calls ? ` · ${clock(q.longest_wait_seconds)}` : ""}</span>
        </span>
        <ChevronDown className={cx("size-4 text-muted transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="grid gap-3 border-t border-line p-4">
          <div><label className="label" htmlFor={`p-${q.id}`}>IVR prompt</label><textarea id={`p-${q.id}`} rows={2} className="field" value={form.prompt} onChange={(e) => setForm({ ...form, prompt: e.target.value })} /></div>
          <div><label className="label" htmlFor={`s-${q.id}`}>Required skills (comma separated)</label><input id={`s-${q.id}`} className="field" value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor={`sec-${q.id}`}>Answer within (s)</label><input id={`sec-${q.id}`} type="number" min={5} max={600} className="field kpi" value={form.sec} onChange={(e) => setForm({ ...form, sec: Number(e.target.value) })} /></div>
            <div><label className="label" htmlFor={`pct-${q.id}`}>SLA target (%)</label><input id={`pct-${q.id}`} type="number" min={50} max={100} className="field kpi" value={form.pct} onChange={(e) => setForm({ ...form, pct: Number(e.target.value) })} /></div>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-terracotta" checked={form.ai} onChange={(e) => setForm({ ...form, ai: e.target.checked })} />Route to Helios Voice AI first (deflection)</label>
          <Bar value={q.service_level_percent} max={100} tone={meets ? "bg-gridgreen" : "bg-alert"} />
          <button type="button" className="btn btn-primary btn-sm justify-self-start" disabled={!dirty || pending}
            onClick={() => run(() => updateQueue(q.id, { ivr_prompt: form.prompt, skills: form.skills.split(","), sla_target_seconds: form.sec, sla_target_percent: form.pct, ai_deflection_enabled: form.ai }))}>
            {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}Save queue
          </button>
        </div>
      )}
    </li>
  );
}

// ------------------------------------------------------------------ power dialer
function PowerDialer({ campaigns, onNew }: { campaigns: DialerCampaign[]; onNew: () => void }) {
  const { run, busy } = useAction();
  const [last, setLast] = useState<Record<string, string>>({});
  return (
    <section className="card p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-bold text-pine"><PhoneOutgoing className="size-4" />Outbound power dialer</h2>
        <button type="button" className="btn btn-outline btn-sm" onClick={onNew}><Plus className="size-3.5" />Campaign</button>
      </div>
      <ul className="mt-4 grid gap-3">
        {campaigns.map((c) => {
          const running = c.status === "Running";
          return (
            <li key={c.id} className="rounded-lg border border-line p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{c.campaign_name}</p>
                  <p className="text-xs text-muted">{c.target_segment} · caller ID <span className="font-mono">{c.caller_id ?? "default"}</span></p>
                </div>
                <StatusChip value={c.status} />
              </div>
              <div className="mt-3 grid grid-cols-4 gap-2 text-center text-xs">
                {[["Dialed", `${c.dialed}/${c.total_leads}`], ["Connected", c.connected], ["Voicemails", c.voicemail_drops], ["Meetings", c.meetings_booked]].map(([l, v]) => (
                  <div key={l} className="rounded-md bg-alabaster py-2"><p className="kpi text-sm font-semibold">{typeof v === "number" ? num(v) : v}</p><p className="text-muted">{l}</p></div>
                ))}
              </div>
              <Bar value={c.dialed} max={c.total_leads} tone="bg-terracotta" className="mt-3" />
              <details className="mt-3 text-xs">
                <summary className="flex items-center gap-1 font-semibold text-pine"><Voicemail className="size-3.5" />Voicemail drop script</summary>
                <p className="mt-2 rounded-md bg-alabaster p-2.5 leading-relaxed text-muted">{c.voicemail_script}</p>
              </details>
              {last[c.id] && <p className="mt-2 text-xs text-[#047857]" aria-live="polite">Last: {last[c.id]}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {c.status !== "Completed" && (
                  <button type="button" className="btn btn-outline btn-sm" disabled={busy(`st-${c.id}`)} onClick={() => run(() => setCampaignStatus(c.id, running ? "Paused" : "Running"), { key: `st-${c.id}`, success: running ? "Campaign paused." : "Campaign running." })}>
                    {running ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}{running ? "Pause" : c.status === "Draft" ? "Launch" : "Resume"}
                  </button>
                )}
                <button type="button" className="btn btn-primary btn-sm" disabled={!running || busy(`d-${c.id}`)}
                  onClick={() => run(() => dialNextLead(c.id, "dial"), { key: `d-${c.id}`, onOk: (d) => d && setLast((l) => ({ ...l, [c.id]: d.outcome })) })}>
                  {busy(`d-${c.id}`) ? <Loader2 className="size-3.5 animate-spin" /> : <PhoneForwarded className="size-3.5" />}Dial next lead
                </button>
                <button type="button" className="btn btn-outline btn-sm" disabled={!running || busy(`v-${c.id}`)}
                  onClick={() => run(() => dialNextLead(c.id, "voicemail"), { key: `v-${c.id}`, onOk: (d) => d && setLast((l) => ({ ...l, [c.id]: d.outcome })) })}>
                  {busy(`v-${c.id}`) ? <Loader2 className="size-3.5 animate-spin" /> : <Voicemail className="size-3.5" />}One-click voicemail drop
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function CampaignForm({ onDone }: { onDone: () => void }) {
  const { run, pending } = useAction();
  return (
    <form className="grid gap-4" action={async (fd) => { const res = await run(() => createCampaign(fd)); if (res.ok) onDone(); }}>
      <div><label className="label" htmlFor="c-name">Campaign name</label><input id="c-name" name="campaign_name" required className="field" placeholder="e.g. Arizona warehouses over 100,000 sq ft" /></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="c-seg">Target segment</label><input id="c-seg" name="target_segment" required className="field" placeholder="C&I: distribution centers" /></div>
        <div><label className="label" htmlFor="c-leads">Leads</label><input id="c-leads" name="total_leads" type="number" min={1} max={50000} required className="field kpi" defaultValue={150} /></div>
      </div>
      <div><label className="label" htmlFor="c-cid">Caller ID</label><input id="c-cid" name="caller_id" className="field font-mono" placeholder="+1 (480) 555-0100" /></div>
      <div><label className="label" htmlFor="c-vm">Voicemail drop script</label><textarea id="c-vm" name="voicemail_script" rows={4} required minLength={20} className="field" placeholder="Hi, this is SolisGrid One…" /></div>
      <button type="submit" className="btn btn-primary" disabled={pending}>{pending && <Loader2 className="size-4 animate-spin" />}Create campaign</button>
    </form>
  );
}

// ------------------------------------------------------------------ call log
function CallLog({ calls }: { calls: VoiceCall[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <section className="card overflow-hidden">
      <header className="border-b border-line px-5 py-3"><h2 className="font-bold text-pine">Call log · transcripts &amp; AI summaries</h2></header>
      <ul>
        {calls.map((c) => (
          <li key={c.id} className="border-b border-line last:border-0">
            <button type="button" onClick={() => setOpenId(openId === c.id ? null : c.id)} aria-expanded={openId === c.id} className="grid w-full grid-cols-[1fr_auto] items-center gap-3 px-5 py-3 text-left hover:bg-alabaster/60 md:grid-cols-[1.4fr_1fr_1fr_auto_auto]">
              <span className="min-w-0"><span className="block truncate text-sm font-semibold">{c.caller_name ?? "Unknown"} · {c.account_name ?? "—"}</span><span className="block truncate text-xs text-muted">{c.direction} · {c.queue_name}</span></span>
              <span className="hidden text-xs md:block"><StatusChip value={c.disposition} /></span>
              <span className="hidden md:block"><StatusChip value={c.sentiment} /></span>
              <span className="kpi hidden text-xs text-muted md:block">{clock(c.duration_seconds)}</span>
              <span className="text-xs text-muted">{relTime(c.created_at)}</span>
            </button>
            {openId === c.id && (
              <div className="grid gap-3 bg-alabaster/50 px-5 pb-4 md:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold text-muted">AI summary</p>
                  <p className="mt-1 text-sm leading-relaxed">{c.ai_summary ?? "—"}</p>
                  <p className="kpi mt-2 text-[11px] text-muted">{c.call_sid}</p>
                </div>
                <ol className="grid gap-1.5 text-sm">
                  {c.transcript_json.map((l, i) => <li key={i}><span className={cx("mr-1.5 text-xs font-semibold", l.speaker === "Caller" ? "text-[#b45309]" : "text-pine")}>{l.speaker}</span>{l.text}</li>)}
                </ol>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
