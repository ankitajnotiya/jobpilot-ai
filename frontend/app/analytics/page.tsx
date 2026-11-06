"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { useQuery } from '@tanstack/react-query';
import Sidebar from "@/components/dashboard/Sidebar";
import DashboardHeader from "@/components/dashboard/DashboardHeader";
import ProtectedRoute from "@/components/ProtectedRoute";
import { body, display } from "@/lib/fonts";

interface RecruiterView {
  id: number;
  portal_name: string;
  company_name: string | null;
  recruiter_name: string | null;
  recruiter_title: string | null;
  searched_keywords: string | null;
  viewed_at: string;
  created_at: string;
}

interface ApplicationEvent {
  id: number;
  event_type: string;
  note: string | null;
  created_at: string;
}

interface TrackedApplication {
  id: number;
  status: string;
  applied_at: string | null;
  created_at: string;
  updated_at: string;
  portal_name: string;
  company_name: string;
  role_title: string;
  events: ApplicationEvent[];
}

interface DashboardData {
  funnel: {
    total_applied: number;
    profile_viewed: number;
    interview_calls: number;
    skipped_outdated: number;
  };
  top_keywords: Array<{ searched_keywords: string; count: number }>;
  weekly_activity: Array<{ date: string; count: number }>;
  portal_breakdown: Array<{ portal: string; count: number }>;
  status_breakdown: Array<{ status: string; count: number }>;
  applications: TrackedApplication[];
}

const PANEL = "panel spot reveal";
const d = (n: number) => ({ "--i": n }) as CSSProperties;
const AVATARS = ["from-indigo-500 to-violet-500", "from-cyan-500 to-blue-500", "from-emerald-500 to-teal-500", "from-pink-500 to-rose-500", "from-amber-500 to-orange-500"];
const STAGES = [
  { key: "total_applied", label: "Applied", bar: "linear-gradient(90deg,#6366f1,#8b5cf6)", glow: "99,102,241" },
  { key: "profile_viewed", label: "Profile viewed", bar: "linear-gradient(90deg,#06b6d4,#3b82f6)", glow: "6,182,212" },
  { key: "interview_calls", label: "Interview calls", bar: "linear-gradient(90deg,#10b981,#a3e635)", glow: "16,185,129" },
] as const;

function useAnalytics() {
  return useQuery({
    queryKey: ['analytics'],
    queryFn: async () => {
      const [viewsRes, dashboardRes] = await Promise.all([
        fetch('/api/api_analytics_recruiter_views.php?limit=20', { cache: 'no-store' }),
        fetch('/api/api_analytics_dashboard.php', { cache: 'no-store' }),
      ]);
      const parseResponse = async <T,>(response: Response): Promise<T> => {
        const contentType = response.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          throw new Error(`Analytics request returned a non-JSON response (${response.status})`);
        }
        const data: unknown = await response.json();
        if (!response.ok) {
          const message = data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
            ? data.error
            : `Analytics request failed (${response.status})`;
          throw new Error(message);
        }
        return data as T;
      };
      return {
        views: await parseResponse<{ success: boolean; data: RecruiterView[] }>(viewsRes),
        dashboard: await parseResponse<{ success: boolean; data: DashboardData }>(dashboardRes),
      };
    },
    staleTime: 2 * 60 * 1000, // 2 minutes cache
    refetchOnWindowFocus: false,
  });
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
    }), { threshold: 0.1, rootMargin: "0px 0px -6% 0px" });
    const scan = () => document.querySelectorAll(".reveal:not(.in)").forEach((el) => io.observe(el));
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, []);
}

function useCountUp(target: number, duration = 1100, delay = 250) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const frame = requestAnimationFrame(() => setCount(target));
      return () => cancelAnimationFrame(frame);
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

