"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import Link from "next/link";
import Sidebar from "@/components/dashboard/Sidebar";
import DashboardHeader from "@/components/dashboard/DashboardHeader";
import ProtectedRoute from "@/components/ProtectedRoute";
import { body, display } from "@/lib/fonts";
import { EMPTY_DASHBOARD_STATS, useDashboardStats } from "@/lib/hooks/useDashboardStats";

const DAILY_LIMIT = 20;

/* Control-room look: ink background, one periwinkle accent, green/amber only for status. */
const TONES = {
  blue: "text-sky-400",
  green: "text-emerald-400",
  amber: "text-amber-400",
  purple: "text-violet-400",
} as const;

const SOURCE_DOT: Record<string, string> = {
  LinkedIn: "bg-sky-400",
  Naukri: "bg-orange-400",
  Greenhouse: "bg-emerald-400",
  Indeed: "bg-rose-400",
  Apna: "bg-lime-400",
};

const SAMPLE_JOBS = [
  { role: "Frontend Developer", match: 94 },
  { role: "Full Stack Engineer", match: 91 },
  { role: "React Developer", match: 89 },
  { role: "Backend Developer", match: 87 },
  { role: "Software Engineer", match: 84 },
];

const PANEL = "panel spot reveal";
const LINK = "shrink-0 rounded-lg px-2.5 py-1 text-sm font-medium text-indigo-300 outline-none transition-colors hover:bg-white/5 hover:text-white focus-visible:ring-2 focus-visible:ring-indigo-400/50";
const dc = (c: number, r: number) => ({ "--c": c, "--r": r }) as CSSProperties;
const d = (n: number) => ({ "--i": n }) as CSSProperties;
const istDay = (date: Date) => date.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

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

/* Cursor spotlight: a soft accent glow follows the mouse along each panel's border. */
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

/* Sections fade and rise as they scroll into view (and their bars/lines start then, not at page load). */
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

function useInView<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, seen] as const;
}

