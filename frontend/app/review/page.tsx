"use client";

import { useState, useEffect, useRef, type CSSProperties } from "react";
import Sidebar from "@/components/dashboard/Sidebar";
import DashboardHeader from "@/components/dashboard/DashboardHeader";
import ProtectedRoute from "@/components/ProtectedRoute";
import { body, display } from "@/lib/fonts";
import { useAuth } from "@/contexts/AuthContext";

type NeedsReviewItem = {
  id: number;
  job_queue_id: number | null;
  question: string;
  portal_name: string;
  status: string;
  created_at: string;
};

/* Same control-room look as the dashboard: ink background, periwinkle accent, green/amber/rose only for status. */
const PANEL = "panel spot reveal";
const d = (n: number) => ({ "--i": n }) as CSSProperties;
const PORTALS = [
  { dot: "bg-indigo-400", tint: "bg-indigo-400/15 text-indigo-200" },
  { dot: "bg-sky-400", tint: "bg-sky-400/15 text-sky-200" },
  { dot: "bg-emerald-400", tint: "bg-emerald-400/15 text-emerald-200" },
  { dot: "bg-amber-400", tint: "bg-amber-400/15 text-amber-200" },
  { dot: "bg-violet-300", tint: "bg-violet-300/15 text-violet-200" },
  { dot: "bg-rose-400", tint: "bg-rose-400/15 text-rose-200" },
];
const portalStyle = (name: string) => PORTALS[[...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % PORTALS.length];
const QUICK = ["Yes", "No", "Not applicable", "Immediately", "0"];

const TOPICS = [
  { key: "Work authorization", words: ["authorized", "authorised", "visa", "sponsor", "work permit", "citizen", "eligible to work"], dot: "bg-rose-400" },
  { key: "Salary", words: ["salary", "ctc", "compensation", "lpa", "package", "stipend"], dot: "bg-emerald-400" },
  { key: "Notice period", words: ["notice", "join", "start date", "available from", "how soon"], dot: "bg-amber-400" },
  { key: "Experience", words: ["experience", "years", "yoe"], dot: "bg-indigo-400" },
  { key: "Location", words: ["location", "relocate", "city", "remote", "commute", "on-site", "onsite", "hybrid"], dot: "bg-sky-400" },
  { key: "Skills", words: ["skill", "proficien", "familiar", "tools", "technolog", "language", "framework"], dot: "bg-violet-300" },
];
const topicOf = (question: string) => {
  const text = question.toLowerCase();
  return TOPICS.find((topic) => topic.words.some((word) => text.includes(word)))?.key ?? "Other";
};
const topicDot = (key: string) => TOPICS.find((topic) => topic.key === key)?.dot ?? "bg-zinc-400";

type Answered = { id: number; question: string; portal: string; answer: string };

/* Parses "YYYY-MM-DD HH:MM:SS" safely (Safari needs the T) and returns hours waiting, or null. */
function hoursSince(createdAt: string, now: number) {
  if (!now) return null;
  const time = new Date(createdAt.replace(" ", "T")).getTime();
  if (Number.isNaN(time)) return null;
  return Math.max(0, Math.floor((now - time) / 3600000));
}

function ago(hours: number | null) {
  if (hours === null) return "";
  if (hours < 1) return "Asked just now";
  if (hours < 48) return `Asked ${hours}h ago`;
  return `Asked ${Math.floor(hours / 24)}d ago`;
}

const ageTone = (h: number | null) => (h === null ? "text-zinc-500" : h >= 48 ? "text-rose-300" : h >= 24 ? "text-amber-300" : "text-emerald-300");
const ageRail = (h: number | null) => (h === null ? "bg-zinc-500" : h >= 48 ? "bg-rose-400" : h >= 24 ? "bg-amber-400" : "bg-emerald-400");

function useCountUp(target: number, duration = 1100, delay = 250) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const reducedMotionFrame = requestAnimationFrame(() => setCount(target));
      return () => cancelAnimationFrame(reducedMotionFrame);
    }
    let frame = 0;
    const start = performance.now() + delay;
    const tick = (now: number) => {
      const progress = Math.min(Math.max((now - start) / duration, 0), 1);
      setCount(Math.round(target * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration, delay]);
  return count;
}

/* Counts up once when data is ready; afterwards it follows the real value instantly, so answering never makes it flicker. */
function useStableCount(value: number, ready: boolean, delay = 200) {
  const count = useCountUp(ready ? value : 0, 900, delay);
  const [live, setLive] = useState(false);
  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => setLive(true), 1400 + delay);
    return () => window.clearTimeout(timer);
  }, [ready, delay]);
  return live ? value : count;
}

function useSpotlight() {
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.(".spot") as HTMLElement | null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    document.addEventListener("pointermove", move);
    return () => document.removeEventListener("pointermove", move);
  }, []);
}