function Metric({ label, value, hint, index, glow }: { label: string; value: number; hint: string; index: number; glow: string }) {
  const count = useCountUp(value, 1100, 300 + index * 120);
  return (
    <article className={`${PANEL} p-5`} style={{ ...d(index), "--g": glow } as CSSProperties}>
      <span aria-hidden="true" className="metric-glow" />
      <p className="relative text-xs font-medium uppercase tracking-wider text-zinc-400">{label}</p>
      <p className={`${display.className} relative mt-2 text-4xl font-semibold leading-none tabular-nums text-white`}>{count}</p>
      <p className="relative mt-3 text-xs text-zinc-500">{hint}</p>
    </article>
  );
}

function relativeDay(iso: string, now: number) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime()) || now <= 0) return "";
  const days = Math.floor((now - date.getTime()) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function formatDateTime(value: string) {
  const date = new Date(value.includes(" ") ? value.replace(" ", "T") : value);
  if (Number.isNaN(date.getTime())) return "Time not available";
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function statusLabel(status: string) {
  return status.replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function AnalyticsPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [portal, setPortal] = useState("all");
  const [applicationPortal, setApplicationPortal] = useState("all");
  const { data, isLoading, error, refetch, dataUpdatedAt } = useAnalytics();

  useSpotlight();
  useReveal();

  const recruiterViews = data?.views.success ? data.views.data : [];
  const dashboardData = data?.dashboard.success ? data.dashboard.data : null;
  const failed = !!error || (!!data && !data.views.success && !data.dashboard.success);

  const funnel = dashboardData?.funnel || { total_applied: 0, profile_viewed: 0, interview_calls: 0, skipped_outdated: 0 };
  const topKeywords = dashboardData?.top_keywords || [];
  const weeklyActivity = dashboardData?.weekly_activity || [];
  const portalBreakdown = dashboardData?.portal_breakdown || [];
  const statusBreakdown = dashboardData?.status_breakdown || [];
  const applications = dashboardData?.applications || [];
  const topCount = Math.max(1, ...topKeywords.map((item) => Number(item.count) || 0));
  const viewRate = funnel.total_applied > 0 ? Math.round((funnel.profile_viewed / funnel.total_applied) * 100) : 0;
  const callRate = funnel.total_applied > 0 ? Math.round((funnel.interview_calls / funnel.total_applied) * 100) : 0;
  const portals = Array.from(new Set(recruiterViews.map((view) => view.portal_name)));
  const shownViews = portal === "all" ? recruiterViews : recruiterViews.filter((view) => view.portal_name === portal);
  const applicationPortals = Array.from(new Set(applications.map((application) => application.portal_name)));
  const shownApplications = applicationPortal === "all"
    ? applications
    : applications.filter((application) => application.portal_name === applicationPortal);
  const bestKeyword = topKeywords[0];
  const maxWeekly = Math.max(1, ...weeklyActivity.map((item) => item.count));
  const maxPortal = Math.max(1, ...portalBreakdown.map((item) => item.count));
  const maxStatus = Math.max(1, ...statusBreakdown.map((item) => item.count));

  return (
    <ProtectedRoute>
      <div className={`${body.className} stage min-h-screen text-zinc-100 lg:pl-[220px]`}>
      <style>{`
        @keyframes liveDot { 0%, 100% { opacity: 1; box-shadow: 0 0 0 0 rgba(52,211,153,.6); } 50% { opacity: .6; box-shadow: 0 0 0 6px rgba(52,211,153,0); } }
        @keyframes floaty { 0%, 100% { transform: translate(0, 0); } 50% { transform: translate(-22px, 18px); } }
        @keyframes shimmer { from { background-position: -400px 0; } to { background-position: 400px 0; } }
        @keyframes growX { from { transform: scaleX(0); } to { transform: scaleX(1); } }
        @keyframes rowIn { from { opacity: 0; transform: translateX(-14px); } to { opacity: 1; transform: none; } }
        @keyframes chipIn { from { opacity: 0; transform: scale(.6); } 60% { transform: scale(1.06); } to { opacity: 1; transform: none; } }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes drift { 0%, 100% { background-position: 0% 50%; } 50% { background-position: 100% 50%; } }
        @keyframes swap { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
        .stage { background-color: #07090f; background-image: radial-gradient(900px 420px at 72% -8%, rgba(99,102,241,.16), transparent 70%), radial-gradient(700px 360px at 4% 105%, rgba(34,211,238,.08), transparent 70%), radial-gradient(rgba(255,255,255,.045) 1px, transparent 1px); background-size: auto, auto, 24px 24px; }
        .panel { position: relative; overflow: hidden; border-radius: 22px; border: 1px solid rgba(255,255,255,.07); background: linear-gradient(180deg, rgba(255,255,255,.045), rgba(255,255,255,.015)); transition: border-color .3s, box-shadow .35s, opacity .8s cubic-bezier(.2,.8,.2,1), transform .8s cubic-bezier(.2,.8,.2,1); }
        .panel:hover { border-color: rgba(129,140,248,.25); box-shadow: 0 24px 50px -28px rgba(99,102,241,.5); }
        .panel::before { content: ""; position: absolute; inset: -1px; border-radius: inherit; padding: 1px; pointer-events: none; opacity: 0; transition: opacity .3s; background: radial-gradient(240px circle at var(--mx, -200px) var(--my, -200px), rgba(129,140,248,.85), transparent 65%); -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude; }
        .panel:hover::before { opacity: 1; }
        .reveal { opacity: 0; transform: translateY(26px) scale(.985); transition-delay: calc(var(--i, 0) * 80ms), calc(var(--i, 0) * 80ms), 0s, 0s; }
        .reveal.in { opacity: 1; transform: none; }
        .reveal:not(.in) :is(.bar-x, .live-dot) { animation-play-state: paused; }
        .metric-glow { position: absolute; right: -30px; top: -30px; width: 130px; height: 130px; border-radius: 50%; background: radial-gradient(circle, rgba(var(--g), .35), transparent 70%); transition: transform .5s; }
        .panel:hover .metric-glow { transform: scale(1.5); }
        .live-dot { animation: liveDot 2s ease-in-out infinite; }
        .floaty { animation: floaty 12s ease-in-out infinite; }
        .spinner { animation: spin .8s linear infinite; }
        .swap { animation: swap .5s cubic-bezier(.2,.8,.2,1); }
        .shimmer { background-image: linear-gradient(90deg, rgba(255,255,255,.04), rgba(255,255,255,.09), rgba(255,255,255,.04)); background-size: 400px 100%; animation: shimmer 1.6s linear infinite; }
        .bar-x { transform-origin: left; animation: growX 1.1s cubic-bezier(.2,.8,.2,1) backwards; animation-delay: calc(var(--i, 0) * 120ms + 300ms); }
        .row-in { animation: rowIn .5s cubic-bezier(.2,.8,.2,1) backwards; animation-delay: calc(var(--i, 0) * 60ms); }
        .chip-in { animation: chipIn .45s cubic-bezier(.2,.8,.2,1) backwards; animation-delay: calc(var(--i, 0) * 50ms); }
        .title-grad { background: linear-gradient(100deg, #fff 20%, #a5b4fc 55%, #67e8f9 90%); background-size: 200% 100%; -webkit-background-clip: text; background-clip: text; color: transparent; animation: drift 8s ease-in-out infinite; }
        .view-card { transition: transform .25s, background .25s, border-color .25s; }
        .view-card:hover { transform: translateX(4px); background: rgba(255,255,255,.05); border-color: rgba(129,140,248,.3); }
        @media (prefers-reduced-motion: reduce) {
          .live-dot, .floaty, .spinner, .swap, .shimmer, .bar-x, .row-in, .chip-in, .title-grad { animation: none; }
          .reveal { opacity: 1; transform: none; transition: none; }
          .view-card:hover { transform: none; }
        }
      `}</style>
      <Sidebar active="Analytics" open={menuOpen} onClose={() => setMenuOpen(false)} />
      <DashboardHeader onMenu={() => setMenuOpen(true)} />

      <main className="mx-auto grid max-w-295 gap-4 px-5 py-5 sm:px-8 sm:py-6 lg:grid-cols-12 lg:content-start">
        <section className={`${PANEL} p-6 sm:p-8 lg:col-span-12`} style={d(0)} aria-labelledby="analytics-heading">
          <span aria-hidden="true" className="floaty pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(99,102,241,0.22),transparent_70%)]" />
          <div className="relative flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-zinc-300"><span className="live-dot h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />Live analytics</span>
              <h1 id="analytics-heading" className={`${display.className} title-grad mt-4 text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl`}>Analytics</h1>
              <p className="mt-3 max-w-lg text-[0.95rem] leading-relaxed text-zinc-400">Recruiter views and application funnel</p>
            </div>
            <button type="button" onClick={() => refetch()} disabled={isLoading} className="inline-flex h-10 items-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 text-sm font-semibold text-white outline-none transition hover:bg-white/10 focus-visible:ring-4 focus-visible:ring-indigo-400/30 active:scale-95 disabled:opacity-60">
              <svg viewBox="0 0 24 24" className={`h-4 w-4 ${isLoading ? "spinner" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7M21 4v5h-5" /></svg>
              {isLoading ? "Refreshing…" : "Refresh"}
            </button>
          </div>
        </section>

        {failed && <p role="alert" className="swap rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200 lg:col-span-12">Could not load analytics. {error instanceof Error ? error.message : "Check that the backend is running and you are logged in."}</p>}

        <section aria-label="Application funnel numbers" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:col-span-12">
          {isLoading ? Array.from({ length: 4 }, (_, index) => <div key={index} className="shimmer h-32 rounded-[22px]" aria-hidden="true" />) : (
            <>
              <Metric index={1} glow="99,102,241" label="Total applied" value={funnel.total_applied} hint="All applications sent" />
              <Metric index={2} glow="6,182,212" label="Profile viewed" value={funnel.profile_viewed} hint={`${viewRate}% of applications`} />
              <Metric index={3} glow="16,185,129" label="Interview calls" value={funnel.interview_calls} hint={`${callRate}% of applications`} />
              <Metric index={4} glow="161,161,170" label="Skipped (Outdated Jobs)" value={funnel.skipped_outdated ?? 0} hint="Older than your selected age limit" />
            </>
          )}
        </section>

        <section className={`${PANEL} p-6 lg:col-span-12`} style={d(2)} aria-labelledby="applications-title">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.07] pb-3">
            <div>
              <h2 id="applications-title" className={`${display.className} text-lg font-semibold text-white`}>Application history</h2>
              <p className="mt-1 text-xs text-zinc-500">Company, portal, application status, and recorded updates. Recruiter outcomes appear only when they have been synced.</p>
            </div>
            {applicationPortals.length > 1 && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter applications by portal">
                {["all", ...applicationPortals].map((name) => <button key={name} type="button" onClick={() => setApplicationPortal(name)} aria-pressed={applicationPortal === name} className={`rounded-full border px-3 py-1 text-xs font-semibold capitalize outline-none transition focus-visible:ring-2 focus-visible:ring-indigo-400/50 ${applicationPortal === name ? "border-indigo-400/60 bg-indigo-500/25 text-indigo-100" : "border-white/10 bg-white/[0.04] text-zinc-400 hover:text-zinc-200"}`}>{name}</button>)}
              </div>
            )}
          </div>
          <div className="mt-4 max-h-[34rem] space-y-3 overflow-y-auto pr-1">
            {isLoading ? Array.from({ length: 3 }, (_, index) => <div key={index} className="shimmer h-28 rounded-xl" aria-hidden="true" />) : shownApplications.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-8 text-center text-sm text-zinc-500">No application records yet.</p>
            ) : shownApplications.map((application, index) => {
              const outcomeEvent = application.events.find((event) => /^(shortlisted|not_shortlisted|rejected|interview|interview_call|offer)$/i.test(event.event_type));
              const statusTone = /^(shortlisted|interview|interview_call|offer)$/i.test(outcomeEvent?.event_type || "")
                ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
                : /^(not_shortlisted|rejected)$/i.test(outcomeEvent?.event_type || "")
                  ? "border-rose-400/30 bg-rose-400/10 text-rose-200"
                  : "border-white/10 bg-white/[0.05] text-zinc-300";
              return (
                <article key={application.id} className="row-in rounded-xl border border-white/[0.07] bg-white/[0.03] p-4" style={d(index)}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">{application.company_name || "Company not reported"}</p>
                      <p className="mt-1 truncate text-sm text-zinc-300">{application.role_title || "Role not reported"}</p>
                      <p className="mt-1 text-xs text-zinc-500">Applied/recorded: {formatDateTime(application.applied_at || application.created_at)}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-xs capitalize text-zinc-300">{application.portal_name}</span>
                      <span className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-xs text-zinc-300">Tracker: {statusLabel(application.status)}</span>
                      <span className={`rounded-full border px-2.5 py-1 text-xs ${statusTone}`}>Recruiter outcome: {outcomeEvent ? statusLabel(outcomeEvent.event_type) : "Not reported"}</span>
                    </div>
                  </div>
                  <div className="mt-3 border-t border-white/[0.07] pt-3">
                    <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">Recorded activity</p>
                    {application.events.length === 0 ? (
                      <p className="mt-2 text-xs text-zinc-500">No recruiter response or status update has been recorded for this application.</p>
                    ) : (
                      <ol className="mt-2 space-y-2">
                        {application.events.map((event) => (
                          <li key={event.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs">
                            <span className="font-medium text-zinc-300">{statusLabel(event.event_type)}{event.note ? ` · ${event.note}` : ""}</span>
                            <time className="shrink-0 text-zinc-500" dateTime={event.created_at}>{formatDateTime(event.created_at)}</time>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section className={`${PANEL} p-6 lg:col-span-7`} style={d(2)} aria-labelledby="funnel-title">
          <h2 id="funnel-title" className={`${display.className} border-b border-white/[0.07] pb-3 text-lg font-semibold text-white`}>Application funnel</h2>
          {isLoading ? <div className="shimmer mt-5 h-40 rounded-xl" aria-hidden="true" /> : (
            <ul className="mt-5 space-y-5">
              {STAGES.map((stage, index) => {
                const value = funnel[stage.key];
                const share = funnel.total_applied > 0 ? (value / funnel.total_applied) * 100 : 0;
                return (
                  <li key={stage.key}>
                    <div className="flex items-baseline justify-between text-sm"><span className="font-medium text-zinc-200">{stage.label}</span><span className="tabular-nums text-zinc-400"><b className="text-white">{value}</b> · {Math.round(share)}%</span></div>
                    <div className="mt-2 h-3 overflow-hidden rounded-full bg-white/[0.07]"><div className="bar-x h-full rounded-full" style={{ ...d(index), width: `${value > 0 ? Math.max(share, 4) : 0}%`, background: stage.bar, boxShadow: `0 0 18px rgba(${stage.glow},.65)` }} /></div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className={`${PANEL} p-6 lg:col-span-5`} style={d(3)} aria-labelledby="insights-title">
          <h2 id="insights-title" className={`${display.className} border-b border-white/[0.07] pb-3 text-lg font-semibold text-white`}>Insights</h2>
          <ul className="mt-4 space-y-3 text-sm">
            {[
              { label: "View rate", value: `${viewRate}%`, text: "of applications got a profile view", tone: "text-cyan-300" },
              { label: "Call rate", value: `${callRate}%`, text: "of applications led to an interview call", tone: "text-emerald-300" },
              { label: "Best keyword", value: bestKeyword ? bestKeyword.searched_keywords : "-", text: bestKeyword ? `${bestKeyword.count} recruiter views` : "Appears once recruiters search for you", tone: "text-indigo-300" },
            ].map((item, index) => (
              <li key={item.label} className="row-in rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3" style={d(index + 3)}>
                <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">{item.label}</p>
                <p className={`${display.className} mt-1 truncate text-xl font-semibold ${item.tone}`}>{isLoading ? "…" : item.value}</p>
                <p className="mt-0.5 text-xs text-zinc-500">{item.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className={`${PANEL} p-6 lg:col-span-7`} style={d(3)} aria-labelledby="recruiter-views-title">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-3">
            <h2 id="recruiter-views-title" className={`${display.className} text-lg font-semibold text-white`}>Recruiter profile views</h2>
            {portals.length > 1 && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by portal">
                {["all", ...portals].map((name) => <button key={name} type="button" onClick={() => setPortal(name)} aria-pressed={portal === name} className={`rounded-full border px-3 py-1 text-xs font-semibold capitalize outline-none transition focus-visible:ring-2 focus-visible:ring-indigo-400/50 ${portal === name ? "border-indigo-400/60 bg-indigo-500/25 text-indigo-100" : "border-white/10 bg-white/[0.04] text-zinc-400 hover:text-zinc-200"}`}>{name}</button>)}
              </div>
            )}
          </div>
          <div className="mt-4 max-h-[26rem] space-y-2.5 overflow-y-auto pr-1">
            {isLoading ? Array.from({ length: 3 }, (_, index) => <div key={index} className="shimmer h-20 rounded-xl" aria-hidden="true" />) : shownViews.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-8 text-center text-sm text-zinc-500">No recruiter views yet.</p>
            ) : shownViews.map((view, index) => (
              <article key={view.id} className="view-card row-in flex items-start gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] p-3.5" style={d(index)}>
                <span aria-hidden="true" className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br ${AVATARS[view.id % AVATARS.length]} text-sm font-bold text-white shadow-lg`}>{(view.recruiter_name || view.company_name || "?").trim().charAt(0).toUpperCase()}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-zinc-100">{view.company_name || "Company not reported"}</p>
                    <span className="shrink-0 text-xs text-zinc-500">{relativeDay(view.viewed_at, dataUpdatedAt)}</span>
                  </div>
                  <p className="mt-1 truncate text-xs text-zinc-300">{view.recruiter_name ? `HR/recruiter: ${view.recruiter_name}` : "HR/recruiter name not provided"}</p>
                  <p className="mt-0.5 truncate text-xs text-zinc-500">{view.recruiter_title || "Recruiter title not provided"} · Viewed {formatDateTime(view.viewed_at)}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[0.7rem] font-medium capitalize text-zinc-300">{view.portal_name}</span>
                    {view.searched_keywords && <span className="chip-in rounded-full border border-indigo-400/30 bg-indigo-400/10 px-2.5 py-0.5 text-[0.7rem] font-medium text-indigo-200" style={d(index)}>{view.searched_keywords}</span>}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className={`${PANEL} p-6 lg:col-span-5`} style={d(4)} aria-labelledby="keywords-title">
          <h2 id="keywords-title" className={`${display.className} border-b border-white/[0.07] pb-3 text-lg font-semibold text-white`}>Top searched keywords</h2>
          <ol className="mt-4 space-y-4">
            {isLoading ? Array.from({ length: 4 }, (_, index) => <li key={index} className="shimmer h-10 rounded-xl" aria-hidden="true" />) : topKeywords.length === 0 ? (
              <li className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-8 text-center text-sm text-zinc-500">No keyword data yet.</li>
            ) : topKeywords.map((item, index) => (
              <li key={index}>
                <div className="flex items-center gap-3 text-sm">
                  <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${index === 0 ? "bg-amber-400/20 text-amber-200" : "bg-white/[0.06] text-zinc-400"}`}>{index + 1}</span>
                  <span className="min-w-0 flex-1 truncate font-medium text-zinc-200">{item.searched_keywords}</span>
                  <span className="font-semibold tabular-nums text-emerald-300">{item.count}</span>
                </div>
                <div className="ml-9 mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.07]"><div className="bar-x h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400" style={{ ...d(index), width: `${(Number(item.count) / topCount) * 100}%`, boxShadow: "0 0 12px rgba(52,211,153,.6)" }} /></div>
              </li>
            ))}
          </ol>
        </section>

        <section className={`${PANEL} p-6 lg:col-span-12`} style={d(5)} aria-labelledby="weekly-title">
          <h2 id="weekly-title" className={`${display.className} border-b border-white/[0.07] pb-3 text-lg font-semibold text-white`}>Weekly activity</h2>
          {isLoading ? <div className="shimmer mt-5 h-48 rounded-xl" aria-hidden="true" /> : weeklyActivity.length === 0 ? (
            <p className="mt-5 rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-8 text-center text-sm text-zinc-500">No weekly activity data yet.</p>
          ) : (
            <div className="mt-5 flex h-48 items-end gap-2">
              {weeklyActivity.map((item, index) => {
                const height = Math.max(6, (item.count / maxWeekly) * 100);
                const dayLabel = new Date(item.date).toLocaleDateString("en-IN", { weekday: "short" });
                return (
                  <div key={index} className="flex-1 flex flex-col items-center gap-2">
                    <div className="bar-x w-full rounded-t-lg bg-gradient-to-t from-indigo-500 to-violet-400" style={{ ...d(index), height: `${height}%`, boxShadow: "0 0 12px rgba(129,140,248,.6)" }} />
                    <span className="text-xs text-zinc-500">{dayLabel}</span>
                    <span className="text-sm font-semibold text-white">{item.count}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className={`${PANEL} p-6 lg:col-span-6`} style={d(6)} aria-labelledby="portal-title">
          <h2 id="portal-title" className={`${display.className} border-b border-white/[0.07] pb-3 text-lg font-semibold text-white`}>Applications by portal</h2>
          {isLoading ? <div className="shimmer mt-5 h-40 rounded-xl" aria-hidden="true" /> : portalBreakdown.length === 0 ? (
            <p className="mt-5 rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-8 text-center text-sm text-zinc-500">No portal data yet.</p>
          ) : (
            <ul className="mt-5 space-y-3">
              {portalBreakdown.map((item, index) => (
                <li key={index}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-zinc-200">{item.portal}</span>
                    <span className="font-semibold tabular-nums text-white">{item.count}</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/[0.07]">
                    <div className="bar-x h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-400" style={{ ...d(index), width: `${(item.count / maxPortal) * 100}%`, boxShadow: "0 0 10px rgba(34,211,238,.6)" }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={`${PANEL} p-6 lg:col-span-6`} style={d(7)} aria-labelledby="status-title">
          <h2 id="status-title" className={`${display.className} border-b border-white/[0.07] pb-3 text-lg font-semibold text-white`}>Application status</h2>
          {isLoading ? <div className="shimmer mt-5 h-40 rounded-xl" aria-hidden="true" /> : statusBreakdown.length === 0 ? (
            <p className="mt-5 rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-8 text-center text-sm text-zinc-500">No status data yet.</p>
          ) : (
            <ul className="mt-5 space-y-3">
              {statusBreakdown.map((item, index) => {
                const statusColors: Record<string, string> = {
                  applied: "bg-emerald-400",
                  pending: "bg-amber-400",
                  failed: "bg-rose-400",
                  saved: "bg-sky-400",
                  skipped: "bg-zinc-400",
                };
                const color = statusColors[item.status] || "bg-zinc-400";
                return (
                  <li key={index}>
                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${color}`} />
                        <span className="font-medium text-zinc-200 capitalize">{item.status}</span>
                      </div>
                      <span className="font-semibold tabular-nums text-white">{item.count}</span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/[0.07]">
                      <div className={`bar-x h-full rounded-full ${color}`} style={{ ...d(index), width: `${(item.count / maxStatus) * 100}%`, boxShadow: `0 0 10px ${color.replace('bg-', 'rgba(').replace('400', '.6)')}` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
      </div>
    </ProtectedRoute>
  );
}