function Stat({ label, value, index, tone, path }: { label: string; value: number; index: number; tone: keyof typeof TONES; path: string }) {
  const [ref, seen] = useInView<HTMLElement>();
  const count = useCountUp(seen ? value : 0, 900, 120 + index * 90);
  return (
    <article ref={ref} className="group bg-[#0b0f18] p-5 transition-colors hover:bg-[#0f1422]">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-zinc-400">{label}</p>
        <svg viewBox="0 0 24 24" className={`h-[18px] w-[18px] transition-transform duration-300 group-hover:scale-125 ${TONES[tone]}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
      </div>
      <p className={`${display.className} mt-4 text-5xl font-semibold leading-none tracking-tight text-white tabular-nums`}>{count}</p>
    </article>
  );
}

function MatchPill({ value }: { value: number }) {
  const strong = value >= 85;
  return (
    <div className="flex items-center justify-end gap-3">
      <div className="hidden h-1 w-16 overflow-hidden rounded-full bg-white/10 sm:block">
        <div className={`h-full rounded-full ${strong ? "bg-emerald-400" : "bg-amber-400"}`} style={{ width: `${value}%` }} />
      </div>
      <span className={`w-10 text-right text-sm font-semibold tabular-nums ${strong ? "text-emerald-400" : "text-amber-400"}`}>{value}%</span>
    </div>
  );
}

/* The memorable element: the daily quota as a dial of ticks that light up one by one. */
function Hero({ today, week, weekDays, limit, loading }: { today: number; week: number; weekDays: Array<{ key: string; count: number }>; limit: number; loading: boolean }) {
  const [ready, setReady] = useState(false);
  const count = useCountUp(today, 1000, 300);
  const left = Math.max(0, limit - today);
  const done = left === 0 && limit > 0;
  const activeDays = weekDays.filter((day) => day.count > 0).length;
  const maxWeekCount = Math.max(1, ...weekDays.map((day) => day.count));
  const steps = Math.max(1, limit - 1);
  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 250);
    return () => window.clearTimeout(timer);
  }, []);
  const glow = done ? "52,211,153" : "129,140,248";
  return (
    <section className={`${PANEL} p-6 sm:p-8 lg:col-span-8`} style={d(0)} aria-labelledby="hero-heading">
      <div className="grid items-center gap-8 md:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-zinc-300">
            <span className={`live-dot h-1.5 w-1.5 rounded-full ${done ? "bg-amber-400" : "bg-emerald-400"}`} aria-hidden="true" />
            {done ? "Paused until tomorrow" : "Auto-apply is ready"}
          </span>
          <h2 id="hero-heading" className={`${display.className} mt-4 text-4xl font-semibold leading-[1.05] tracking-tight text-white sm:text-5xl`}>
            {loading ? "Loading…" : done ? "Daily limit reached" : `${left} applications left today`}
          </h2>
          <p className="mt-3 max-w-md text-[0.95rem] leading-relaxed text-zinc-400">
            {done ? "The extension continues tomorrow. Your account stays safe." : "Open the extension and press Start to keep going."}
          </p>

          <div className="mt-8 flex items-end justify-between gap-6 border-t border-white/[0.07] pt-5">
            <div>
              <p className={`${display.className} text-3xl font-semibold leading-none text-white tabular-nums`}>{loading ? "—" : week}</p>
              <p className="mt-1.5 text-xs text-zinc-500">this week, {activeDays} active {activeDays === 1 ? "day" : "days"}</p>
            </div>
            <div className="flex h-12 items-end gap-1.5" role="img" aria-label="Application activity for the last 7 days">
              {weekDays.map((day) => {
                const label = new Date(`${day.key}T00:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" });
                return (
                  <div key={day.key} className="flex h-full w-5 flex-col items-center justify-end gap-1" title={`${label}: ${day.count} applications`}>
                    <div className={`bar-y w-full rounded-[3px] ${day.count > 0 ? "bg-indigo-400" : "bg-white/10"}`} style={{ height: `${day.count > 0 ? Math.max(25, (day.count / maxWeekCount) * 100) : 12}%` }} />
                    <span className="text-[0.6rem] text-zinc-600">{label.slice(0, 1)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[300px]" role="img" aria-label={`${today} of ${limit} applications today`}>
          <svg viewBox="0 0 240 136" className="w-full overflow-visible">
            {Array.from({ length: limit }, (_, i) => {
              const lit = ready && i < today;
              return (
                <line
                  key={i}
                  x1="120" y1="14" x2="120" y2="38"
                  transform={`rotate(${(i / steps) * 180 - 90} 120 120)`}
                  strokeWidth="5" strokeLinecap="round"
                  className="transition-all duration-500 motion-reduce:transition-none"
                  style={{ stroke: lit ? `rgb(${glow})` : "rgba(255,255,255,0.1)", filter: lit ? `drop-shadow(0 0 5px rgba(${glow},0.9))` : "none", transitionDelay: lit ? `${i * 50}ms` : "0ms" }}
                />
              );
            })}
          </svg>
          <div className="absolute inset-x-0 bottom-0 text-center">
            <p className={`${display.className} text-6xl font-semibold leading-none tracking-tight text-white tabular-nums`}>{count}</p>
            <p className="mt-1 text-xs text-zinc-500">of {limit} today</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function Funnel({ applied, shortlisted, interviews, loading }: { applied: number; shortlisted: number; interviews: number; loading: boolean }) {
  const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
  const rows = [
    { label: "Applied", value: applied, color: "bg-indigo-400", rate: "" },
    { label: "Shortlisted", value: shortlisted, color: "bg-emerald-400", rate: `${pct(shortlisted, applied)}% of applied` },
    { label: "Interviews", value: interviews, color: "bg-amber-400", rate: `${pct(interviews, shortlisted)}% of shortlisted` },
  ];
  const top = Math.max(1, applied, shortlisted, interviews);
  return (
    <section className={`${PANEL} p-6 lg:col-span-4`} style={d(1)} aria-labelledby="funnel-heading">
      <h2 id="funnel-heading" className={`${display.className} text-lg font-semibold text-white`}>Your funnel</h2>
      <p className="mt-0.5 text-sm text-zinc-500">Last 7 days</p>
      {loading ? <div className="shimmer mt-6 h-40 rounded-xl" aria-hidden="true" /> : (
        <ul className="mt-6 space-y-6">
          {rows.map((row, index) => (
            <li key={row.label}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm text-zinc-300">{row.label}</span>
                <span className={`${display.className} text-2xl font-semibold tabular-nums text-white`}>{row.value}</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.07]"><div className={`bar-x sheen h-full rounded-full ${row.color}`} style={{ width: `${row.value > 0 ? Math.max(5, (row.value / top) * 100) : 0}%`, animationDelay: `${0.4 + index * 0.12}s` }} /></div>
              {row.rate && <p className="mt-1.5 text-xs text-zinc-500">{row.rate}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const dayLabel = (key: string, long = false) =>
  new Date(`${key}T00:00:00+05:30`).toLocaleDateString("en-IN", long ? { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" } : { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

/* Smooth curve through points (Catmull-Rom converted to cubic beziers), kept between lo and hi. */
const smoothPath = (p: number[][], lo: number, hi: number) => {
  if (p.length < 2) return "";
  const clamp = (v: number) => Math.min(hi, Math.max(lo, v));
  let path = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] ?? p[i];
    const p1 = p[i];
    const p2 = p[i + 1];
    const p3 = p[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = clamp(p1[1] + (p2[1] - p0[1]) / 6);
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = clamp(p2[1] - (p3[1] - p1[1]) / 6);
    path += ` C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return path;
};

const PAD = { l: 34, r: 14, t: 18, b: 26 };

/* Live signal chart: a self-drawing glowing line, a travelling light, hover crosshair with tooltip, and a 7/14 day switch. */
function Activity({ days, recent, loading }: { days: Array<{ key: string; count: number }>; recent: Array<{ date: string; count: number }>; loading: boolean }) {
  const [ref, seen] = useInView<HTMLElement>();
  const chartRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [range, setRange] = useState<7 | 14>(14);
  const [hover, setHover] = useState<number | null>(null);

  const shown = days.slice(-range);
  const n = shown.length;
  const total = shown.reduce((sum, day) => sum + day.count, 0);
  const peak = Math.max(0, ...shown.map((day) => day.count));
  const peakAll = Math.max(1, ...days.map((day) => day.count));
  const best = shown.reduce((top, day) => (day.count > top.count ? day : top), { key: "", count: 0 });
  const avg = n ? total / n : 0;
  const yMax = Math.max(4, Math.ceil((peak * 1.1) / 4) * 4);
  const animatedTotal = useCountUp(seen ? total : 0, 900, 120);
  const half = Math.floor(days.length / 2);
  const prevSum = days.slice(0, half).reduce((sum, day) => sum + day.count, 0);
  const lastSum = days.slice(half).reduce((sum, day) => sum + day.count, 0);
  const delta = prevSum > 0 ? Math.round(((lastSum - prevSum) / prevSum) * 100) : lastSum > 0 ? 100 : 0;
  const up = delta >= 0;

  useEffect(() => {
    const el = chartRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [loading, days.length]);

  const iw = Math.max(1, size.w - PAD.l - PAD.r);
  const ih = Math.max(1, size.h - PAD.t - PAD.b);
  const base = PAD.t + ih;
  const xAt = (i: number) => PAD.l + (n > 1 ? (i / (n - 1)) * iw : iw / 2);
  const yAt = (count: number) => PAD.t + ih * (1 - count / yMax);
  const pts = shown.map((day, i) => [xAt(i), yAt(day.count)]);
  const line = smoothPath(pts, PAD.t, base);
  const step = n > 8 ? 3 : 1;

  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const idx = n > 1 ? Math.round(((e.clientX - r.left - PAD.l) / iw) * (n - 1)) : 0;
    setHover(Math.min(n - 1, Math.max(0, idx)));
  };

  return (
    <section ref={ref} className={`${PANEL} relative overflow-hidden p-6 lg:col-span-8`} style={d(3)} aria-labelledby="chart-heading">
      <span aria-hidden="true" className="floaty pointer-events-none absolute -left-24 top-16 h-56 w-56 rounded-full bg-indigo-500/15 blur-3xl" />
      <span aria-hidden="true" className="floaty pointer-events-none absolute -bottom-20 -right-16 h-56 w-56 rounded-full bg-fuchsia-500/10 blur-3xl" style={{ animationDelay: "-6s" }} />
      <div className="relative">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 id="chart-heading" className={`${display.className} text-lg font-semibold text-white`}>Activity</h2>
              {!loading && days.length > 0 && (
                <span className={`trend-chip inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${up ? "bg-emerald-400/15 text-emerald-300" : "bg-rose-400/15 text-rose-300"}`} title="Last 7 days compared with the 7 days before">
                  <svg viewBox="0 0 24 24" className={`h-3 w-3 ${up ? "" : "rotate-180"}`} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
                  {up ? "+" : "-"}{Math.abs(delta)}% vs prev 7d
                </span>
              )}
            </div>
            <p className="mt-0.5 text-sm text-zinc-500">Applications per day</p>
          </div>
          <div className="flex items-center gap-1 rounded-full bg-white/[0.06] p-0.5" role="group" aria-label="Date range">
            {([7, 14] as const).map((r) => (
              <button key={r} type="button" onClick={() => { setRange(r); setHover(null); }} aria-pressed={range === r} className={`rounded-full px-3 py-1 text-xs font-semibold outline-none transition-all duration-300 focus-visible:ring-2 focus-visible:ring-indigo-400 ${range === r ? "bg-indigo-400 text-zinc-950 shadow-[0_0_16px_-2px_rgba(129,140,248,0.9)]" : "text-zinc-400 hover:text-white"}`}>{r} days</button>
            ))}
          </div>
        </div>

        {loading ? <div className="shimmer mt-5 h-60 rounded-xl" aria-hidden="true" /> : n === 0 ? <p className="mt-5 grid h-60 place-items-center text-sm text-zinc-500">No activity yet. Start the extension to see your first applications here.</p> : (
          <>
            <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
              <div className="flex items-baseline gap-3">
                <p className={`${display.className} text-5xl font-semibold leading-none tracking-tight text-white tabular-nums`}>{animatedTotal}</p>
                <p className="text-sm leading-snug text-zinc-500">applications<br />in {range} days</p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-zinc-400">Average <b className="text-white tabular-nums">{avg.toFixed(1)}</b>/day</span>
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-zinc-400">Best <b className="text-white tabular-nums">{best.count}</b>{best.count > 0 ? ` on ${dayLabel(best.key)}` : ""}</span>
              </div>
            </div>

            <div ref={chartRef} className="relative mt-4 h-60 touch-pan-y" role="img" aria-label={`Applications per day, last ${range} days`} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
              {size.w > 0 && (
                <svg width={size.w} height={size.h} className="absolute inset-0 overflow-visible" aria-hidden="true">
                  <defs>
                    <linearGradient id="actArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="rgba(139,92,246,0.5)" /><stop offset="100%" stopColor="rgba(139,92,246,0)" /></linearGradient>
                    <linearGradient id="actLine" gradientUnits="userSpaceOnUse" x1={PAD.l} y1="0" x2={size.w - PAD.r} y2="0"><stop offset="0%" stopColor="#818cf8" /><stop offset="55%" stopColor="#c4b5fd" /><stop offset="100%" stopColor="#f0abfc" /></linearGradient>
                  </defs>

                  {[0, 0.5, 1].map((f) => {
                    const y = PAD.t + ih * (1 - f);
                    return (
                      <g key={f}>
                        <line x1={PAD.l} x2={size.w - PAD.r} y1={y} y2={y} stroke="rgba(255,255,255,0.07)" strokeDasharray={f === 0 ? undefined : "3 5"} />
                        <text x={PAD.l - 10} y={y + 3.5} textAnchor="end" fontSize="10" fill="#71717a">{Math.round(yMax * f)}</text>
                      </g>
                    );
                  })}

                  {hover !== null && n > 1 && <rect x={xAt(hover) - iw / (n - 1) / 2} y={PAD.t} width={iw / (n - 1)} height={ih} rx="6" fill="rgba(255,255,255,0.045)" />}

                  <g key={range}>
                    {shown.map((day, i) => day.count > 0 && (
                      <rect key={`stem-${day.key}`} x={pts[i][0] - 0.75} y={pts[i][1]} width="1.5" height={Math.max(0, base - pts[i][1])} rx="0.75" fill="rgba(167,139,250,0.3)" className="stem" style={{ animationDelay: `${0.5 + i * 0.05}s` }} />
                    ))}
                    <path d={`${line} L${pts[n - 1][0].toFixed(1)} ${base} L${pts[0][0].toFixed(1)} ${base} Z`} fill="url(#actArea)" className="area-in" />
                    <path d={line} pathLength={1000} fill="none" stroke="url(#actLine)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" className="draw-line" style={{ filter: "drop-shadow(0 0 7px rgba(167,139,250,0.9))" }} />
                    <path d={line} pathLength={1000} fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="30 970" className="comet" style={{ filter: "drop-shadow(0 0 9px rgba(255,255,255,1))" }} />
                    {shown.map((day, i) => {
                      const last = i === n - 1;
                      return (
                        <g key={`dot-${day.key}`}>
                          <circle cx={pts[i][0]} cy={pts[i][1]} r={last ? 5 : day.count > 0 ? 3.5 : 2} fill={day.count > 0 ? "#fff" : "rgba(255,255,255,0.25)"} className="dot-in" style={{ transformBox: "fill-box", transformOrigin: "center", animationDelay: `${1.0 + i * 0.05}s`, filter: day.count > 0 ? "drop-shadow(0 0 6px rgba(196,181,253,1))" : "none" }} />
                          {last && <circle cx={pts[i][0]} cy={pts[i][1]} r="5" fill="none" stroke="#ddd6fe" strokeWidth="1.4" className="dot-ping" style={{ transformBox: "fill-box", transformOrigin: "center" }} />}
                          {last && <circle cx={pts[i][0]} cy={pts[i][1]} r="5" fill="none" stroke="#c4b5fd" strokeWidth="1" className="dot-ping" style={{ transformBox: "fill-box", transformOrigin: "center", animationDelay: "2.6s" }} />}
                        </g>
                      );
                    })}
                  </g>

                  {shown.map((day, i) => (n - 1 - i) % step === 0 && (
                    <text key={`x-${day.key}`} x={xAt(i)} y={size.h - 6} textAnchor="middle" fontSize="10" fill={hover === i ? "#e4e4e7" : "#71717a"}>{dayLabel(day.key)}</text>
                  ))}

                  {hover !== null && (
                    <g>
                      <line x1={xAt(hover)} x2={xAt(hover)} y1={PAD.t} y2={base} stroke="rgba(196,181,253,0.55)" strokeDasharray="3 4" />
                      <circle cx={pts[hover][0]} cy={pts[hover][1]} r="9" fill="rgba(196,181,253,0.25)" />
                      <circle cx={pts[hover][0]} cy={pts[hover][1]} r="4.5" fill="#fff" />
                    </g>
                  )}
                </svg>
              )}

              {size.w > 0 && hover === null && (
                <div className="bubble pointer-events-none absolute z-10 whitespace-nowrap rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-zinc-900 shadow-[0_0_24px_-2px_rgba(167,139,250,0.9)]" style={{ left: pts[n - 1][0], top: pts[n - 1][1] - 42 }}>
                  Today {shown[n - 1].count}
                  <span className="absolute left-1/2 top-full -ml-1 h-2 w-2 -translate-y-1 rotate-45 bg-white" />
                </div>
              )}

              {size.w > 0 && hover !== null && (() => {
                const p = pts[hover];
                const diff = shown[hover].count - avg;
                const below = p[1] < 84;
                return (
                  <div className="pointer-events-none absolute z-20 w-40 -translate-x-1/2 rounded-xl border border-white/10 bg-zinc-900/95 px-3 py-2 shadow-[0_10px_34px_-6px_rgba(99,102,241,0.65)] backdrop-blur" style={{ left: Math.min(size.w - 82, Math.max(82, p[0])), top: below ? p[1] + 18 : p[1] - 80 }}>
                    <p className="text-xs text-zinc-400">{dayLabel(shown[hover].key, true)}</p>
                    <p className="mt-0.5 flex items-baseline gap-1.5"><span className={`${display.className} text-xl font-semibold tabular-nums text-white`}>{shown[hover].count}</span><span className="text-xs text-zinc-500">applications</span></p>
                    <p className={`mt-0.5 text-xs font-medium ${diff >= 0 ? "text-emerald-300" : "text-rose-300"}`}>{diff >= 0 ? "+" : "-"}{Math.abs(diff).toFixed(1)} vs average</p>
                  </div>
                );
              })()}
            </div>

            <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/[0.07] pt-4">
              {recent.map((daily, i) => (
                <div key={daily.date} className="mini-card rounded-xl bg-white/[0.04] px-3 py-2.5 transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/[0.08]" style={d(i)}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-zinc-400">{i === 0 ? "Today" : i === 1 ? "Yesterday" : dayLabel(daily.date)}</p>
                    {i < 2 && <p className="text-xs text-zinc-600">{dayLabel(daily.date)}</p>}
                  </div>
                  <p className={`${display.className} mt-0.5 text-lg font-semibold text-white tabular-nums`}>{daily.count}</p>
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/10"><div className="bar-x sheen h-full rounded-full bg-gradient-to-r from-indigo-400 to-fuchsia-300" style={{ width: `${daily.count > 0 ? Math.max(6, (daily.count / peakAll) * 100) : 0}%`, animationDelay: `${0.8 + i * 0.12}s` }} /></div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

/* Next-step journey: Match, Apply, Interview. Each step lights up from real data, so it is never an empty box. */
function Journey({ matched, matchCount, applied, interviews }: { matched: boolean; matchCount: number; applied: number; interviews: number }) {
  const steps = [
    { label: "Get matched", hint: matched ? `${matchCount} ${matchCount === 1 ? "job fits" : "jobs fit"} your profile` : "We scan job boards for you", done: matched },
    { label: "Apply", hint: applied > 0 ? `${applied} sent this week` : "The extension applies for you", done: applied > 0 },
    { label: "Get interviews", hint: interviews > 0 ? `${interviews} on your calendar` : "Shortlists turn into interviews", done: interviews > 0 },
  ];
  const current = steps.findIndex((step) => !step.done);
  return (
    <ol className="w-full">
      {steps.map((step, i) => {
        const isCurrent = i === current;
        return (
          <li key={step.label} className="rise relative flex gap-3.5 pb-6 last:pb-0" style={d(i)}>
            {i < steps.length - 1 && (
              <span className="absolute left-[15px] top-8 h-[calc(100%-2rem)] w-px bg-white/10" aria-hidden="true">
                {step.done && <span className="bar-y block h-full w-full bg-emerald-400/70" style={{ transformOrigin: "top", animationDelay: `${0.5 + i * 0.3}s` }} />}
              </span>
            )}
            <span className={`relative z-[1] grid h-8 w-8 shrink-0 place-items-center rounded-full border text-xs font-semibold ${step.done ? "border-emerald-400/40 bg-emerald-400/15 text-emerald-300" : isCurrent ? "border-indigo-400/60 bg-indigo-400/15 text-indigo-200" : "border-white/10 bg-white/[0.04] text-zinc-500"}`}>
              {isCurrent && <span className="ping-ring absolute inset-0 rounded-full border border-indigo-400/60" aria-hidden="true" />}
              {step.done ? <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg> : i + 1}
            </span>
            <div className="min-w-0 pt-0.5">
              <p className={`flex flex-wrap items-center gap-2 text-sm font-semibold ${step.done || isCurrent ? "text-white" : "text-zinc-500"}`}>
                {step.label}
                {isCurrent && <span className="rounded-full bg-indigo-400/20 px-2 py-0.5 text-[0.65rem] font-medium text-indigo-200">You are here</span>}
              </p>
              <p className="mt-0.5 text-xs text-zinc-500">{step.hint}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function NextAction({ waitingApproval, followUps, topMatches, applied, interviews, loading }: {
  waitingApproval: number;
  followUps: Array<{ id: number; role: string; company: string; source: string; days_since_applied: number }>;
  topMatches: Array<{ id: number; role: string; company: string; source: string; match: number }>;
  applied: number;
  interviews: number;
  loading: boolean;
}) {
  const action = waitingApproval > 0
    ? { title: `Review ${waitingApproval === 1 ? "your pending application" : `${waitingApproval} pending applications`}`, description: "Check the details and approve applications that are ready to move forward.", href: "/review", label: "Review applications", warn: true }
    : followUps.length > 0
      ? { title: "Follow up on an application", description: `${followUps[0].company} has been waiting for a response for ${followUps[0].days_since_applied} days.`, href: "/applications", label: "View applications", warn: false }
      : topMatches.length > 0
        ? { title: "Explore your strongest job matches", description: `${topMatches[0].role} at ${topMatches[0].company} is one of your top profile matches.`, href: "/jobs", label: "Browse matched jobs", warn: false }
        : { title: "Find jobs that fit your profile", description: "Explore current openings and discover your next opportunity.", href: "/jobs", label: "Browse jobs", warn: false };
  return (
    <section className={`${PANEL} relative overflow-hidden p-6 lg:col-span-4`} style={d(4)} aria-labelledby="next-action-heading">
      <span aria-hidden="true" className={`floaty pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full blur-3xl ${action.warn ? "bg-amber-500/25" : "bg-indigo-500/30"}`} />
      <span aria-hidden="true" className={`floaty pointer-events-none absolute -bottom-20 -left-16 h-44 w-44 rounded-full blur-3xl ${action.warn ? "bg-orange-500/15" : "bg-violet-500/20"}`} style={{ animationDelay: "-6s" }} />
      <div className="relative flex h-full flex-col">
        <p className={`text-sm font-medium ${action.warn ? "text-amber-300" : "text-indigo-300"}`}>{loading ? "Your dashboard" : action.warn ? "Needs your attention" : "Next step"}</p>
        <h2 id="next-action-heading" className={`${display.className} mt-2 text-2xl font-semibold leading-snug tracking-tight text-white`}>{loading ? "Finding your next step…" : action.title}</h2>
        <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">{loading ? "Loading your latest application insights." : action.description}</p>
        {!loading && (action.warn ? (
          <div className="my-6 flex flex-1 items-center justify-center" aria-hidden="true">
            <span className="relative grid h-20 w-20 place-items-center rounded-full bg-amber-400/15 text-amber-300">
              <span className="ping-ring absolute inset-0 rounded-full border border-amber-400/60" />
              <span className="ping-ring absolute inset-0 rounded-full border border-amber-400/40" style={{ animationDelay: "1.2s" }} />
              <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3 2" /></svg>
            </span>
          </div>
        ) : (
          <div className="my-6 flex flex-1 items-center">
            <Journey matched={topMatches.length > 0} matchCount={topMatches.length} applied={applied} interviews={interviews} />
          </div>
        ))}
        {!loading && (
          <Link href={action.href} className="group mt-auto inline-flex w-fit items-center gap-2 text-sm font-semibold text-white outline-none">
            <span className="sheen sheen-dark rounded-full bg-white px-5 py-2.5 text-zinc-900 shadow-[0_0_30px_-4px_rgba(129,140,248,0.7)] transition-transform duration-300 group-hover:scale-105 group-active:scale-95 group-focus-visible:ring-2 group-focus-visible:ring-indigo-400">{action.label}</span>
            <svg viewBox="0 0 24 24" className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          </Link>
        )}
      </div>
    </section>
  );
}

/* Auto-rotating insights: a new fact about your week every few seconds. Pauses on hover. */
function Insights({ items, loading }: { items: Array<{ title: string; text: string }>; loading: boolean }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || items.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setIndex((i) => i + 1), 4500);
    return () => window.clearInterval(timer);
  }, [paused, items.length, index]);
  const active = items.length > 0 ? items[index % items.length] : null;
  return (
    <section className={`${PANEL} flex flex-col p-6 lg:col-span-4`} style={d(3)} aria-label="Insights" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="flex items-center gap-2 text-sm font-medium text-indigo-300">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" /></svg>
        Insights
      </div>
      <div className="mt-4 min-h-[8.5rem] flex-1" aria-live="polite">
        {loading || !active ? <div className="shimmer h-24 rounded-xl" aria-hidden="true" /> : (
          <div key={index % items.length} className="swap">
            <p className="text-sm text-zinc-500">{active.title}</p>
            <p className={`${display.className} mt-1.5 text-xl font-semibold leading-snug tracking-tight text-white`}>{active.text}</p>
          </div>
        )}
      </div>
      {items.length > 1 && (
        <div className="mt-4 flex items-center gap-2">
          {items.map((item, i) => {
            const on = i === index % items.length;
            return (
              <button key={item.title} type="button" onClick={() => setIndex(i)} aria-label={`Show insight: ${item.title}`} className="group relative h-1.5 flex-1 overflow-hidden rounded-full bg-white/10 outline-none focus-visible:ring-2 focus-visible:ring-indigo-400">
                {on && <span key={index} className={`prog absolute inset-y-0 left-0 w-full rounded-full bg-indigo-400 ${paused ? "prog-paused" : ""}`} />}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

/* Two rows of matched jobs drifting in opposite directions. Pauses on hover. */
function MatchTicker({ matches, loading }: { matches: Array<{ id: number; role: string; company: string; source: string; match: number }>; loading: boolean }) {
  const base = matches.length > 0 ? Array.from({ length: Math.max(1, Math.ceil(6 / matches.length)) }, () => matches).flat() : [];
  const rows = [base, [...base].reverse()];
  return (
    <section className={`${PANEL} min-w-0 overflow-hidden py-6 lg:col-span-8`} style={d(3)} aria-label="Matching jobs">
      <div className="flex items-center justify-between gap-3 px-6">
        <div className="flex items-center gap-2.5">
          <span className="live-dot h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
          <h2 className={`${display.className} text-lg font-semibold text-white`}>Jobs matching you now</h2>
        </div>
        <Link href="/jobs" className={LINK}>Browse jobs</Link>
      </div>
      {loading ? <div className="shimmer mx-6 mt-5 h-28 rounded-xl" aria-hidden="true" /> : base.length === 0 ? (
        <div className="mt-4 space-y-3">
          <p className="px-6 text-sm text-zinc-500">Sample preview of how matches will look. Real matches replace these as they are found.</p>
          <div className="marquee" aria-hidden="true">
            <div className="marquee-track">
              {Array.from({ length: 3 }, () => SAMPLE_JOBS).flat().map((job, i) => (
                <div key={i} className="flex shrink-0 items-center gap-3 rounded-2xl border border-dashed border-white/10 bg-white/[0.03] py-2.5 pl-2.5 pr-4">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-indigo-400/15 text-indigo-300">
                    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8ZM9 6V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V6M3 13h18" /></svg>
                  </span>
                  <span className="min-w-0">
                    <span className="block max-w-48 truncate text-sm font-medium text-zinc-300">{job.role}</span>
                    <span className="block text-xs text-zinc-600">Sample company</span>
                  </span>
                  <span className="flex flex-col items-end">
                    <span className="text-sm font-semibold tabular-nums text-emerald-400/70">{job.match}%</span>
                    <span className="text-[0.65rem] text-zinc-600">sample</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="marquee" aria-hidden="true">
            <div className="marquee-track marquee-rev">
              {Array.from({ length: 4 }, () => Object.keys(SOURCE_DOT)).flat().map((name, i) => (
                <span key={i} className="inline-flex shrink-0 items-center gap-2.5 rounded-full border border-white/[0.07] bg-white/[0.04] px-4 py-2 text-sm text-zinc-300">
                  <span className={`h-1.5 w-1.5 animate-pulse rounded-full ${SOURCE_DOT[name]}`} />
                  Scanning {name}
                </span>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          {rows.map((row, r) => (
            <div key={r} className="marquee">
              <div className={`marquee-track ${r === 1 ? "marquee-rev" : ""}`}>
                {[...row, ...row].map((m, i) => (
                  <Link key={`${m.id}-${i}`} href="/jobs" tabIndex={i >= row.length ? -1 : 0} aria-hidden={i >= row.length} className="flex shrink-0 items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.04] py-2.5 pl-2.5 pr-4 outline-none transition-colors hover:border-indigo-400/40 hover:bg-white/[0.08] focus-visible:ring-2 focus-visible:ring-indigo-400">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-indigo-400/15 text-sm font-semibold text-indigo-200">{m.company.slice(0, 1).toUpperCase()}</span>
                    <span className="min-w-0">
                      <span className="block max-w-48 truncate text-sm font-medium text-white">{m.role}</span>
                      <span className="block max-w-48 truncate text-xs text-zinc-500">{m.company}</span>
                    </span>
                    <span className={`text-sm font-semibold tabular-nums ${Number(m.match) >= 85 ? "text-emerald-400" : "text-amber-400"}`}>{Number(m.match)}%</span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

const HOW_STEPS = [
  { title: "Set up your profile", text: "Add your skills, roles and preferences once." },
  { title: "Jobs are matched for you", text: "Listings from LinkedIn, Naukri, Indeed and more are scored against your profile." },
  { title: "The extension applies", text: "A browser extension fills and submits applications, up to a safe daily limit." },
  { title: "You stay in control", text: "Review and approve applications before they go out." },
  { title: "Track every result", text: "See what got shortlisted and where interviews are coming." },
];

const STAGE_ROW = "flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.04] px-3.5 py-3";

function HowStage({ step }: { step: number }) {
  if (step === 0) {
    return (
      <div>
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-indigo-400/20 text-lg font-semibold text-indigo-200">A</span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-white">Your profile</p>
            <div className="mt-2 flex items-center gap-2">
              <span className="h-1 flex-1 overflow-hidden rounded-full bg-white/10"><span className="bar-x sheen block h-full w-full rounded-full bg-emerald-400" style={{ animationDuration: "2.4s" }} /></span>
              <span className="text-xs text-emerald-300">Complete</span>
            </div>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          {["React", "Node.js", "TypeScript", "Frontend roles", "Remote", "Fresher"].map((chip, i) => (
            <span key={chip} className="pop-in rounded-full border border-indigo-400/30 bg-indigo-400/10 px-3 py-1.5 text-sm text-indigo-200" style={{ animationDelay: `${0.3 + i * 0.2}s` }}>{chip}</span>
          ))}
        </div>
        <p className="mt-5 text-sm text-zinc-500">You do this once. Everything after it runs on its own.</p>
      </div>
    );
  }
  if (step === 1) {
    const jobs: Array<[string, string, number]> = [["Frontend Developer", "LinkedIn", 94], ["React Developer", "Naukri", 91], ["Full Stack Engineer", "Indeed", 88], ["Software Engineer", "Apna", 81]];
    return (
      <div className="relative">
        <ul className="space-y-2.5">
          {jobs.map(([role, source, match], i) => (
            <li key={role} className={`${STAGE_ROW} rise`} style={d(i)}>
              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${SOURCE_DOT[source]}`} aria-hidden="true" />
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-white">{role}</span><span className="block text-xs text-zinc-500">{source}</span></span>
              <span className="hidden h-1 w-20 overflow-hidden rounded-full bg-white/10 sm:block"><span className="bar-x sheen block h-full rounded-full bg-emerald-400" style={{ width: `${match}%`, animationDelay: `${0.3 + i * 0.15}s` }} /></span>
              <span className="w-10 text-right text-sm font-semibold tabular-nums text-emerald-400">{match}%</span>
            </li>
          ))}
        </ul>
        <span className="scanline" aria-hidden="true" />
      </div>
    );
  }
  if (step === 2) {
    return (
      <div>
        <div className={`${STAGE_ROW} justify-between`}>
          <span className="flex items-center gap-2 text-sm text-white"><span className="live-dot h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />Applying to Frontend Developer</span>
          <span className="text-xs text-zinc-500">Sample company</span>
        </div>
        <div className="mt-3 space-y-3 rounded-xl border border-white/[0.07] bg-white/[0.03] p-4">
          {[["Name", "w-32"], ["Email", "w-44"], ["Resume", "w-36"]].map(([label, w], i) => (
            <div key={label} className="flex items-center gap-3">
              <span className="w-14 text-xs text-zinc-500">{label}</span>
              <span className="flex-1 rounded-md bg-black/30 px-2.5 py-1.5"><span className={`typing block h-2 rounded bg-zinc-400/60 ${w}`} style={{ animationDelay: `${0.3 + i * 0.9}s` }} /></span>
            </div>
          ))}
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-zinc-500">Daily limit 20</span>
            <span className="relative">
              <span className="rounded-full bg-indigo-400 px-4 py-1.5 text-xs font-semibold text-zinc-950">Submit</span>
              <span className="done-badge absolute -right-3 -top-3 grid h-6 w-6 place-items-center rounded-full bg-emerald-400 text-zinc-950"><svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg></span>
            </span>
          </div>
        </div>
        <p className="mt-4 text-sm text-zinc-500">The extension fills the form and submits, up to your daily limit.</p>
      </div>
    );
  }
  if (step === 3) {
    return (
      <div>
        <div className="rounded-xl border border-white/[0.07] bg-white/[0.04] p-4">
          <div className="flex items-start justify-between gap-3">
            <div><p className="text-sm font-semibold text-white">Backend Developer</p><p className="text-xs text-zinc-500">Sample company, Remote</p></div>
            <span className="text-sm font-semibold text-emerald-400">87%</span>
          </div>
          <div className="mt-3 space-y-2"><span className="block h-2 w-full rounded bg-white/10" /><span className="block h-2 w-4/5 rounded bg-white/10" /></div>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <span className="rounded-full border border-white/15 px-5 py-2 text-sm text-zinc-300">Skip</span>
          <span className="relative inline-grid">
            <span className="label-a col-start-1 row-start-1 rounded-full bg-white px-5 py-2 text-sm font-semibold text-zinc-900">Approve</span>
            <span className="label-b col-start-1 row-start-1 rounded-full bg-emerald-400 px-5 py-2 text-sm font-semibold text-zinc-950">Approved</span>
            <svg viewBox="0 0 24 24" className="cursor-anim pointer-events-none absolute left-10 top-4 h-6 w-6 drop-shadow-lg" aria-hidden="true"><path d="M5 3l14 7-6 2-2 6L5 3Z" fill="#fff" stroke="#18181b" strokeWidth="1.5" strokeLinejoin="round" /></svg>
          </span>
        </div>
        <p className="mt-4 text-sm text-zinc-500">Nothing is sent until you say so.</p>
      </div>
    );
  }
  const funnel: Array<[string, number, number, string]> = [["Applied", 24, 100, "bg-indigo-400"], ["Shortlisted", 6, 40, "bg-emerald-400"], ["Interviews", 2, 18, "bg-amber-400"]];
  return (
    <div>
      <ul className="space-y-4">
        {funnel.map(([label, value, width, color], i) => (
          <li key={label}>
            <div className="flex items-baseline justify-between"><span className="text-sm text-zinc-300">{label}</span><span className="text-lg font-semibold tabular-nums text-white">{value}</span></div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10"><div className={`bar-x sheen h-full rounded-full ${color}`} style={{ width: `${width}%`, animationDelay: `${0.2 + i * 0.2}s` }} /></div>
          </li>
        ))}
      </ul>
      <span className="pop-in mt-5 inline-flex items-center gap-2 rounded-full bg-emerald-400/15 px-3.5 py-1.5 text-sm font-medium text-emerald-300" style={{ animationDelay: "1.4s" }}>Interview scheduled</span>
    </div>
  );
}

/* Auto-playing product walkthrough so a first-time viewer understands the app in seconds. */
function HowItWorks() {
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setStep((i) => (i + 1) % HOW_STEPS.length), 4500);
    return () => window.clearInterval(timer);
  }, [paused, step]);
  return (
    <section className={`${PANEL} p-6 sm:p-8 lg:col-span-12`} style={d(1)} aria-labelledby="how-heading" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <h2 id="how-heading" className={`${display.className} text-2xl font-semibold tracking-tight text-white`}>How it works</h2>
      <p className="mt-1 max-w-xl text-sm text-zinc-400">From profile to interview, automatically. This is what happens behind every number on this dashboard.</p>
      <div className="mt-6 grid gap-6 md:grid-cols-[minmax(0,320px)_1fr]">
        <ol className="space-y-1.5">
          {HOW_STEPS.map((item, i) => {
            const on = i === step;
            return (
              <li key={item.title}>
                <button type="button" onClick={() => setStep(i)} aria-current={on ? "step" : undefined} className={`relative w-full overflow-hidden rounded-xl px-3.5 py-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-indigo-400 ${on ? "bg-white/[0.06]" : "hover:bg-white/[0.03]"}`}>
                  <span className="flex items-center gap-3">
                    <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-semibold transition-colors ${on ? "bg-indigo-400 text-zinc-950" : i < step ? "bg-emerald-400/20 text-emerald-300" : "bg-white/10 text-zinc-400"}`}>{i + 1}</span>
                    <span className={`text-sm font-semibold transition-colors ${on ? "text-white" : "text-zinc-400"}`}>{item.title}</span>
                  </span>
                  {on && <span className="mt-1.5 block pl-9 text-sm leading-relaxed text-zinc-400">{item.text}</span>}
                  {on && <span key={step} className={`prog absolute inset-x-0 bottom-0 h-0.5 bg-indigo-400 ${paused ? "prog-paused" : ""}`} />}
                </button>
              </li>
            );
          })}
        </ol>
        <div className="relative min-h-[17rem] overflow-hidden rounded-2xl border border-white/[0.07] bg-black/25 p-5 sm:p-6" aria-live="polite">
          <span className="absolute right-4 top-4 rounded-full bg-white/[0.06] px-2.5 py-1 text-xs text-zinc-500">Demo</span>
          <div key={step} className="swap"><HowStage step={step} /></div>
        </div>
      </div>
    </section>
  );
}

/* Streak and a 12-week heatmap: cells pop in diagonally when scrolled into view. */
function Consistency({ heat, streak, longest, week, capacity, limit, loading }: { heat: Array<{ key: string; count: number }>; streak: number; longest: number; week: number; capacity: number; limit: number; loading: boolean }) {
  const [streakRef, streakSeen] = useInView<HTMLElement>();
  const animatedStreak = useCountUp(streakSeen ? streak : 0, 900, 120);
  const animatedLongest = useCountUp(streakSeen ? longest : 0, 900, 260);
  const LEVELS = ["bg-white/[0.06]", "bg-indigo-500/30", "bg-indigo-500/55", "bg-indigo-400/80", "bg-violet-300"];
  const GLOWS = ["", "", "", "shadow-[0_0_10px_-2px_rgba(129,140,248,0.6)]", "shadow-[0_0_14px_-1px_rgba(196,181,253,0.9)]"];
  const level = (c: number) => (c <= 0 ? 0 : c >= limit * 0.75 ? 4 : c >= limit * 0.5 ? 3 : c >= limit * 0.25 ? 2 : 1);
  const pct = capacity > 0 ? Math.min(100, Math.round((week / capacity) * 100)) : 0;
  const activeDays = heat.filter((cell) => cell.count > 0).length;
  const totalApps = heat.reduce((sum, cell) => sum + cell.count, 0);
  const busiest = heat.reduce((top, cell) => (cell.count > top ? cell.count : top), 0);
  const lastWeek = heat.slice(-7);
  return (
    <>
      <section ref={streakRef} className={`${PANEL} flex flex-col p-6 lg:col-span-4`} style={d(1)} aria-labelledby="streak-heading">
        <h2 id="streak-heading" className={`${display.className} text-lg font-semibold text-white`}>Streak</h2>
        <p className="mt-0.5 text-sm text-zinc-500">Days in a row with an application</p>
        <div className="mt-6 flex items-center gap-4">
          <div className="relative grid h-16 w-16 shrink-0 place-items-center">
            {streak > 0 && (
              <>
                <span className="halo absolute inset-0 rounded-full" aria-hidden="true" />
                <span className="streak-ring absolute -inset-1 rounded-full" aria-hidden="true" />
                <span className="ember ember-1" aria-hidden="true" />
                <span className="ember ember-2" aria-hidden="true" />
                <span className="ember ember-3" aria-hidden="true" />
              </>
            )}
            <svg viewBox="0 0 24 24" className={`relative h-14 w-14 ${streak > 0 ? "flame text-amber-400" : "text-zinc-600"}`} fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" /></svg>
          </div>
          <div>
            <p className={`${display.className} text-5xl font-semibold leading-none text-white tabular-nums`}>{animatedStreak}</p>
            <p className="mt-1 text-sm text-zinc-500">{streak === 1 ? "day" : "days"} in a row</p>
          </div>
        </div>
        <p className="mt-5 text-sm text-zinc-400">Longest in 12 weeks: <b className="text-white">{animatedLongest}</b></p>
        {lastWeek.length > 0 && (
          <div className="mt-3 flex gap-1.5" role="img" aria-label="Last 7 days">
            {lastWeek.map((cell, i) => (
              <span key={cell.key} title={`${cell.key}: ${cell.count} applications`} className={`week-pill h-1.5 flex-1 rounded-full ${cell.count > 0 ? "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.6)]" : "bg-white/10"}`} style={d(i)} />
            ))}
          </div>
        )}
        <div className="mt-auto pt-6">
          <div className="flex justify-between text-xs text-zinc-500"><span>This week</span><span>{week} of {capacity} possible</span></div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="bar-x sheen h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-300" style={{ width: `${pct}%`, animationDelay: "0.4s" }} /></div>
        </div>
      </section>

      <section className={`${PANEL} min-w-0 p-6 lg:col-span-8`} style={d(2)} aria-labelledby="heat-heading">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="heat-heading" className={`${display.className} text-lg font-semibold text-white`}>Consistency</h2>
            <p className="mt-0.5 text-sm text-zinc-500">Applications per day, last 12 weeks</p>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-zinc-500" aria-hidden="true">Less{LEVELS.map((l) => <span key={l} className={`h-3 w-3 rounded-[3px] ${l}`} />)}More</div>
        </div>
        {loading ? <div className="shimmer mt-5 h-44 rounded-xl" aria-hidden="true" /> : heat.length === 0 ? <p className="mt-5 grid h-44 place-items-center text-sm text-zinc-500">Your daily activity will fill in here.</p> : (
          <>
            <div className="mt-6 grid auto-cols-fr grid-flow-col grid-rows-7 gap-1.5" role="img" aria-label="Applications per day, last 12 weeks">
              {heat.map((cell, i) => (
                <span key={cell.key} title={`${cell.key}: ${cell.count} applications`} className={`cell-pop relative h-4 rounded-[4px] transition-transform hover:z-10 hover:scale-110 sm:h-5 ${LEVELS[level(cell.count)]} ${GLOWS[level(cell.count)]}`} style={dc(Math.floor(i / 7), i % 7)}>
                  {i === heat.length - 1 && <span className="today-ring pointer-events-none absolute inset-0 rounded-[4px] border border-violet-200" aria-hidden="true" />}
                </span>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-white/[0.07] pt-4 text-sm text-zinc-500">
              <span><b className="text-white tabular-nums">{activeDays}</b> active days</span>
              <span><b className="text-white tabular-nums">{totalApps}</b> applications in 12 weeks</span>
              <span>Busiest day <b className="text-white tabular-nums">{busiest}</b></span>
            </div>
          </>
        )}
      </section>
    </>
  );
}

const TIPS = [
  { title: "Follow up after a week", text: "A short, polite note a week after applying keeps your name in front of the recruiter.", path: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3 2" },
  { title: "Start the extension early", text: "Fresh listings tend to get fewer applicants, so a morning start gives you a head start.", path: "M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z" },
  { title: "Keep your skills current", text: "Add new tools you have used lately. Better skills mean better matches and a higher fit score.", path: "M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" },
  { title: "Review before you approve", text: "A quick look at each application makes sure only roles you really want go out.", path: "M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6l-8-3ZM9 12l2 2 4-4" },
  { title: "Small streaks add up", text: "A few applications every day keep your pipeline moving and your streak alive.", path: "M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" },
];

/* A fresh tip every 10 seconds, with a progress bar showing when the next one arrives. Pauses on hover. */
function TipRotator() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % TIPS.length), 10000);
    return () => window.clearInterval(timer);
  }, [paused, index]);
  const tip = TIPS[index];
  return (
    <div className="relative mt-3 flex flex-1 flex-col overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} aria-live="polite">
      <span aria-hidden="true" className="floaty pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full bg-indigo-500/20 blur-2xl" />
      <div className="relative flex flex-1 flex-col">
        <p className="text-xs font-medium text-indigo-300">Tip {index + 1} of {TIPS.length}</p>
        <div key={index} className="swap mt-3 flex flex-1 flex-col">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-indigo-400/15 text-indigo-200">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={tip.path} /></svg>
          </span>
          <p className={`${display.className} mt-4 text-lg font-semibold leading-snug tracking-tight text-white`}>{tip.title}</p>
          <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{tip.text}</p>
        </div>
        <div className="mt-5 flex items-center gap-1.5">
          {TIPS.map((item, i) => (
            <button key={item.title} type="button" onClick={() => setIndex(i)} aria-label={`Show tip: ${item.title}`} className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-white/10 outline-none focus-visible:ring-2 focus-visible:ring-indigo-400">
              {i < index && <span className="absolute inset-0 rounded-full bg-indigo-400/50" />}
              {i === index && <span key={index} className={`prog absolute inset-y-0 left-0 w-full rounded-full bg-indigo-400 ${paused ? "prog-paused" : ""}`} style={{ animationDuration: "10s" }} />}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

const SCAN_STAGES = [
  { label: "Scan", title: "Scanning job boards", text: "Checking LinkedIn, Naukri, Indeed and more for new listings." },
  { label: "Read", title: "Reading each role", text: "Pulling out skills, level and location from every listing." },
  { label: "Compare", title: "Comparing with your profile", text: "Scoring how well each role fits what you added." },
  { label: "Rank", title: "Ranking the best fits", text: "The strongest matches will show up here first." },
];

/* Shown when no matches exist yet: the matching pipeline working through its stages, so the panel is never a dead end. */
function ScanPipeline() {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setStage((i) => (i + 1) % SCAN_STAGES.length), 3200);
    return () => window.clearInterval(timer);
  }, []);
  const active = SCAN_STAGES[stage];
  return (
    <div className="px-2 py-6">
      <div className="relative grid grid-cols-4">
        <span aria-hidden="true" className="absolute left-[12.5%] right-[12.5%] top-4 h-px bg-white/10" />
        <span aria-hidden="true" className="absolute left-[12.5%] top-4 h-px bg-gradient-to-r from-emerald-400 to-indigo-400 transition-[width] duration-700 ease-out" style={{ width: `${(stage / (SCAN_STAGES.length - 1)) * 75}%` }} />
        {SCAN_STAGES.map((item, i) => {
          const done = i < stage;
          const on = i === stage;
          return (
            <div key={item.label} className="relative z-[1] flex flex-col items-center gap-2">
              <span className={`relative grid h-8 w-8 place-items-center rounded-full border text-xs font-semibold transition-colors duration-500 ${done ? "border-emerald-400/40 bg-[#0e1a1a] text-emerald-300" : on ? "border-indigo-400/70 bg-[#13162b] text-indigo-200" : "border-white/10 bg-[#0e1119] text-zinc-500"}`}>
                {on && <span className="ping-ring absolute inset-0 rounded-full border border-indigo-400/60" aria-hidden="true" />}
                {done ? <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg> : i + 1}
              </span>
              <span className={`text-xs transition-colors duration-500 ${on ? "font-semibold text-white" : "text-zinc-500"}`}>{item.label}</span>
            </div>
          );
        })}
      </div>
      <div key={stage} className="swap mt-6 text-center">
        <p className={`${display.className} text-lg font-semibold tracking-tight text-white`}>{active.title}</p>
        <p className="mx-auto mt-1 max-w-sm text-sm text-zinc-500">{active.text}</p>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2" aria-hidden="true">
        {Object.keys(SOURCE_DOT).map((name, i) => (
          <span key={name} className="inline-flex items-center gap-1.5 text-xs text-zinc-500">
            <span className={`h-1.5 w-1.5 animate-pulse rounded-full ${SOURCE_DOT[name]}`} style={{ animationDelay: `${i * 0.3}s` }} />
            {name}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  useSpotlight();
  useReveal();
  const statsQuery = useDashboardStats();
  const stats = statsQuery.data ?? EMPTY_DASHBOARD_STATS;
  const dailyLimit = Math.min(DAILY_LIMIT, stats.daily_limit);
  const followUps = Array.isArray(stats.follow_up_suggestions) ? stats.follow_up_suggestions : [];
  const cards = [
    { label: "Applied (7d)", value: stats.applied_7d, tone: "blue" as const, path: "M21 3 14.5 21l-4-7.5L3 9.5 21 3ZM21 3 10.5 13.5" },
    { label: "Shortlisted", value: stats.shortlisted, tone: "green" as const, path: "m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z" },
    { label: "Interviews", value: stats.interviews, tone: "amber" as const, path: "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM8 3v4M16 3v4M3 10h18" },
    { label: "Waiting your approval", value: stats.waiting_approval, tone: "purple" as const, path: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3 2" },
  ];

  const reference = statsQuery.dataUpdatedAt;
  const counts = new Map(stats.daily_applications.map((daily) => [String(daily.date).slice(0, 10), Number(daily.count) || 0]));
  const days = reference > 0 ? Array.from({ length: 14 }, (_, index) => {
    const key = istDay(new Date(reference - (13 - index) * 86400000));
    return { key, count: counts.get(key) ?? 0 };
  }) : [];
  const weekDays = reference > 0 ? Array.from({ length: 7 }, (_, index) => {
    const key = istDay(new Date(reference - (6 - index) * 86400000));
    return { key, count: counts.get(key) ?? 0 };
  }) : [];
  const recentApplicationDays = reference > 0 ? Array.from({ length: 3 }, (_, index) => {
    const key = istDay(new Date(reference - index * 86400000));
    return { date: key, count: counts.get(key) ?? 0 };
  }) : [];

  const heat = reference > 0 ? Array.from({ length: 84 }, (_, i) => {
    const key = istDay(new Date(reference - (83 - i) * 86400000));
    return { key, count: counts.get(key) ?? 0 };
  }) : [];
  let streak = 0;
  for (let i = heat.length - 1 - (heat.length > 0 && heat[heat.length - 1].count === 0 ? 1 : 0); i >= 0 && heat[i].count > 0; i--) streak++;
  let longest = 0;
  let run = 0;
  for (const cell of heat) { run = cell.count > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
  const bestDay = days.reduce((top, day) => (day.count > top.count ? day : top), { key: "", count: 0 });
  const insights: Array<{ title: string; text: string }> = [];
  const leftToday = Math.max(0, dailyLimit - stats.applied_today);
  insights.push({ title: "Today", text: leftToday > 0 ? `${leftToday} more ${leftToday === 1 ? "application fits" : "applications fit"} in today's limit of ${dailyLimit}.` : "You hit today's limit. The extension resumes tomorrow." });
  if (stats.applied_7d > 0) insights.push({ title: "Shortlist rate", text: `${Math.round((stats.shortlisted / stats.applied_7d) * 100)}% of your applications this week were shortlisted.` });
  if (bestDay.count > 0) insights.push({ title: "Best day", text: `${bestDay.count} applications on ${bestDay.key.slice(5)}, your busiest day in 14 days.` });
  if (stats.waiting_approval > 0) insights.push({ title: "Waiting on you", text: `${stats.waiting_approval} ${stats.waiting_approval === 1 ? "application needs" : "applications need"} your approval.` });
  if (followUps.length > 0) insights.push({ title: "Follow-ups", text: `${followUps.length} ${followUps.length === 1 ? "application has" : "applications have"} gone 7+ days without an update.` });

  return (
    <ProtectedRoute>
      <div className={`${body.className} stage min-h-screen text-zinc-100 lg:pl-[220px]`}>
      <style>{`
        @keyframes rise { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes liveDot { 0%, 100% { opacity: 1; box-shadow: 0 0 0 0 rgba(52,211,153,.6); } 50% { opacity: .6; box-shadow: 0 0 0 6px rgba(52,211,153,0); } }
        @keyframes floaty { 0%, 100% { transform: translate(0, 0); } 50% { transform: translate(-22px, 18px); } }
        @keyframes shimmer { from { background-position: -400px 0; } to { background-position: 400px 0; } }
        @keyframes growX { from { transform: scaleX(0); } to { transform: scaleX(1); } }
        @keyframes growY { from { transform: scaleY(0); } to { transform: scaleY(1); } }
        .stage { background-color: #07090f; background-image: radial-gradient(900px 420px at 72% -8%, rgba(99,102,241,.16), transparent 70%), radial-gradient(rgba(255,255,255,.045) 1px, transparent 1px); background-size: auto, 24px 24px; }
        .panel { position: relative; border-radius: 22px; border: 1px solid rgba(255,255,255,.07); background: linear-gradient(180deg, rgba(255,255,255,.045), rgba(255,255,255,.015)); }
        .panel::before { content: ""; position: absolute; inset: -1px; border-radius: inherit; padding: 1px; pointer-events: none; opacity: 0; transition: opacity .3s; background: radial-gradient(240px circle at var(--mx, -200px) var(--my, -200px), rgba(129,140,248,.85), transparent 65%); -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude; }
        .panel:hover::before { opacity: 1; }
        .rise { animation: rise .7s cubic-bezier(.2,.8,.2,1) backwards; animation-delay: calc(var(--i, 0) * 80ms); }
        .live-dot { animation: liveDot 2s ease-in-out infinite; }
        .floaty { animation: floaty 12s ease-in-out infinite; }
        @keyframes marquee { to { transform: translateX(calc(-50% - 6px)); } }
        @keyframes swap { from { opacity: 0; transform: translateY(12px); filter: blur(4px); } to { opacity: 1; transform: translateY(0); filter: blur(0); } }
        @keyframes prog { from { transform: scaleX(0); } to { transform: scaleX(1); } }
        .marquee { overflow: hidden; -webkit-mask-image: linear-gradient(90deg, transparent, #000 7%, #000 93%, transparent); mask-image: linear-gradient(90deg, transparent, #000 7%, #000 93%, transparent); }
        .marquee-track { display: flex; width: max-content; gap: 12px; animation: marquee 38s linear infinite; }
        .marquee-rev { animation-direction: reverse; animation-duration: 46s; }
        .marquee:hover .marquee-track { animation-play-state: paused; }
        @keyframes ringPulse { 0%, 100% { box-shadow: 0 0 0 0 rgba(129,140,248,.7); } 50% { box-shadow: 0 0 0 9px rgba(129,140,248,0); } }
        .ring-pulse { animation: ringPulse 1.8s ease-out infinite; }
        .swap { animation: swap .6s cubic-bezier(.2,.8,.2,1); }
        .prog { transform-origin: left; animation: prog 4.5s linear forwards; }
        .prog-paused { animation-play-state: paused; }
        @keyframes popIn { from { opacity: 0; transform: scale(.5) translateY(8px); } }
        @keyframes scan { 0% { top: 0; opacity: 0; } 15%, 85% { opacity: 1; } 100% { top: 100%; opacity: 0; } }
        @keyframes typingClip { to { clip-path: inset(0 0 0 0); } }
        @keyframes labelA { 0%, 60% { opacity: 1; transform: scale(1); } 66% { transform: scale(.92); } 72%, 100% { opacity: 0; transform: scale(1); } }
        @keyframes labelB { 0%, 66% { opacity: 0; transform: scale(.9); } 74% { opacity: 1; transform: scale(1.06); } 80%, 100% { opacity: 1; transform: scale(1); } }
        @keyframes cursorIn { 0% { transform: translate(80px, 70px); opacity: 0; } 10% { opacity: 1; } 58% { transform: translate(0, 0) scale(1); } 66% { transform: translate(0, 0) scale(.8); } 74% { transform: translate(0, 0) scale(1); } 100% { transform: translate(16px, 12px); opacity: 0; } }
        @keyframes sheen { to { transform: translateX(100%); } }
        @keyframes wipe { from { clip-path: inset(-20% 100% -5% -2%); } to { clip-path: inset(-20% -2% -5% -2%); } }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes radarPing { from { transform: scale(.3); opacity: .8; } to { transform: scale(1.5); opacity: 0; } }
        @keyframes ping { from { transform: scale(1); opacity: .8; } to { transform: scale(2.1); opacity: 0; } }
        @keyframes flicker { 0%, 100% { transform: scale(1) rotate(0); } 25% { transform: scale(1.05, .97) rotate(-2deg); } 50% { transform: scale(.97, 1.06) rotate(1.5deg); } 75% { transform: scale(1.04, 1) rotate(-1deg); } }
        @keyframes cellPop { from { opacity: 0; transform: scale(.3); } }
        @keyframes haloPulse { 0%, 100% { transform: scale(.85); opacity: .55; } 50% { transform: scale(1.2); opacity: 1; } }
        @keyframes emberRise { 0% { transform: translate(0, 0) scale(1); opacity: 0; } 20% { opacity: 1; } 100% { transform: translate(var(--dx, 0px), -34px) scale(.3); opacity: 0; } }
        @keyframes dotPing { from { transform: scale(1); opacity: .9; } to { transform: scale(3.6); opacity: 0; } }
        @keyframes cellPing { from { transform: scale(1); opacity: .9; } to { transform: scale(1.35, 1.9); opacity: 0; } }
        @keyframes pillIn { from { opacity: 0; transform: scaleX(.2); } }
        @keyframes cellWave { 0%, 62%, 100% { filter: brightness(1); transform: scale(1); } 80% { filter: brightness(2.1); transform: scale(1.1); } }
        @keyframes pillGlow { 0%, 100% { filter: brightness(1); } 50% { filter: brightness(1.7); } }
        @keyframes flowLight { from { stroke-dashoffset: 0; } to { stroke-dashoffset: -1000; } }
        @keyframes drawLine { from { stroke-dashoffset: 1000; } to { stroke-dashoffset: 0; } }
        @keyframes fadeIn { from { opacity: 0; } }
        @keyframes bubbleFloat { 0%, 100% { transform: translate(-50%, 0); } 50% { transform: translate(-50%, -6px); } }
        @keyframes stemGrow { from { transform: scaleY(0); } }
        .reveal { opacity: 0; transform: translateY(26px) scale(.985); transition: opacity .8s cubic-bezier(.2,.8,.2,1), transform .8s cubic-bezier(.2,.8,.2,1); transition-delay: calc(var(--i, 0) * 80ms); }
        .reveal.in { opacity: 1; transform: none; }
        .reveal:not(.in) :is(.bar-x, .bar-y, .wipe, .cell-pop, .flame, .dot-in, .dot-ping, .today-ring, .draw-line, .comet, .area-in, .stem, .bubble, .flow-light, .streak-ring, .ember, .halo, .week-pill, .mini-card, .trend-chip) { animation-play-state: paused; }
        .pop-in { animation: popIn .5s cubic-bezier(.34,1.56,.64,1) backwards; }
        .dot-in { animation: popIn .5s cubic-bezier(.34,1.56,.64,1) backwards; }
        .dot-ping { animation: dotPing 2s ease-out 1.6s infinite backwards; }
        .today-ring { animation: cellPing 2s ease-out 1.4s infinite backwards; }
        .halo { background: radial-gradient(circle, rgba(251,191,36,.3), transparent 68%); animation: haloPulse 2.4s ease-in-out infinite; }
        .ember { position: absolute; bottom: 44%; left: 50%; width: 3px; height: 3px; border-radius: 50%; background: #fbbf24; box-shadow: 0 0 6px 1px rgba(251,191,36,.8); opacity: 0; animation: emberRise 2.4s ease-out infinite; }
        .ember-1 { --dx: -9px; margin-left: -5px; animation-delay: .2s; }
        .ember-2 { --dx: 7px; margin-left: 1px; animation-delay: 1s; }
        .ember-3 { --dx: 1px; margin-left: -2px; animation-delay: 1.7s; }
        .week-pill { transform-origin: left; animation: pillIn .5s cubic-bezier(.2,.8,.2,1) backwards, pillGlow 2.6s ease-in-out infinite; animation-delay: calc(var(--i, 0) * 70ms + .5s), calc(var(--i, 0) * 320ms + 1.2s); }
        .mini-card { animation: rise .6s cubic-bezier(.2,.8,.2,1) backwards; animation-delay: calc(var(--i, 0) * 90ms + 1.1s); }
        .flow-light { animation: flowLight 3.6s linear infinite; }
        .draw-line { stroke-dasharray: 1000; animation: drawLine 1.8s cubic-bezier(.4,0,.2,1) .3s backwards; }
        .comet { animation: flowLight 3.4s linear 2.1s infinite, fadeIn .3s ease 2.1s backwards; }
        .area-in { animation: fadeIn 1.2s ease 1s backwards; }
        .stem { transform-box: fill-box; transform-origin: bottom; animation: stemGrow .8s cubic-bezier(.2,.8,.2,1) backwards; }
        .bubble { transform: translate(-50%, 0); animation: bubbleFloat 2.6s ease-in-out infinite, fadeIn .6s ease 1.8s backwards; }
        .streak-ring { background: conic-gradient(from 0deg, rgba(251,191,36,.95), rgba(251,191,36,0) 38%); -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px)); mask: radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px)); animation: spin 3s linear infinite; }
        .trend-chip { animation: popIn .5s cubic-bezier(.34,1.56,.64,1) .9s backwards; }
        .scanline { position: absolute; left: -4px; right: -4px; top: 0; height: 2px; border-radius: 2px; pointer-events: none; background: linear-gradient(90deg, transparent, #a5b4fc, transparent); box-shadow: 0 0 16px 3px rgba(129,140,248,.7); animation: scan 2.4s ease-in-out infinite; }
        .typing { clip-path: inset(0 100% 0 0); animation: typingClip .8s steps(10) forwards; }
        .done-badge { animation: popIn .5s cubic-bezier(.34,1.56,.64,1) 3.2s backwards; }
        .label-a { animation: labelA 4s ease forwards; }
        .label-b { opacity: 0; animation: labelB 4s ease forwards; }
        .cursor-anim { animation: cursorIn 4s cubic-bezier(.4,0,.2,1) forwards; }
        .sheen { position: relative; overflow: hidden; }
        .sheen::after { content: ""; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 30%, rgba(255,255,255,.35) 50%, transparent 70%); transform: translateX(-100%); animation: sheen 3.2s ease-in-out 1.5s infinite; }
        .sheen-dark::after { background: linear-gradient(100deg, transparent 30%, rgba(99,102,241,.3) 50%, transparent 70%); }
        .wipe { animation: wipe 1.6s cubic-bezier(.4,0,.2,1) .6s backwards; }
        .radar { position: relative; width: 84px; height: 84px; border-radius: 50%; border: 1px solid rgba(129,140,248,.35); background: radial-gradient(circle, rgba(129,140,248,.12), transparent 70%); }
        .radar::before { content: ""; position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(from 0deg, rgba(129,140,248,.6), transparent 30%); animation: spin 2.6s linear infinite; }
        .radar i { position: absolute; inset: 0; border-radius: 50%; border: 1px solid rgba(129,140,248,.5); animation: radarPing 2.6s ease-out infinite; }
        .radar b { position: absolute; left: 50%; top: 50%; width: 8px; height: 8px; margin: -4px 0 0 -4px; border-radius: 50%; background: #a5b4fc; box-shadow: 0 0 12px 3px rgba(129,140,248,.8); }
        .ping-ring { animation: ping 2.4s ease-out infinite; }
        .flame { transform-origin: 50% 90%; animation: flicker 1.6s ease-in-out infinite; filter: drop-shadow(0 0 10px rgba(251,191,36,.55)); }
        .cell-pop { animation: cellPop .5s cubic-bezier(.34,1.56,.64,1) backwards, cellWave 5s ease-in-out infinite; animation-delay: calc(var(--c, 0) * 45ms + var(--r, 0) * 18ms), calc(1.4s + var(--c, 0) * 110ms + var(--r, 0) * 40ms); }
        .shimmer { background-image: linear-gradient(90deg, rgba(255,255,255,.04), rgba(255,255,255,.09), rgba(255,255,255,.04)); background-size: 400px 100%; animation: shimmer 1.6s linear infinite; }
        .bar-x { transform-origin: left; animation: growX 1s cubic-bezier(.2,.8,.2,1) backwards; }
        .bar-y { transform-origin: bottom; animation: growY .9s cubic-bezier(.34,1.4,.64,1) backwards; }
        @media (prefers-reduced-motion: reduce) {
          .rise, .live-dot, .floaty, .shimmer, .bar-x, .bar-y, .swap, .marquee-track, .ring-pulse { animation: none; }
          .pop-in, .scanline, .done-badge, .label-a, .label-b, .cursor-anim, .wipe, .radar::before, .radar i, .ping-ring, .flame, .cell-pop, .sheen::after { animation: none; }
          .dot-in, .dot-ping, .today-ring, .draw-line, .comet, .area-in, .stem, .bubble, .halo, .flow-light, .streak-ring, .ember, .week-pill, .mini-card, .trend-chip { animation: none; }
          .ember { display: none; }
          .typing { animation: none; clip-path: none; }
          .reveal { opacity: 1; transform: none; transition: none; }
          .prog { animation: none; transform: none; }
          .marquee { overflow-x: auto; }
        }
      `}</style>

      <Sidebar active="Dashboard" open={menuOpen} onClose={() => setMenuOpen(false)} />
      <DashboardHeader onMenu={() => setMenuOpen(true)} />

      <main className="mx-auto grid max-w-295 gap-4 px-5 py-6 sm:px-8 lg:grid-cols-12">
        <Hero today={stats.applied_today} week={stats.applied_7d} weekDays={weekDays} limit={dailyLimit} loading={statsQuery.isLoading} />
        <Funnel applied={stats.applied_7d} shortlisted={stats.shortlisted} interviews={stats.interviews} loading={statsQuery.isLoading} />

        <section aria-label="Summary" className="reveal relative grid grid-cols-2 gap-px overflow-hidden rounded-[22px] border border-white/[0.07] bg-white/[0.07] lg:col-span-12 lg:grid-cols-4" style={d(2)}>
          {statsQuery.isLoading && Array.from({ length: 4 }, (_, index) => <div key={index} className="shimmer h-32 bg-[#0b0f18]" aria-hidden="true" />)}
          {statsQuery.isError && <p role="alert" className="col-span-full bg-[#0b0f18] p-4 text-sm text-red-300">{statsQuery.error.message} Showing zeroed fallback values. <button type="button" onClick={() => statsQuery.refetch()} className="font-semibold underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400">Retry</button></p>}
          {!statsQuery.isLoading && cards.map((stat, index) => <Stat key={stat.label} {...stat} index={index} />)}
        </section>

        <Insights items={insights} loading={statsQuery.isLoading} />
        <MatchTicker matches={stats.top_matches} loading={statsQuery.isLoading} />

        <HowItWorks />

        <Activity days={days} recent={recentApplicationDays} loading={statsQuery.isLoading} />
        <NextAction waitingApproval={stats.waiting_approval} followUps={followUps} topMatches={stats.top_matches} applied={stats.applied_7d} interviews={stats.interviews} loading={statsQuery.isLoading} />

        <section className={`${PANEL} min-w-0 p-6 lg:col-span-8`} style={d(5)} aria-labelledby="matches-heading">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 id="matches-heading" className={`${display.className} text-lg font-semibold text-white`}>Top matches today</h2>
              <p className="mt-0.5 text-sm text-zinc-500">Ranked by your profile fit</p>
            </div>
            <Link href="/jobs" className={LINK}>View all</Link>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-120 text-left text-sm">
              <thead><tr className="border-b border-white/[0.07] text-xs text-zinc-500"><th scope="col" className="pb-3 font-medium">Role</th><th scope="col" className="pb-3 font-medium">Company</th><th scope="col" className="pb-3 font-medium">Source</th><th scope="col" className="pb-3 text-right font-medium">Match</th></tr></thead>
              <tbody aria-live="polite">
                {statsQuery.isLoading && <tr><td colSpan={4} className="py-10 text-center text-zinc-500">Loading top matches…</td></tr>}
                {stats?.top_matches.map((match) => (
                  <tr key={match.id} className="border-b border-white/5 transition-colors last:border-0 hover:bg-white/[0.04]">
                    <td className="py-3.5 pr-4 font-medium text-white">{match.role}</td>
                    <td className="py-3.5 pr-4 text-zinc-400">{match.company}</td>
                    <td className="py-3.5 pr-4"><span className="inline-flex items-center gap-2 text-zinc-300"><span className={`h-1.5 w-1.5 rounded-full ${SOURCE_DOT[match.source] ?? "bg-zinc-500"}`} aria-hidden="true" />{match.source}</span></td>
                    <td className="py-3.5"><MatchPill value={Number(match.match)} /></td>
                  </tr>
                ))}
                {!statsQuery.isLoading && stats.top_matches.length === 0 && <tr><td colSpan={4}><ScanPipeline /></td></tr>}
              </tbody>
            </table>
          </div>
        </section>

        <section className={`${PANEL} flex min-w-0 flex-col p-6 lg:col-span-4`} style={d(6)} aria-labelledby="followups-heading">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="followups-heading" className={`${display.className} text-lg font-semibold text-white`}>Suggested follow-ups</h2>
              <p className="mt-0.5 text-sm text-zinc-500">Applied 7+ days ago, no update</p>
            </div>
            <Link href="/applications" className={LINK}>View all</Link>
          </div>
          {statsQuery.isLoading ? (
            <div className="shimmer mt-5 h-24 rounded-xl" aria-hidden="true" />
          ) : followUps.length === 0 ? (
            <>
            <div className="mt-5 flex items-center gap-3 rounded-2xl border border-dashed border-white/10 px-4 py-4">
              <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-400/15 text-emerald-400">
                <span className="ping-ring absolute inset-0 rounded-full border border-emerald-400/60" aria-hidden="true" />
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg>
              </span>
              <p className="text-sm leading-relaxed text-zinc-400">You&apos;re all caught up. Applications waiting 7+ days will appear here.</p>
            </div>
            <TipRotator />
            </>
          ) : (
            <ul className="mt-4 space-y-1">
              {followUps.map((application) => (
                <li key={application.id} className="flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-white/[0.05]">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-indigo-400/15 text-sm font-semibold text-indigo-200">{application.company.slice(0, 1).toUpperCase()}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-white">{application.role}</p>
                    <p className="truncate text-xs text-zinc-500">{application.company}{application.source ? `, ${application.source}` : ""}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-amber-400/15 px-2.5 py-1 text-xs font-semibold text-amber-300">{application.days_since_applied}d</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <Consistency heat={heat} streak={streak} longest={longest} week={stats.applied_7d} capacity={dailyLimit * 7} limit={dailyLimit} loading={statsQuery.isLoading} />
      </main>

      </div>
    </ProtectedRoute>
  );
}