function useReveal() {
  useEffect(() => {
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    }), { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    const scan = () => document.querySelectorAll(".reveal:not(.in)").forEach((el) => io.observe(el));
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, []);
}

function MiniStat({ label, value, unit, tone, path, ready, index }: { label: string; value: number; unit?: string; tone: string; path: string; ready: boolean; index: number }) {
  const shown = useStableCount(value, ready, 150 + index * 100);
  return (
    <div className="flex items-center gap-3.5 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-4 py-3.5 transition-colors hover:bg-white/[0.06]">
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/[0.06] ${tone}`}>
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
      </span>
      <div>
        <p className={`${display.className} flex items-baseline gap-1.5 text-2xl font-semibold leading-none text-white tabular-nums`}>{shown}{unit && <span className="text-sm font-medium text-zinc-500">{unit}</span>}</p>
        <p className="mt-1 text-xs text-zinc-500">{label}</p>
      </div>
    </div>
  );
}

/* Where a job is in its journey: the glowing dot travels the line, each stage lights up in turn. */
function Pipeline({ asked, waiting, answered }: { asked: number; waiting: number; answered: number }) {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setStage((i) => (i + 1) % 5), 1800);
    return () => window.clearInterval(timer);
  }, []);
  const nodes: Array<{ title: string; text: string; path: string; color: string; value?: number; label?: string }> = [
    { title: "Extension applies", text: "Fills the form on the portal", path: "M13 2 4 14h7l-1 8 9-12h-7l1-8Z", color: "text-indigo-300" },
    { title: "Portal asks", text: "A question it cannot answer", path: "M8 10h8M8 14h5M21 12a9 9 0 0 1-13.4 7.8L3 21l1.3-4.4A9 9 0 1 1 21 12Z", color: "text-sky-300", value: asked, label: "asked this visit" },
    { title: "Needs you", text: "The job pauses until you reply", path: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0", color: "text-amber-300", value: waiting, label: "paused now" },
    { title: "Re-queued", text: "Your answer is saved and reused", path: "M21 12a9 9 0 1 1-3-6.7M21 4v5h-5", color: "text-emerald-300", value: answered, label: "sent back" },
    { title: "Applied", text: "The job continues to the end", path: "m5 12 4 4L19 6", color: "text-emerald-300" },
  ];
  return (
    <section className={`${PANEL} relative overflow-hidden p-6 sm:p-8 lg:col-span-12`} style={d(0)} aria-labelledby="pipe-heading">
      <span aria-hidden="true" className="floaty pointer-events-none absolute -left-16 -top-20 h-56 w-56 rounded-full bg-indigo-500/15 blur-3xl" />
      <div className="relative flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="pipe-heading" className={`${display.className} text-xl font-semibold tracking-tight text-white`}>Where your jobs are right now</h2>
          <p className="mt-1 text-sm text-zinc-400">Every question in your inbox is a job paused in the middle of an application.</p>
        </div>
        <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium ${waiting > 0 ? "bg-amber-400/15 text-amber-300" : "bg-emerald-400/15 text-emerald-300"}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${waiting > 0 ? "warn-dot bg-amber-400" : "live-dot bg-emerald-400"}`} aria-hidden="true" />
          {waiting > 0 ? `${waiting} ${waiting === 1 ? "job" : "jobs"} paused` : "No jobs paused"}
        </span>
      </div>
      <div className="relative mt-9">
        <div aria-hidden="true" className="absolute left-[10%] right-[10%] top-6 hidden h-px bg-white/10 sm:block">
          <span className="packet absolute top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-indigo-300 shadow-[0_0_14px_3px_rgba(129,140,248,0.9)]" />
        </div>
        <ol className="relative grid gap-6 sm:grid-cols-5 sm:gap-2">
          {nodes.map((node, i) => {
            const on = i === stage;
            return (
              <li key={node.title} className="flex items-start gap-4 sm:flex-col sm:items-center sm:text-center">
                <span className={`relative z-[1] grid h-12 w-12 shrink-0 place-items-center rounded-full border transition-all duration-500 ${on ? "scale-110 border-indigo-400/70 bg-[#13162b]" : "border-white/10 bg-[#0e1119]"} ${node.color}`}>
                  {on && <span className="ping-ring absolute inset-0 rounded-full border border-indigo-400/60" aria-hidden="true" />}
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={node.path} /></svg>
                </span>
                <div className="min-w-0 sm:px-1">
                  <p className={`text-sm font-semibold transition-colors duration-500 ${on ? "text-white" : "text-zinc-300"}`}>{node.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">{node.text}</p>
                  {node.value !== undefined ? (
                    <span className="mt-2.5 inline-flex items-baseline gap-1.5 rounded-full bg-white/[0.05] px-3 py-1">
                      <b className={`${display.className} text-base font-semibold tabular-nums ${node.color}`}>{node.value}</b>
                      <span className="text-xs text-zinc-500">{node.label}</span>
                    </span>
                  ) : <p className="mt-2.5 text-xs text-zinc-600">Automatic</p>}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/* How long questions have been waiting, with a one-click jump to the oldest. */
function Urgency({ fresh, aging, overdue, onOldest }: { fresh: number; aging: number; overdue: number; onOldest: () => void }) {
  const total = fresh + aging + overdue;
  const segs = [
    { label: "Under 24 hours", n: fresh, bar: "bg-emerald-400", text: "text-emerald-300" },
    { label: "1 to 2 days", n: aging, bar: "bg-amber-400", text: "text-amber-300" },
    { label: "Over 2 days", n: overdue, bar: "bg-rose-400", text: "text-rose-300" },
  ];
  const headline = total === 0 ? "Nothing is waiting" : overdue > 0 ? `${overdue} waiting over 2 days` : aging > 0 ? `${aging} waiting over a day` : "Everything is fresh";
  return (
    <section className={`${PANEL} flex flex-col p-6 lg:col-span-5`} style={d(1)} aria-labelledby="urgency-heading">
      <h2 id="urgency-heading" className={`${display.className} text-lg font-semibold text-white`}>Urgency</h2>
      <p className="mt-0.5 text-sm text-zinc-500">How long questions have been waiting</p>
      <p className={`${display.className} mt-5 text-2xl font-semibold leading-tight tracking-tight ${overdue > 0 ? "text-rose-300" : aging > 0 ? "text-amber-300" : "text-emerald-300"}`}>{headline}</p>
      <div className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full bg-white/[0.07]" role="img" aria-label={`${fresh} fresh, ${aging} aging, ${overdue} overdue`}>
        {segs.filter((seg) => seg.n > 0).map((seg, i) => <span key={seg.label} className={`bar-x sheen h-full rounded-full ${seg.bar}`} style={{ flexGrow: seg.n, animationDelay: `${0.3 + i * 0.12}s` }} />)}
      </div>
      <ul className="mt-5 space-y-2.5">
        {segs.map((seg) => (
          <li key={seg.label} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex items-center gap-2 text-zinc-300"><span className={`h-1.5 w-1.5 rounded-full ${seg.bar}`} aria-hidden="true" />{seg.label}</span>
            <span className={`${display.className} font-semibold tabular-nums ${seg.n > 0 ? seg.text : "text-zinc-600"}`}>{seg.n}</span>
          </li>
        ))}
      </ul>
      <button type="button" onClick={onOldest} disabled={total === 0} className="sheen mt-auto inline-flex w-fit items-center gap-2 rounded-full bg-indigo-400 px-5 py-2.5 text-sm font-semibold text-zinc-950 outline-none transition hover:bg-indigo-300 focus-visible:ring-4 focus-visible:ring-indigo-400/30 active:scale-95 disabled:opacity-40" style={{ marginTop: "1.5rem" }}>
        Answer oldest first
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
      </button>
    </section>
  );
}

/* Questions grouped by what they are about, found from the question text. */
function Topics({ topics }: { topics: Array<[string, number]> }) {
  const top = Math.max(1, ...topics.map(([, n]) => n));
  return (
    <section className={`${PANEL} p-6 lg:col-span-7`} style={d(2)} aria-labelledby="topics-heading">
      <h2 id="topics-heading" className={`${display.className} text-lg font-semibold text-white`}>What portals are asking about</h2>
      <p className="mt-0.5 text-sm text-zinc-500">Grouped from the question text</p>
      {topics.length === 0 ? (
        <div className="mt-5 grid h-40 place-items-center rounded-2xl border border-dashed border-white/10 text-center text-sm text-zinc-500">Topics will show up here when questions are waiting.</div>
      ) : (
        <>
          <ul className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-2">
            {topics.map(([name, n], i) => (
              <li key={name} className="rise" style={d(i)}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="flex items-center gap-2 text-sm text-zinc-300"><span className={`h-1.5 w-1.5 rounded-full ${topicDot(name)}`} aria-hidden="true" />{name}</span>
                  <span className={`${display.className} text-lg font-semibold tabular-nums text-white`}>{n}</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.07]"><div className={`bar-x sheen h-full rounded-full transition-[width] duration-700 ${topicDot(name)}`} style={{ width: `${Math.max(8, (n / top) * 100)}%`, animationDelay: `${0.3 + i * 0.1}s` }} /></div>
              </li>
            ))}
          </ul>
          <p className="mt-6 rounded-xl bg-white/[0.04] px-4 py-3 text-xs leading-relaxed text-zinc-400">
            <b className="font-semibold text-zinc-200">{topics[0][0]}</b> is the most common. Keep your answer short and exact, the way the portal expects it, and it will be reused for the same question later.
          </p>
        </>
      )}
    </section>
  );
}

/* A live log of what you answered during this visit. */
function Recent({ history }: { history: Answered[] }) {
  return (
    <section className={`${PANEL} p-6 lg:col-span-7`} style={d(2)} aria-labelledby="recent-heading">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="recent-heading" className={`${display.className} text-lg font-semibold text-white`}>Recently answered</h2>
          <p className="mt-0.5 text-sm text-zinc-500">Jobs you sent back to the queue</p>
        </div>
        {history.length > 0 && <span className="rounded-full bg-emerald-400/15 px-2.5 py-1 text-xs font-medium text-emerald-300 tabular-nums">{history.length}</span>}
      </div>
      {history.length === 0 ? (
        <div className="mt-5 flex flex-col items-center rounded-2xl border border-dashed border-white/10 px-4 py-9 text-center">
          <span className="bob relative grid h-11 w-11 place-items-center rounded-full bg-indigo-400/15 text-indigo-300">
            <span className="ping-ring absolute inset-0 rounded-full border border-indigo-400/50" aria-hidden="true" />
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7M21 4v5h-5" /></svg>
          </span>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-zinc-500">Answers you save will appear here, and those jobs go straight back into the queue.</p>
        </div>
      ) : (
        <ul className="mt-4 space-y-2">
          {history.map((item, i) => (
            <li key={item.id} className="rise flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-3" style={d(i)}>
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-400/15 text-emerald-300">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg>
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-zinc-200">{item.question}</p>
                <p className="mt-0.5 truncate text-xs text-zinc-500">{item.portal}, you said <span className="text-zinc-300">{item.answer}</span></p>
              </div>
              <span className="shrink-0 rounded-full bg-emerald-400/15 px-2.5 py-1 text-xs font-medium text-emerald-300">Re-queued</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function ReviewPage() {
  const { token } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [items, setItems] = useState<NeedsReviewItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [leavingId, setLeavingId] = useState<number | null>(null);
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [answered, setAnswered] = useState(0);
  const [history, setHistory] = useState<Answered[]>([]);
  const [now, setNow] = useState(0);
  const answerRef = useRef<HTMLTextAreaElement>(null);
  useSpotlight();
  useReveal();

  const selectedItem = items.find((item) => item.id === selectedId) ?? items[0];
  const index = Math.max(0, items.findIndex((item) => item.id === selectedItem?.id));

  useEffect(() => {
    const frame = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (token) {
      fetchItems();
    }
  }, [token]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function fetchItems() {
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/api_needs_review.php`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setItems(data.data);
        if (data.data.length > 0 && !selectedId) {
          setSelectedId(data.data[0].id);
        }
      }
    } catch (error) {
      console.error("Failed to fetch needs review items:", error);
    } finally {
      setLoading(false);
    }
  }

  async function saveAnswer() {
    if (!selectedItem || !answer.trim()) {
      setNotice("Please enter an answer");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/api_needs_review.php`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ id: selectedItem.id, answer }),
      });
      const data = await res.json();
      if (data.success) {
        const doneId = selectedItem.id;
        setNotice("Answer saved and job re-queued");
        setAnswer("");
        setAnswered((count) => count + 1);
        setHistory((list) => [{ id: doneId, question: selectedItem.question, portal: selectedItem.portal_name, answer: answer.trim() }, ...list].slice(0, 6));
        setLeavingId(doneId);
        setSelectedId(items.find((item) => item.id !== doneId)?.id ?? null);
        window.setTimeout(() => {
          setItems((current) => current.filter((item) => item.id !== doneId));
          setLeavingId(null);
        }, 380);
      } else {
        setNotice(data.error || "Failed to save answer");
      }
    } catch (error) {
      setNotice("Failed to save answer");
    } finally {
      setSaving(false);
    }
  }

  function go(delta: number) {
    if (items.length < 2) return;
    setSelectedId(items[(index + delta + items.length) % items.length].id);
    setAnswer("");
  }

  const portalCounts = Object.entries(items.reduce<Record<string, number>>((acc, item) => { acc[item.portal_name] = (acc[item.portal_name] ?? 0) + 1; return acc; }, {})).sort((a, b) => b[1] - a[1]);
  const topCount = Math.max(1, ...portalCounts.map(([, count]) => count));
  const waitingHours = items.map((item) => hoursSince(item.created_at, now)).filter((hours): hours is number => hours !== null);
  const oldestHours = waitingHours.length ? Math.max(...waitingHours) : 0;
  const oldest = oldestHours >= 48 ? { value: Math.floor(oldestHours / 24), unit: "days" } : { value: oldestHours, unit: "hrs" };
  const total = items.length + answered;
  const cells = Math.min(Math.max(total, 1), 24);
  const lit = total > 0 ? Math.round((answered / total) * cells) : 0;
  const count = useStableCount(items.length, !loading, 250);
  const selectedHours = selectedItem ? hoursSince(selectedItem.created_at, now) : null;
  const selectedPortal = selectedItem ? portalStyle(selectedItem.portal_name) : PORTALS[0];
  const fresh = waitingHours.filter((h) => h < 24).length;
  const aging = waitingHours.filter((h) => h >= 24 && h < 48).length;
  const overdue = waitingHours.filter((h) => h >= 48).length;
  const topicCounts = Object.entries(items.reduce<Record<string, number>>((acc, item) => { const key = topicOf(item.question); acc[key] = (acc[key] ?? 0) + 1; return acc; }, {})).sort((a, b) => b[1] - a[1]);
  const answerOldest = () => {
    if (items.length === 0) return;
    const oldestItem = items.reduce((top, item) => ((hoursSince(item.created_at, now) ?? -1) > (hoursSince(top.created_at, now) ?? -1) ? item : top), items[0]);
    setSelectedId(oldestItem.id);
    setAnswer("");
    window.setTimeout(() => answerRef.current?.focus(), 60);
  };
  const stats = [
    { label: "Portals asking", value: portalCounts.length, tone: "text-sky-400", path: "M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" },
    { label: "Longest wait", value: oldest.value, unit: oldest.unit, tone: "text-rose-400", path: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3 2" },
    { label: "Answered this visit", value: answered, tone: "text-emerald-400", path: "m5 12 4 4L19 6" },
  ];

  return (
    <ProtectedRoute>
      <div className={`${body.className} stage min-h-screen text-zinc-100 lg:pl-[220px]`}>
      <style>{`
        @keyframes rise { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes liveDot { 0%, 100% { opacity: 1; box-shadow: 0 0 0 0 rgba(52,211,153,.6); } 50% { opacity: .6; box-shadow: 0 0 0 6px rgba(52,211,153,0); } }
        @keyframes warnDot { 0%, 100% { opacity: 1; box-shadow: 0 0 0 0 rgba(251,191,36,.6); } 50% { opacity: .6; box-shadow: 0 0 0 6px rgba(251,191,36,0); } }
        @keyframes floaty { 0%, 100% { transform: translate(0, 0); } 50% { transform: translate(-22px, 18px); } }
        @keyframes shimmer { from { background-position: -400px 0; } to { background-position: 400px 0; } }
        @keyframes growX { from { transform: scaleX(0); } to { transform: scaleX(1); } }
        @keyframes sheen { to { transform: translateX(100%); } }
        @keyframes ping { from { transform: scale(1); opacity: .8; } to { transform: scale(2.1); opacity: 0; } }
        @keyframes swap { from { opacity: 0; transform: translateY(12px); filter: blur(4px); } to { opacity: 1; transform: translateY(0); filter: blur(0); } }
        @keyframes bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes dotBounce { 0%, 60%, 100% { transform: translateY(0); opacity: .45; } 30% { transform: translateY(-4px); opacity: 1; } }
        @keyframes cellPop { from { opacity: 0; transform: scale(.4); } }
        @keyframes leave { to { opacity: 0; transform: translateX(28px); } }
        @keyframes travel { 0% { left: 0; opacity: 0; } 8%, 92% { opacity: 1; } 100% { left: 100%; opacity: 0; } }
        .stage { background-color: #07090f; background-image: radial-gradient(900px 420px at 72% -8%, rgba(99,102,241,.16), transparent 70%), radial-gradient(rgba(255,255,255,.045) 1px, transparent 1px); background-size: auto, 24px 24px; }
        .panel { position: relative; border-radius: 22px; border: 1px solid rgba(255,255,255,.07); background: linear-gradient(180deg, rgba(255,255,255,.045), rgba(255,255,255,.015)); }
        .panel::before { content: ""; position: absolute; inset: -1px; border-radius: inherit; padding: 1px; pointer-events: none; opacity: 0; transition: opacity .3s; background: radial-gradient(240px circle at var(--mx, -200px) var(--my, -200px), rgba(129,140,248,.85), transparent 65%); -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude; }
        .panel:hover::before { opacity: 1; }
        .reveal { opacity: 0; transform: translateY(26px) scale(.985); transition: opacity .8s cubic-bezier(.2,.8,.2,1), transform .8s cubic-bezier(.2,.8,.2,1); transition-delay: calc(var(--i, 0) * 80ms); }
        .reveal.in { opacity: 1; transform: none; }
        .reveal:not(.in) :is(.bar-x, .live-dot, .warn-dot, .ping-ring, .cell-pop, .dot, .packet) { animation-play-state: paused; }
        .rise { animation: rise .6s cubic-bezier(.2,.8,.2,1) backwards; animation-delay: calc(var(--i, 0) * 70ms); }
        .live-dot { animation: liveDot 2s ease-in-out infinite; }
        .warn-dot { animation: warnDot 1.6s ease-in-out infinite; }
        .floaty { animation: floaty 12s ease-in-out infinite; }
        .ping-ring { animation: ping 2.4s ease-out infinite; }
        .bob { animation: bob 3s ease-in-out infinite; }
        .swap { animation: swap .5s cubic-bezier(.2,.8,.2,1); }
        .spinner { animation: spin .8s linear infinite; }
        .dot { animation: dotBounce 1.2s ease-in-out infinite; }
        .leaving { animation: leave .38s ease-in forwards; pointer-events: none; }
        .packet { animation: travel 3.6s ease-in-out infinite; }
        .cell-pop { animation: cellPop .5s cubic-bezier(.34,1.56,.64,1) backwards; animation-delay: calc(var(--i, 0) * 40ms); }
        .shimmer { background-image: linear-gradient(90deg, rgba(255,255,255,.04), rgba(255,255,255,.09), rgba(255,255,255,.04)); background-size: 400px 100%; animation: shimmer 1.6s linear infinite; }
        .bar-x { transform-origin: left; animation: growX 1s cubic-bezier(.2,.8,.2,1) backwards; }
        .sheen { position: relative; overflow: hidden; }
        .sheen::after { content: ""; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 30%, rgba(255,255,255,.35) 50%, transparent 70%); transform: translateX(-100%); animation: sheen 3.2s ease-in-out 1.5s infinite; }
        @media (prefers-reduced-motion: reduce) {
          .rise, .live-dot, .warn-dot, .floaty, .ping-ring, .bob, .swap, .spinner, .dot, .leaving, .cell-pop, .shimmer, .bar-x, .packet, .sheen::after { animation: none; }
          .reveal { opacity: 1; transform: none; transition: none; }
        }
      `}</style>

      <Sidebar active="Review Queue" open={menuOpen} onClose={() => setMenuOpen(false)} />
      <DashboardHeader onMenu={() => setMenuOpen(true)} />

      <main className="mx-auto grid max-w-295 gap-4 px-5 py-5 sm:px-8 sm:py-6 lg:grid-cols-12 lg:content-start">
        {/* Hero: how much is waiting, and how far through the queue you are */}
        <section className={`${PANEL} relative overflow-hidden p-6 sm:p-8 lg:col-span-12`} style={d(0)} aria-labelledby="review-heading">
          <span aria-hidden="true" className="floaty pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(99,102,241,0.22),transparent_70%)]" />
          <div className="relative grid items-center gap-8 lg:grid-cols-[1fr_17rem]">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-zinc-300">
                <span className={`h-1.5 w-1.5 rounded-full ${items.length > 0 ? "warn-dot bg-amber-400" : "live-dot bg-emerald-400"}`} aria-hidden="true" />
                Needs Review
              </span>
              <h1 id="review-heading" className={`${display.className} mt-4 text-4xl font-semibold leading-[1.05] tracking-tight text-white sm:text-5xl`}>
                {loading ? "Loading…" : items.length === 0 ? "You're all caught up" : <><span className="tabular-nums">{count}</span> {items.length === 1 ? "question needs" : "questions need"} your answer</>}
              </h1>
              <p className="mt-3 max-w-lg text-[0.95rem] leading-relaxed text-zinc-400">
                Some portals ask things the extension cannot answer on its own. Answer once and the job continues from where it stopped.
              </p>
              <div className="mt-7">
                <div className="flex gap-1" role="img" aria-label={`${answered} of ${total} answered`}>
                  {Array.from({ length: cells }, (_, i) => (
                    <span key={i} className={`cell-pop h-2.5 flex-1 rounded-sm transition-colors duration-500 ${i < lit ? "bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.6)]" : "bg-white/10"}`} style={{ "--i": i } as CSSProperties} />
                  ))}
                </div>
                <p className="mt-2 text-xs text-zinc-500">{answered} answered this visit, {items.length} left</p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
              {stats.map((stat, i) => <MiniStat key={stat.label} {...stat} ready={!loading} index={i} />)}
            </div>
          </div>
        </section>

        {/* Workspace: inbox on the left, conversation-style composer on the right */}
        {!loading && items.length === 0 ? (
          <section className={`${PANEL} relative overflow-hidden px-6 py-14 text-center lg:col-span-12`} style={d(1)} aria-label="Queue is empty">
            <span aria-hidden="true" className="floaty pointer-events-none absolute left-1/2 top-0 h-48 w-48 -translate-x-1/2 rounded-full bg-emerald-500/20 blur-3xl" />
            <div className="relative flex flex-col items-center">
              <span className="bob relative grid h-16 w-16 place-items-center rounded-full bg-emerald-400/15 text-emerald-300">
                <span className="ping-ring absolute inset-0 rounded-full border border-emerald-400/50" aria-hidden="true" />
                <span className="ping-ring absolute inset-0 rounded-full border border-emerald-400/40" style={{ animationDelay: "1.2s" }} aria-hidden="true" />
                <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg>
              </span>
              <h2 className={`${display.className} mt-5 text-2xl font-semibold text-white`}>No questions pending review</h2>
              <p className="mt-2 max-w-sm text-sm leading-relaxed text-zinc-400">{answered > 0 ? `You answered ${answered} ${answered === 1 ? "question" : "questions"} this visit and those jobs are back in the queue.` : "When a portal asks something the extension cannot answer, it will show up here."}</p>
            </div>
          </section>
        ) : (
          <div className="grid items-start gap-4 lg:col-span-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <section className={`${PANEL} overflow-hidden`} style={d(1)} aria-label="Questions awaiting review">
              <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
                <h2 className={`${display.className} text-base font-semibold text-white`}>Inbox</h2>
                <span className="rounded-full bg-white/[0.06] px-2.5 py-1 text-xs font-medium text-zinc-400 tabular-nums">{items.length}</span>
              </div>
              <div className="max-h-[34rem] space-y-1 overflow-y-auto p-2.5">
                {loading && (
                  <>
                    <span className="sr-only">Loading...</span>
                    {Array.from({ length: 4 }, (_, i) => <div key={i} className="shimmer h-[4.5rem] rounded-xl bg-white/[0.02]" aria-hidden="true" />)}
                  </>
                )}
                {!loading && items.map((item, i) => {
                  const active = selectedItem?.id === item.id;
                  const hours = hoursSince(item.created_at, now);
                  const style = portalStyle(item.portal_name);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => { setSelectedId(item.id); setAnswer(""); }}
                      aria-current={active ? "true" : undefined}
                      className={`rise relative flex w-full items-start gap-3 rounded-xl px-3.5 py-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-indigo-400/60 ${active ? "bg-indigo-400/10" : "hover:bg-white/[0.04]"} ${leavingId === item.id ? "leaving" : ""}`}
                      style={d(i % 8)}
                    >
                      <span aria-hidden="true" className={`absolute inset-y-2.5 left-0 w-0.5 rounded-full bg-indigo-400 shadow-[0_0_10px_rgba(129,140,248,0.9)] transition-opacity duration-300 ${active ? "opacity-100" : "opacity-0"}`} />
                      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg text-sm font-semibold ${style.tint}`}>{item.portal_name.slice(0, 1).toUpperCase()}</span>
                      <span className="min-w-0 flex-1">
                        <span className={`line-clamp-2 text-sm font-medium leading-snug ${active ? "text-white" : "text-zinc-300"}`}>{item.question}</span>
                        <span className="mt-1.5 flex items-center gap-2 text-xs">
                          <span className="text-zinc-400">{item.portal_name}</span>
                          {hours !== null && <span className={`flex items-center gap-1.5 ${ageTone(hours)}`}><span className={`h-1 w-1 rounded-full ${ageRail(hours)}`} aria-hidden="true" />{ago(hours).replace("Asked ", "")}</span>}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {loading ? (
              <div className="shimmer h-80 rounded-[22px] bg-white/[0.02]" aria-hidden="true" />
            ) : selectedItem && (
              <section className={`${PANEL} overflow-hidden lg:sticky lg:top-6`} style={d(2)} aria-labelledby="question-title">
                <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-3.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg text-sm font-semibold ${selectedPortal.tint}`}>{selectedItem.portal_name.slice(0, 1).toUpperCase()}</span>
                    <div className="min-w-0">
                      <h2 id="question-title" className={`${display.className} truncate text-sm font-semibold text-white`}>{selectedItem.portal_name}</h2>
                      <p className={`text-xs ${ageTone(selectedHours)}`}>{ago(selectedHours) || "Waiting for you"}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                    <span className="tabular-nums">{index + 1} of {items.length}</span>
                    <button type="button" onClick={() => go(-1)} disabled={items.length < 2} aria-label="Previous question" className="grid h-8 w-8 place-items-center rounded-lg text-zinc-400 outline-none transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:ring-2 focus-visible:ring-indigo-400/60 disabled:opacity-30"><svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg></button>
                    <button type="button" onClick={() => go(1)} disabled={items.length < 2} aria-label="Next question" className="grid h-8 w-8 place-items-center rounded-lg text-zinc-400 outline-none transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:ring-2 focus-visible:ring-indigo-400/60 disabled:opacity-30"><svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg></button>
                  </div>
                </div>

                <div key={selectedItem.id} className="swap p-5 sm:p-6">
                  <div className="flex gap-3">
                    <span className={`mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-semibold ${selectedPortal.tint}`}>{selectedItem.portal_name.slice(0, 1).toUpperCase()}</span>
                    <div className="min-w-0">
                      <div className="rounded-2xl rounded-tl-md border border-white/[0.07] bg-white/[0.05] px-4 py-3.5 text-[0.95rem] leading-relaxed text-zinc-100">{selectedItem.question}</div>
                      <p className="mt-2.5 flex items-center gap-2 text-xs text-zinc-500">
                        <span className="flex gap-1" aria-hidden="true">{[0, 1, 2].map((n) => <span key={n} className="dot h-1.5 w-1.5 rounded-full bg-zinc-400" style={{ animationDelay: `${n * 0.15}s` }} />)}</span>
                        {selectedItem.portal_name} is waiting for your answer
                      </p>
                    </div>
                  </div>

                  <div className="mt-6 rounded-2xl border border-white/10 bg-black/20 p-3 transition-colors focus-within:border-indigo-400/60 focus-within:ring-4 focus-within:ring-indigo-400/10">
                    <label htmlFor="answer-box" className="sr-only">Your answer</label>
                    <textarea
                      id="answer-box"
                      ref={answerRef}
                      value={answer}
                      onChange={(e) => setAnswer(e.target.value)}
                      onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") saveAnswer(); }}
                      rows={4}
                      placeholder="Type your answer here..."
                      className="w-full resize-y bg-transparent px-1.5 py-1 text-sm leading-relaxed text-white outline-none placeholder:text-zinc-600"
                    />
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-white/[0.06] pt-3">
                      <span className="mr-1 text-xs text-zinc-600">Quick reply</span>
                      {QUICK.map((q) => (
                        <button key={q} type="button" onClick={() => { setAnswer(q); answerRef.current?.focus(); }} className="rounded-full border border-white/10 px-3 py-1 text-xs text-zinc-300 outline-none transition-colors hover:border-indigo-400/50 hover:bg-indigo-400/10 hover:text-white focus-visible:ring-2 focus-visible:ring-indigo-400/60">{q}</button>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-zinc-600"><span className="tabular-nums">{answer.trim().length}</span> characters, Ctrl + Enter to send</span>
                    <button
                      type="button"
                      onClick={saveAnswer}
                      disabled={saving}
                      className="sheen inline-flex h-10 items-center gap-2 rounded-full bg-emerald-500 px-5 text-sm font-semibold text-white shadow-[0_0_24px_-4px_rgba(16,185,129,0.7)] outline-none transition hover:bg-emerald-400 focus-visible:ring-4 focus-visible:ring-emerald-400/30 active:scale-95 disabled:opacity-60 disabled:shadow-none"
                    >
                      {saving && <span className="spinner h-3.5 w-3.5 rounded-full border-2 border-white/30 border-t-white" aria-hidden="true" />}
                      {saving ? "Saving..." : "Save & Re-queue Job"}
                    </button>
                  </div>
                </div>
              </section>
            )}
          </div>
        )}

        <Pipeline asked={items.length + answered} waiting={items.length} answered={answered} />
        <Urgency fresh={fresh} aging={aging} overdue={overdue} onOldest={answerOldest} />
        <Topics topics={topicCounts} />

        <section className={`${PANEL} p-6 lg:col-span-5`} style={d(0)} aria-labelledby="portal-heading">
          <h2 id="portal-heading" className={`${display.className} text-lg font-semibold text-white`}>Waiting by portal</h2>
          <p className="mt-0.5 text-sm text-zinc-500">Which portals are asking the most</p>
          {portalCounts.length === 0 ? (
            <p className="mt-6 text-sm text-zinc-500">Nothing is waiting right now.</p>
          ) : (
            <ul className="mt-5 space-y-4">
              {portalCounts.map(([name, n], i) => (
                <li key={name} className="rise" style={d(i)}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="flex items-center gap-2 text-sm text-zinc-300"><span className={`h-1.5 w-1.5 rounded-full ${portalStyle(name).dot}`} aria-hidden="true" />{name}</span>
                    <span className={`${display.className} text-lg font-semibold tabular-nums text-white`}>{n}</span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.07]"><div className={`bar-x sheen h-full rounded-full transition-[width] duration-700 ${portalStyle(name).dot}`} style={{ width: `${Math.max(6, (n / topCount) * 100)}%`, animationDelay: `${0.3 + i * 0.12}s` }} /></div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <Recent history={history} />
      </main>

      {notice && <div role="status" className="swap fixed bottom-5 right-5 z-50 flex max-w-[calc(100vw-2.5rem)] items-center gap-3 rounded-xl border border-white/10 bg-[#0f1422] px-4 py-3 text-sm font-medium text-white shadow-[0_10px_40px_-8px_rgba(99,102,241,0.55)]"><span className="live-dot h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" aria-hidden="true" />{notice}<button type="button" onClick={() => setNotice("")} aria-label="Dismiss notification" className="text-zinc-400 hover:text-white">×</button></div>}
      </div>
    </ProtectedRoute>
  );
}