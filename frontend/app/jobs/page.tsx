"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import Sidebar from "@/components/dashboard/Sidebar";
import DashboardHeader from "@/components/dashboard/DashboardHeader";
import ProtectedRoute from "@/components/ProtectedRoute";
import { body, display } from "@/lib/fonts";
import { ApiRequestError, useDiscoverJobs, useJobs, useQueueJob, useSaveJob, type JobsFilters } from "@/lib/hooks/useJobs";

const SOURCE_OPTIONS = ["Naukri", "Indeed", "Internshala", "LinkedIn", "Apna", "Greenhouse", "Lever", "Ashby", "Adzuna"];
const DISCOVERY_PROVIDERS = [
  { id: "greenhouse", label: "Greenhouse", board: true },
  { id: "lever", label: "Lever", board: true },
  { id: "ashby", label: "Ashby", board: true },
  { id: "adzuna", label: "Adzuna", board: false },
];
const DAILY_DISCOVERY_ROLES = [
  "Frontend Developer",
  "Software Developer",
  "Full Stack Developer",
  "MERN Stack Developer",
  "Python Developer",
  "Backend Developer",
];
const DEFAULT_FILTERS: JobsFilters = { page: 1, per_page: 6, sort_by: "recent", source: [] };

/* Control-room look shared with the dashboard: ink background, one periwinkle accent, green/amber only for status. */
const PANEL = "panel spot reveal";
const FIELD = "border border-white/10 bg-white/[0.04] text-white outline-none placeholder:text-zinc-500 transition focus:border-indigo-400/70 focus:ring-4 focus:ring-indigo-400/15";
const d = (n: number) => ({ "--i": n }) as CSSProperties;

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

/* Sections fade and rise as they scroll into view (also picks up job cards added later). */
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

/* Counts up once; after that it follows the real value instantly so saving or queuing a job never makes it flicker. */
function JobStat({ label, value, hint, index, tone, path }: { label: string; value: number; hint: string; index: number; tone: string; path: string }) {
  const [ref, seen] = useInView<HTMLElement>();
  const count = useCountUp(seen ? value : 0, 900, 120 + index * 90);
  const [live, setLive] = useState(false);
  useEffect(() => {
    if (!seen) return;
    const timer = window.setTimeout(() => setLive(true), 1500);
    return () => window.clearTimeout(timer);
  }, [seen]);
  return (
    <article ref={ref} className="group bg-[#0b0f18] p-5 transition-colors hover:bg-[#0f1422]">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-zinc-400">{label}</p>
        <svg viewBox="0 0 24 24" className={`h-[18px] w-[18px] transition-transform duration-300 group-hover:scale-125 ${tone}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
      </div>
      <p className={`${display.className} mt-4 text-5xl font-semibold leading-none tracking-tight text-white tabular-nums`}>{live ? value : count}</p>
      <p className="mt-2 text-xs text-zinc-500">{hint}</p>
    </article>
  );
}

function ScoreRing({ score }: { score: number | null }) {
  const normalized = score === null ? null : Math.max(0, Math.min(100, score));
  const color = normalized !== null && normalized >= 80 ? "#34d399" : "#fbbf24";
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <span className="relative grid h-11 w-11 shrink-0 place-items-center" aria-label={normalized === null ? "Match score not available" : `${normalized}% match`} role="img">
      <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="20" cy="20" r="17" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="3" />
        <circle cx="20" cy="20" r="17" fill="none" stroke={color} strokeWidth="3" strokeDasharray={`${ready && normalized !== null ? normalized * 1.068 : 0} 106.8`} strokeLinecap="round" className="motion-reduce:!transition-none" style={{ transition: "stroke-dasharray 1.1s cubic-bezier(.2,.8,.2,1)", filter: `drop-shadow(0 0 3px ${color})` }} />
      </svg>
      <span className="text-[0.7rem] font-bold tabular-nums text-white">{normalized ?? "—"}</span>
    </span>
  );
}

function JobSkeleton() {
  return <div className="shimmer h-28 rounded-[22px] border border-white/[0.07] bg-white/[0.02]" aria-hidden="true" />;
}

function postedLabel(value: string | null) {
  if (!value) return "Posting date not listed";
  const date = new Date(value.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return "Posting date not listed";
  const days = Math.floor((Date.now() - date.getTime()) / 86400000);
  if (days <= 0) return "Posted today";
  if (days === 1) return "Posted yesterday";
  if (days < 7) return `Posted ${days} days ago`;
  return `Posted ${date.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`;
}

function salaryLabel(minValue: number | string | null, maxValue: number | string | null) {
  const min = minValue === null ? null : Number(minValue);
  const max = maxValue === null ? null : Number(maxValue);
  const validMin = min !== null && Number.isFinite(min) && min > 0 ? min : null;
  const validMax = max !== null && Number.isFinite(max) && max > 0 ? max : null;
  const format = (value: number) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(value);

  if (validMin !== null && validMax !== null) {
    return Math.abs(validMin - validMax) < 0.01
      ? `${format(validMin)} LPA`
      : `${format(validMin)}-${format(validMax)} LPA`;
  }
  if (validMin !== null) return `From ${format(validMin)} LPA`;
  if (validMax !== null) return `Up to ${format(validMax)} LPA`;
  return "Salary not listed";
}

/* How the jobs on this page spread across match quality. */
function MatchSpread({ scores }: { scores: number[] }) {
  const buckets = [
    { label: "90+", n: scores.filter((s) => s >= 90).length, color: "bg-emerald-400" },
    { label: "80-89", n: scores.filter((s) => s >= 80 && s < 90).length, color: "bg-emerald-300/60" },
    { label: "70-79", n: scores.filter((s) => s >= 70 && s < 80).length, color: "bg-amber-400" },
    { label: "Below 70", n: scores.filter((s) => s < 70).length, color: "bg-zinc-500" },
  ];
  const total = Math.max(1, scores.length);
  return (
    <section className={`${PANEL} p-4`} style={d(0)} aria-label="Match quality on this page">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className={`${display.className} text-sm font-semibold text-white`}>Match quality on this page</h2>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {buckets.map((bucket) => (
            <span key={bucket.label} className="inline-flex items-center gap-1.5 text-xs text-zinc-400"><span className={`h-1.5 w-1.5 rounded-full ${bucket.color}`} aria-hidden="true" />{bucket.label} <b className="font-semibold tabular-nums text-white">{bucket.n}</b></span>
          ))}
        </div>
      </div>
      <div className="mt-3 flex h-2 gap-1 overflow-hidden rounded-full bg-white/[0.06]" role="img" aria-label="Distribution of match scores">
        {buckets.map((bucket, i) => bucket.n > 0 && (
          <span key={bucket.label} className={`bar-x sheen h-full rounded-full transition-[width] duration-700 ${bucket.color}`} style={{ width: `${(bucket.n / total) * 100}%`, animationDelay: `${0.2 + i * 0.12}s` }} />
        ))}
      </div>
    </section>
  );
}

export default function JobsPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [filters, setFilters] = useState<JobsFilters>(DEFAULT_FILTERS);
  const [searchInput, setSearchInput] = useState("");
  const [initialized, setInitialized] = useState(false);
  const [dailyDiscoveryStatus, setDailyDiscoveryStatus] = useState("");
  const dailyDiscoveryStarted = useRef(false);
  const jobsQuery = useJobs(filters, initialized);
  const saveJob = useSaveJob();
  const queueJob = useQueueJob();
  const discoverJobs = useDiscoverJobs();
  const [selectedProviders, setSelectedProviders] = useState(["greenhouse", "lever", "ashby"]);
  const [boardInputs, setBoardInputs] = useState({ greenhouse: "", lever: "", ashby: "", adzuna: "gb" });
  const jobs = jobsQuery.data?.jobs ?? [];
  useSpotlight();
  useReveal();

  useEffect(() => {
    if (!initialized || dailyDiscoveryStarted.current) return;
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const storageKey = "jobpilot-daily-discovery-date";
    if (window.localStorage.getItem(storageKey) === today) return;

    dailyDiscoveryStarted.current = true;
    window.localStorage.setItem(storageKey, today);
    setDailyDiscoveryStatus("Searching today's latest India jobs...");

    void (async () => {
      let total = 0;
      let providerUnavailable = false;
      try {
        for (const query of DAILY_DISCOVERY_ROLES) {
          const result = await discoverJobs.mutateAsync({
            query,
            providers: ["adzuna"],
            boards: { adzuna: ["in"] },
            max_results: 10,
          });
          total += result.discovered;
          providerUnavailable ||= result.providers.some((provider) => provider.status !== "complete");
        }
        setDailyDiscoveryStatus(
          total > 0
            ? `Daily search added or refreshed ${total} India jobs across ${DAILY_DISCOVERY_ROLES.length} roles.`
            : providerUnavailable
              ? "Daily job source unavailable. Check that ADZUNA_APP_ID and ADZUNA_APP_KEY are set in backend/.env."
              : "No new matching jobs were returned today.",
        );
      } catch (error) {
        window.localStorage.removeItem(storageKey);
        setDailyDiscoveryStatus(
          error instanceof Error ? `Daily job search failed: ${error.message}` : "Daily job search failed.",
        );
      }
    })();
  }, [initialized, discoverJobs.mutateAsync]);

  const stats = [
    { label: "Matching roles", value: jobsQuery.data?.total ?? 0, hint: "across all pages", tone: "text-sky-400", path: "M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8ZM9 6V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V6M3 13h18" },
    { label: "Strong matches", value: jobs.filter((job) => job.match_score !== null && Number(job.match_score) >= 80).length, hint: "80%+ on this page", tone: "text-emerald-400", path: "m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z" },
    { label: "Saved", value: jobs.filter((job) => job.is_saved).length, hint: "on this page", tone: "text-violet-400", path: "M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z" },
    { label: "In queue", value: jobs.filter((job) => job.is_queued).length, hint: "waiting for your approval", tone: "text-amber-400", path: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3 2" },
  ];

  function discover(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const boards = Object.fromEntries(Object.entries(boardInputs).map(([provider, value]) => [
      provider,
      value.split(",").map((board) => board.trim()).filter(Boolean),
    ]));
    discoverJobs.mutate({ query: searchInput.trim(), providers: selectedProviders, boards });
  }

  function queueErrorMessage(error: Error) {
    if (error instanceof ApiRequestError && error.status === 429) {
      const hours = error.payload.retry_after_hours;
      return `Daily application limit reached. Resets in ${typeof hours === "number" ? hours : "a few"} hours.`;
    }
    return error.message;
  }

  useEffect(() => {
    function readUrlFilters() {
      const params = new URLSearchParams(window.location.search);
      const sources = params.getAll("source[]").flatMap((value) => value.split(",")).map((value) => value.trim()).filter(Boolean);
      const query = params.get("q") ?? "";
      setSearchInput(query);
      setFilters({
        q: query,
        location: params.get("location") ?? "",
        salary_min: Number(params.get("salary_min") ?? 0) || undefined,
        salary_max: Number(params.get("salary_max") ?? "") || undefined,
        source: sources,
        min_match: Number(params.get("min_match") ?? 0) || undefined,
        hide_applied: params.get("hide_applied") === "true",
        page: Math.max(1, Number(params.get("page") ?? 1)),
        per_page: Math.min(6, Math.max(1, Number(params.get("per_page") ?? 6))),
        sort_by: (params.get("sort_by") as JobsFilters["sort_by"]) || "recent",
      });
      setInitialized(true);
    }
    readUrlFilters();
    window.addEventListener("popstate", readUrlFilters);
    return () => window.removeEventListener("popstate", readUrlFilters);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFilters((current) => ({ ...current, q: searchInput.trim() || undefined, page: 1 }));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!initialized) return;
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value === undefined || value === null || value === "" || key === "source" || key === "page" || key === "per_page") return;
      if (key === "hide_applied" && value === false) return;
      params.set(key, String(value));
    });
    filters.source?.forEach((source) => params.append("source[]", source));
    if (filters.page && filters.page > 1) params.set("page", String(filters.page));
    if (filters.per_page && filters.per_page !== 6) params.set("per_page", String(filters.per_page));
    const query = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
  }, [filters, initialized]);

  function updateFilters(patch: Partial<JobsFilters>) {
    setFilters((current) => ({ ...current, ...patch, page: 1 }));
  }

  function toggleSource(source: string) {
    const sources = filters.source ?? [];
    updateFilters({ source: sources.includes(source) ? sources.filter((item) => item !== source) : [...sources, source] });
  }

  function clearFilters() {
    setSearchInput("");
    setFilters(DEFAULT_FILTERS);
  }

  return (
    <ProtectedRoute>
      <div className={`${body.className} stage min-h-screen text-zinc-100 lg:pl-[220px]`}>
      <style>{`
        @keyframes rise { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes liveDot { 0%, 100% { opacity: 1; box-shadow: 0 0 0 0 rgba(52,211,153,.6); } 50% { opacity: .6; box-shadow: 0 0 0 6px rgba(52,211,153,0); } }
        @keyframes floaty { 0%, 100% { transform: translate(0, 0); } 50% { transform: translate(-22px, 18px); } }
        @keyframes shimmer { from { background-position: -400px 0; } to { background-position: 400px 0; } }
        @keyframes growX { from { transform: scaleX(0); } to { transform: scaleX(1); } }
        @keyframes sheen { to { transform: translateX(100%); } }
        @keyframes ping { from { transform: scale(1); opacity: .8; } to { transform: scale(2.1); opacity: 0; } }
        @keyframes indet { from { transform: translateX(-100%); } to { transform: translateX(260%); } }
        @keyframes bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
        .stage { background-color: #07090f; background-image: radial-gradient(900px 420px at 72% -8%, rgba(99,102,241,.16), transparent 70%), radial-gradient(rgba(255,255,255,.045) 1px, transparent 1px); background-size: auto, 24px 24px; }
        .panel { position: relative; border-radius: 22px; border: 1px solid rgba(255,255,255,.07); background: linear-gradient(180deg, rgba(255,255,255,.045), rgba(255,255,255,.015)); }
        .panel::before { content: ""; position: absolute; inset: -1px; border-radius: inherit; padding: 1px; pointer-events: none; opacity: 0; transition: opacity .3s; background: radial-gradient(240px circle at var(--mx, -200px) var(--my, -200px), rgba(129,140,248,.85), transparent 65%); -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude; }
        .panel:hover::before { opacity: 1; }
        .reveal { opacity: 0; transform: translateY(26px) scale(.985); transition: opacity .8s cubic-bezier(.2,.8,.2,1), transform .8s cubic-bezier(.2,.8,.2,1); transition-delay: calc(var(--i, 0) * 80ms); }
        .reveal.in { opacity: 1; transform: none; }
        .reveal:not(.in) :is(.bar-x, .live-dot, .ping-ring) { animation-play-state: paused; }
        .live-dot { animation: liveDot 2s ease-in-out infinite; }
        .floaty { animation: floaty 12s ease-in-out infinite; }
        .ping-ring { animation: ping 2.4s ease-out infinite; }
        .bob { animation: bob 3s ease-in-out infinite; }
        .indet { animation: indet 1.2s ease-in-out infinite; }
        .shimmer { background-image: linear-gradient(90deg, rgba(255,255,255,.04), rgba(255,255,255,.09), rgba(255,255,255,.04)); background-size: 400px 100%; animation: shimmer 1.6s linear infinite; }
        .bar-x { transform-origin: left; animation: growX 1s cubic-bezier(.2,.8,.2,1) backwards; }
        .sheen { position: relative; overflow: hidden; }
        .sheen::after { content: ""; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 30%, rgba(255,255,255,.35) 50%, transparent 70%); transform: translateX(-100%); animation: sheen 3.2s ease-in-out 1.5s infinite; }
        .accent-bar { transition: opacity .3s; }
        .job-card:hover .accent-bar { opacity: 1; }
        @media (prefers-reduced-motion: reduce) {
          .live-dot, .floaty, .ping-ring, .bob, .indet, .shimmer, .bar-x, .sheen::after { animation: none; }
          .reveal { opacity: 1; transform: none; transition: none; }
        }
      `}</style>

      <Sidebar active="Job Feed" open={menuOpen} onClose={() => setMenuOpen(false)} />
      <DashboardHeader onMenu={() => setMenuOpen(true)} />

      <main className="mx-auto flex max-w-295 flex-col gap-4 px-5 py-5 sm:px-8 sm:py-6">
        <div className="reveal flex flex-wrap items-end justify-between gap-4" style={d(0)}>
          <div>
            <h1 className={`${display.className} text-[1.65rem] font-semibold leading-tight tracking-tight text-white sm:text-[1.85rem]`}>Job Feed</h1>
            <p className="mt-1 flex items-center gap-2 text-sm text-zinc-400" aria-live="polite">
              <span className={`h-1.5 w-1.5 rounded-full ${jobsQuery.isFetching ? "bg-amber-400" : "live-dot bg-emerald-400"}`} aria-hidden="true" />
              {jobsQuery.isFetching ? "Updating results…" : `${jobsQuery.data?.total ?? 0} matching roles`}
            </p>
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <label className="relative min-w-0 flex-1 sm:w-[260px] sm:flex-none">
              <span className="sr-only">Search job role, skill, or company</span>
              <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4 4" /></svg>
              <input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search role, company" className={`h-10 w-full rounded-full pl-10 pr-4 text-sm ${FIELD}`} />
            </label>
            <label>
              <span className="sr-only">Sort jobs</span>
              <select value={filters.sort_by ?? "match"} onChange={(event) => updateFilters({ sort_by: event.target.value as JobsFilters["sort_by"] })} className={`h-10 rounded-full px-4 text-sm font-semibold [color-scheme:dark] ${FIELD}`}>
                <option value="match" className="bg-[#0b0f18] text-white">Sort: Best match</option>
                <option value="salary" className="bg-[#0b0f18] text-white">Sort: Salary</option>
                <option value="recent" className="bg-[#0b0f18] text-white">Newest first</option>
              </select>
            </label>
          </div>
        </div>

        <section aria-label="Summary" className="reveal relative grid grid-cols-2 gap-px overflow-hidden rounded-[22px] border border-white/[0.07] bg-white/[0.07] lg:grid-cols-4" style={d(1)}>
          {stats.map((stat, index) => <JobStat key={stat.label} {...stat} index={index} />)}
        </section>

        <form onSubmit={discover} className={`${PANEL} relative overflow-hidden p-4 sm:p-5`} style={d(2)}>
          {discoverJobs.isPending && (
            <span aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5 overflow-hidden"><span className="indet block h-full w-2/5 bg-gradient-to-r from-transparent via-emerald-400 to-transparent" /></span>
          )}
          <span aria-hidden="true" className="floaty pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full bg-emerald-500/15 blur-3xl" />
          <div className="relative">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h2 className={`${display.className} text-base font-semibold text-white`}>Discover from public job feeds</h2><p className="mt-0.5 text-xs text-zinc-500">Search bounded public feeds; applications still require your approval.</p><p className="mt-1 text-xs text-zinc-400">India jobs are searched once per day for six developer roles when this feed is opened. Set ADZUNA_APP_ID and ADZUNA_APP_KEY in backend/.env. For Naukri, LinkedIn, Indeed, and Internshala, use “Add jobs from this page” in the extension.</p></div>
              <button type="submit" disabled={discoverJobs.isPending || selectedProviders.length === 0} className="sheen h-9 rounded-full bg-emerald-500 px-4 text-xs font-semibold text-white shadow-[0_0_24px_-4px_rgba(16,185,129,0.7)] outline-none transition hover:bg-emerald-400 focus-visible:ring-2 focus-visible:ring-emerald-300 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none">{discoverJobs.isPending ? "Searching…" : "Discover jobs"}</button>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Discovery sources">
              {DISCOVERY_PROVIDERS.map((provider) => {
                const active = selectedProviders.includes(provider.id);
                return <button key={provider.id} type="button" aria-pressed={active} onClick={() => setSelectedProviders((current) => active ? current.filter((item) => item !== provider.id) : [...current, provider.id])} className={`rounded-full border px-3 py-1.5 text-xs font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-emerald-400/60 ${active ? "border-emerald-400/30 bg-emerald-400/15 text-emerald-300" : "border-transparent bg-white/[0.05] text-zinc-400 hover:text-white"}`}>{provider.label}</button>;
              })}
            </div>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
              {DISCOVERY_PROVIDERS.map((provider) => <label key={provider.id} className="text-xs font-semibold text-zinc-400">{provider.board ? `${provider.label} board slugs` : "Adzuna country code"}<input value={boardInputs[provider.id as keyof typeof boardInputs]} onChange={(event) => setBoardInputs((current) => ({ ...current, [provider.id]: event.target.value }))} placeholder={provider.board ? "e.g. acme, example" : "gb"} className={`mt-1 h-9 w-full rounded-lg px-3 text-xs font-normal focus:!border-emerald-400/60 focus:!ring-emerald-400/10 ${FIELD}`} /></label>)}
            </div>
            {discoverJobs.isError && <p role="alert" className="mt-3 text-xs font-medium text-rose-300">{discoverJobs.error.message}</p>}
            {discoverJobs.data && <p role="status" className="mt-3 text-xs text-emerald-300">Found {discoverJobs.data.discovered} matching jobs. {discoverJobs.data.providers.map((provider) => `${provider.source}: ${provider.status} (${provider.count})`).join(" · ")}</p>}
            {dailyDiscoveryStatus && <p role="status" className="mt-3 text-xs text-zinc-300">{dailyDiscoveryStatus}</p>}
          </div>
        </form>

        {queueJob.isError && <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-2.5 text-sm text-rose-300">{queueErrorMessage(queueJob.error)}</p>}

        <div className="grid items-start gap-4 lg:grid-cols-[200px_minmax(0,1fr)] xl:grid-cols-[228px_minmax(0,1fr)]">
          <aside className={`${PANEL} p-4`} style={d(3)} aria-label="Job filters">
            <div className="mb-4 flex items-center justify-between">
              <h2 className={`${display.className} text-base font-semibold text-white`}>Filters</h2>
              <button type="button" onClick={clearFilters} className="rounded-md px-1.5 py-0.5 text-xs font-semibold text-indigo-300 outline-none transition-colors hover:bg-white/5 hover:text-white focus-visible:ring-2 focus-visible:ring-indigo-400/50">Clear</button>
            </div>

            <label className="block text-xs font-medium text-zinc-400">Location
              <input value={filters.location ?? ""} onChange={(event) => updateFilters({ location: event.target.value })} placeholder="Delhi NCR, Remote" className={`mt-1.5 h-9 w-full rounded-lg px-3 text-xs ${FIELD}`} />
            </label>

            <fieldset className="mt-4">
              <legend className="text-xs font-medium text-zinc-400">Salary (LPA)</legend>
              <div className="mt-2 flex items-center gap-2 text-[0.68rem] tabular-nums text-zinc-500">
                <label className="flex-1">Min <span className="float-right font-semibold text-zinc-200">{filters.salary_min ?? 0}</span><input type="range" min="0" max="30" step="1" value={filters.salary_min ?? 0} onChange={(event) => updateFilters({ salary_min: Number(event.target.value) || undefined })} aria-label="Minimum salary in LPA" className="mt-1.5 block h-1.5 w-full cursor-pointer accent-indigo-400" /></label>
                <span aria-hidden="true">to</span>
                <label className="flex-1">Max <span className="float-right font-semibold text-zinc-200">{filters.salary_max ?? 30}</span><input type="range" min="0" max="30" step="1" value={filters.salary_max ?? 30} onChange={(event) => updateFilters({ salary_max: Number(event.target.value) || undefined })} aria-label="Maximum salary in LPA" className="mt-1.5 block h-1.5 w-full cursor-pointer accent-indigo-400" /></label>
              </div>
            </fieldset>

            <fieldset className="mt-4">
              <legend className="text-xs font-medium text-zinc-400">Sources</legend>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {SOURCE_OPTIONS.map((source) => {
                  const active = (filters.source ?? []).includes(source);
                  return <button key={source} type="button" aria-pressed={active} onClick={() => toggleSource(source)} className={`rounded-full border px-2.5 py-1 text-[0.68rem] font-medium outline-none transition focus-visible:ring-2 focus-visible:ring-indigo-400/50 ${active ? "border-indigo-400/40 bg-indigo-400/15 text-indigo-200 shadow-[0_0_14px_-4px_rgba(129,140,248,0.8)]" : "border-transparent bg-white/[0.05] text-zinc-400 hover:text-white"}`}>{source}</button>;
                })}
              </div>
            </fieldset>

            <label className="mt-4 block text-xs font-medium text-zinc-400">Min match score
              <div className={`mt-1.5 flex h-9 items-center rounded-lg px-3 focus-within:border-indigo-400/70 focus-within:ring-4 focus-within:ring-indigo-400/15 ${FIELD.replace("focus:border-indigo-400/70 focus:ring-4 focus:ring-indigo-400/15", "")}`}><input type="number" min="0" max="100" value={filters.min_match ?? 0} onChange={(event) => updateFilters({ min_match: Math.max(0, Math.min(100, Number(event.target.value))) || undefined })} className="w-full bg-transparent text-xs text-white outline-none" /><span className="text-xs text-zinc-500">%</span></div>
            </label>

            <div className="mt-4 space-y-2.5">
              <label className="flex cursor-pointer items-center justify-between gap-3 text-xs font-medium text-zinc-300">Hide applied<input type="checkbox" checked={filters.hide_applied ?? false} onChange={(event) => updateFilters({ hide_applied: event.target.checked })} className="peer sr-only" /><span className={`relative h-[19px] w-[34px] rounded-full transition-colors after:absolute after:left-[3px] after:top-[3px] after:h-[13px] after:w-[13px] after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-400 ${filters.hide_applied ? "bg-emerald-500 shadow-[0_0_14px_-2px_rgba(16,185,129,0.8)] after:translate-x-[15px]" : "bg-white/15"}`} /></label>
            </div>
          </aside>

          <section aria-label="Matching jobs" className="min-w-0 space-y-3">
            {!initialized || jobsQuery.isLoading ? Array.from({ length: 4 }, (_, index) => <JobSkeleton key={index} />) : null}
            {jobsQuery.isError && <div role="alert" className="rounded-[22px] border border-rose-400/25 bg-rose-400/10 p-5 text-sm text-rose-300">Jobs could not be loaded. <button type="button" onClick={() => jobsQuery.refetch()} className="font-semibold underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300">Retry</button></div>}
            {saveJob.isError && <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/10 p-3 text-sm text-rose-300">Could not update saved job. Please retry.</p>}
            {!jobsQuery.isError && jobs.some((job) => job.match_score !== null) && <MatchSpread scores={jobs.flatMap((job) => job.match_score === null ? [] : [Number(job.match_score)])} />}
            {!jobsQuery.isError && jobs.map((job, index) => {
              const match = job.match_score === null ? null : Number(job.match_score);
              return (
                <article key={job.id} className={`${PANEL} job-card grid grid-cols-[44px_minmax(0,1fr)] items-center gap-x-3 gap-y-3 p-3.5 sm:grid-cols-[44px_minmax(0,1fr)_auto] sm:px-4`} style={d(index % 6)}>
                  <span aria-hidden="true" className={`accent-bar pointer-events-none absolute inset-y-4 left-0 w-0.5 rounded-full opacity-60 ${match !== null && match >= 80 ? "bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.9)]" : "bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.9)]"}`} />
                  <ScoreRing score={match} />
                  <div className="min-w-0">
                    <h2 className={`${display.className} truncate text-[0.95rem] font-semibold leading-tight text-white`}>{job.role_title}</h2>
                    <p className="mt-0.5 truncate text-xs text-zinc-500">{[job.company_name, job.location, salaryLabel(job.salary_min_lpa, job.salary_max_lpa)].filter(Boolean).join(" · ")}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {job.skills.map((skill) => <span key={skill} className="rounded-full bg-indigo-400/12 px-2 py-0.5 text-[0.66rem] font-medium text-indigo-200">{skill}</span>)}
                      <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[0.66rem] font-semibold text-zinc-300">{job.source}</span>
                      <span className="text-[0.66rem] text-zinc-500">{postedLabel(job.posted_at)}</span>
                    </div>
                  </div>
                  <div className="col-start-2 flex items-center justify-end gap-2 sm:col-start-auto">
                    <button type="button" onClick={() => saveJob.mutate({ jobId: job.id, saved: job.is_saved })} disabled={saveJob.isPending} aria-pressed={job.is_saved} className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-indigo-400/50 disabled:opacity-60 ${job.is_saved ? "border-indigo-400/40 bg-indigo-400/15 text-indigo-200" : "border-white/15 text-zinc-300 hover:border-indigo-400/40 hover:bg-white/[0.06] hover:text-white"}`}>
                      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill={job.is_saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z" /></svg>
                      {job.is_saved ? "Saved" : "Save"}
                    </button>
                    <button type="button" onClick={() => queueJob.mutate(job.id)} disabled={queueJob.isPending || job.is_queued} className={`h-8 rounded-full px-3.5 text-xs font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-emerald-300 disabled:cursor-not-allowed ${job.is_queued ? "bg-white/10 text-zinc-400" : "sheen bg-emerald-500 text-white shadow-[0_0_20px_-4px_rgba(16,185,129,0.7)] hover:bg-emerald-400 disabled:opacity-70"}`}>{job.is_queued ? "Queued" : queueJob.isPending ? "Queuing…" : "Add to Queue"}</button>
                  </div>
                </article>
              );
            })}
            {!jobsQuery.isLoading && !jobsQuery.isError && jobs.length === 0 && (
              <div className="grid min-h-56 place-items-center rounded-[22px] border border-dashed border-white/10 bg-white/[0.02] px-5 py-8 text-center">
                <div className="flex flex-col items-center">
                  <span className="bob relative grid h-14 w-14 place-items-center rounded-full bg-indigo-400/15 text-indigo-200">
                    <span className="ping-ring absolute inset-0 rounded-full border border-indigo-400/50" aria-hidden="true" />
                    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4 4" /></svg>
                  </span>
                  <p className={`${display.className} mt-4 font-semibold text-white`}>No jobs match these filters</p>
                  <p className="mt-1 text-sm text-zinc-500">Try widening your search or clearing some filters.</p>
                  <button type="button" onClick={clearFilters} className="mt-3 rounded-full px-4 py-2 text-xs font-semibold text-indigo-300 outline-none transition-colors hover:bg-white/5 hover:text-white focus-visible:ring-2 focus-visible:ring-indigo-400/50">Clear filters</button>
                </div>
              </div>
            )}
            {jobsQuery.data && jobsQuery.data.total_pages > 1 && <nav aria-label="Job pages" className="flex items-center justify-between rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3"><button type="button" disabled={filters.page === 1} onClick={() => setFilters((current) => ({ ...current, page: Math.max(1, (current.page ?? 1) - 1) }))} className="rounded-full border border-white/15 px-4 py-2 text-sm text-zinc-200 transition-colors hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:opacity-40">Previous</button><span className="text-sm text-zinc-400">Page {jobsQuery.data.page} of {jobsQuery.data.total_pages}</span><button type="button" disabled={jobsQuery.data.page >= jobsQuery.data.total_pages} onClick={() => setFilters((current) => ({ ...current, page: (current.page ?? 1) + 1 }))} className="rounded-full border border-white/15 px-4 py-2 text-sm text-zinc-200 transition-colors hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:opacity-40">Next</button></nav>}
          </section>
        </div>
      </main>

      </div>
    </ProtectedRoute>
  );
}