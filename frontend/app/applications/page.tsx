"use client";

import { useState, useEffect, useCallback, useRef, type CSSProperties } from "react";
import Sidebar from "@/components/dashboard/Sidebar";
import DashboardHeader from "@/components/dashboard/DashboardHeader";
import ProtectedRoute from "@/components/ProtectedRoute";
import { body, display } from "@/lib/fonts";

type Application = {
  application_id: number;
  status: string;
  match_score: number | null;
  applied_at: string | null;
  created_at: string;
  job_id: number;
  source: string;
  company_name: string;
  role_title: string;
  location: string | null;
  apply_url: string | null;
  skip_reason?: string | null;
};

type QueueStatus = {
  pending: Array<{
    application_id: number;
    company_name: string;
    role_title: string;
    source: string;
    created_at: string;
    fail_reason: string;
  }>;
  failed: Array<{
    application_id: number;
    company_name: string;
    role_title: string;
    source: string;
    created_at: string;
    fail_reason: string;
  }>;
  skipped: Array<{
    application_id: number;
    company_name: string;
    role_title: string;
    source: string;
    created_at: string;
    fail_reason: string;
  }>;
};

type DailyQuota = {
  used: number;
  total: number;
  remaining: number;
  percentage: number;
};

const STATUS_COLORS: Record<string, string> = {
  applied: "bg-emerald-400/15 text-emerald-300",
  saved: "bg-sky-400/15 text-sky-300",
  pending: "bg-amber-400/15 text-amber-300",
  failed: "bg-rose-400/15 text-rose-300",
  skipped: "bg-zinc-400/15 text-zinc-300",
};

const PANEL = "panel spot reveal";
const d = (n: number) => ({ "--i": n }) as CSSProperties;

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

export default function ApplicationsPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [applications, setApplications] = useState<Application[]>([]);
  const [queueStatus, setQueueStatus] = useState<QueueStatus>({ pending: [], failed: [], skipped: [] });
  const [dailyQuota, setDailyQuota] = useState<DailyQuota>({ used: 0, total: 20, remaining: 20, percentage: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exportError, setExportError] = useState("");
  const [queueDrawerOpen, setQueueDrawerOpen] = useState(false);

  useSpotlight();
  useReveal();

  // Filters
  const [search, setSearch] = useState("");
  const [portal, setPortal] = useState("");
  const [status, setStatus] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Pagination
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const fetchApplications = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        search,
        portal,
        status,
        date_from: dateFrom,
        date_to: dateTo,
        page: page.toString(),
        per_page: "8",
      });

      const response = await fetch(`/api/api_applications_history.php?${params}`, { cache: "no-store" });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || `Unable to load applications (${response.status})`);
      }

      setError("");
      setApplications(data.data.history.data);
      setQueueStatus(data.data.queue_status);
      setDailyQuota(data.data.daily_quota);
      setTotalPages(data.data.history.pagination.total_pages);
    } catch (error) {
      console.error("Error fetching applications:", error);
      setApplications([]);
      setTotalPages(1);
      setError(error instanceof Error ? error.message : "Unable to load applications.");
    } finally {
      setLoading(false);
    }
  }, [search, portal, status, dateFrom, dateTo, page]);

  useEffect(() => {
    // The callback updates state after the asynchronous request completes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchApplications();
  }, [fetchApplications]);

  const exportCSV = async () => {
    setExportError("");
    try {
      const params = new URLSearchParams({
        search,
        portal,
        status,
        date_from: dateFrom,
        date_to: dateTo,
        export: "csv",
      });

      const response = await fetch(`/api/api_applications_history.php?${params}`, { cache: "no-store" });

      if (!response.ok) {
        throw new Error(`Unable to export applications (${response.status})`);
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `applications_history_${new Date().toISOString().split("T")[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error("Error exporting CSV:", error);
      setExportError(error instanceof Error ? error.message : "Unable to export applications.");
    }
  };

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
        @keyframes swap { from { opacity: 0; transform: translateY(12px); filter: blur(4px); } to { opacity: 1; transform: translateY(0); filter: blur(0); } }
        @keyframes bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
        @keyframes spin { to { transform: rotate(360deg); } }
        .stage { background-color: #07090f; background-image: radial-gradient(900px 420px at 72% -8%, rgba(99,102,241,.16), transparent 70%), radial-gradient(rgba(255,255,255,.045) 1px, transparent 1px); background-size: auto, 24px 24px; }
        .panel { position: relative; border-radius: 22px; border: 1px solid rgba(255,255,255,.07); background: linear-gradient(180deg, rgba(255,255,255,.045), rgba(255,255,255,.015)); }
        .panel::before { content: ""; position: absolute; inset: -1px; border-radius: inherit; padding: 1px; pointer-events: none; opacity: 0; transition: opacity .3s; background: radial-gradient(240px circle at var(--mx, -200px) var(--my, -200px), rgba(129,140,248,.85), transparent 65%); -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude; }
        .panel:hover::before { opacity: 1; }
        .reveal { opacity: 0; transform: translateY(26px) scale(.985); transition: opacity .8s cubic-bezier(.2,.8,.2,1), transform .8s cubic-bezier(.2,.8,.2,1); transition-delay: calc(var(--i, 0) * 80ms); }
        .reveal.in { opacity: 1; transform: none; }
        .reveal:not(.in) :is(.bar-x, .live-dot, .ping-ring) { animation-play-state: paused; }
        .rise { animation: rise .6s cubic-bezier(.2,.8,.2,1) backwards; animation-delay: calc(var(--i, 0) * 70ms); }
        .live-dot { animation: liveDot 2s ease-in-out infinite; }
        .floaty { animation: floaty 12s ease-in-out infinite; }
        .ping-ring { animation: ping 2.4s ease-out infinite; }
        .bob { animation: bob 3s ease-in-out infinite; }
        .swap { animation: swap .5s cubic-bezier(.2,.8,.2,1); }
        .spinner { animation: spin .8s linear infinite; }
        .shimmer { background-image: linear-gradient(90deg, rgba(255,255,255,.04), rgba(255,255,255,.09), rgba(255,255,255,.04)); background-size: 400px 100%; animation: shimmer 1.6s linear infinite; }
        .bar-x { transform-origin: left; animation: growX 1s cubic-bezier(.2,.8,.2,1) backwards; }
        .sheen { position: relative; overflow: hidden; }
        .sheen::after { content: ""; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 30%, rgba(255,255,255,.35) 50%, transparent 70%); transform: translateX(-100%); animation: sheen 3.2s ease-in-out 1.5s infinite; }
        @media (prefers-reduced-motion: reduce) {
          .rise, .live-dot, .floaty, .ping-ring, .bob, .swap, .spinner, .shimmer, .bar-x, .sheen::after { animation: none; }
          .reveal { opacity: 1; transform: none; transition: none; }
        }
      `}</style>
        <Sidebar active="Applications" open={menuOpen} onClose={() => setMenuOpen(false)} />
        <DashboardHeader onMenu={() => setMenuOpen(true)} />

        <main className="mx-auto grid max-w-295 gap-4 px-5 py-5 sm:px-8 sm:py-6 lg:grid-cols-12 lg:content-start">
          {/* Daily Counter Header */}
          <section className={`${PANEL} relative overflow-hidden p-6 sm:p-8 lg:col-span-12`} style={d(0)} aria-labelledby="applications-heading">
            <span aria-hidden="true" className="floaty pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(99,102,241,0.22),transparent_70%)]" />
            <div className="relative flex items-center justify-between gap-8">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-zinc-300">
                  <span className="live-dot h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                  Application Tracker
                </span>
                <h1 id="applications-heading" className={`${display.className} mt-4 text-4xl font-semibold leading-[1.05] tracking-tight text-white sm:text-5xl`}>
                  Applied History
                </h1>
                <p className="mt-3 max-w-lg text-[0.95rem] leading-relaxed text-zinc-400">
                  Track all your job applications and monitor your daily quota
                </p>
              </div>
              <div className="flex items-center gap-6">
                <div className="text-right">
                  <p className="text-sm font-semibold text-zinc-500">Today</p>
                  <p className={`${display.className} text-3xl font-semibold leading-none text-white tabular-nums`}>
                    {dailyQuota.used}/{dailyQuota.total}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">Applications</p>
                </div>
                <button
                  onClick={() => setQueueDrawerOpen(true)}
                  className="sheen inline-flex h-10 items-center gap-2 rounded-full bg-indigo-500 px-5 text-sm font-semibold text-white shadow-[0_0_24px_-4px_rgba(99,102,241,0.7)] outline-none transition hover:bg-indigo-400 focus-visible:ring-4 focus-visible:ring-indigo-400/30 active:scale-95"
                >
                  Queue Status
                </button>
              </div>
            </div>
            <div className="mt-6 h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
              <div
                className="bar-x h-full rounded-full bg-gradient-to-r from-indigo-400 to-fuchsia-300"
                style={{ width: `${dailyQuota.percentage}%`, animationDelay: "0.3s" }}
              />
            </div>
          </section>

          {/* Filters */}
          <section className={`${PANEL} p-6 lg:col-span-12`} style={d(1)} aria-labelledby="filters-heading">
            <h2 id="filters-heading" className={`${display.className} text-lg font-semibold text-white`}>Filters</h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <input
                type="text"
                placeholder="Search company, role, location..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-sm text-white placeholder:text-zinc-600 outline-none transition-colors focus:border-indigo-400/60 focus:bg-white/[0.08]"
              />
              <select
                value={portal}
                onChange={(e) => setPortal(e.target.value)}
                className="rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-sm text-white outline-none transition-colors focus:border-indigo-400/60 focus:bg-white/[0.08]"
              >
                <option value="">All Portals</option>
                <option value="Naukri">Naukri</option>
                <option value="LinkedIn">LinkedIn</option>
                <option value="Indeed">Indeed</option>
                <option value="Glassdoor">Glassdoor</option>
              </select>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-sm text-white outline-none transition-colors focus:border-indigo-400/60 focus:bg-white/[0.08]"
              >
                <option value="">All Status</option>
                <option value="applied">Applied</option>
                <option value="saved">Saved</option>
                <option value="pending">Pending</option>
                <option value="failed">Failed</option>
                <option value="skipped">Skipped</option>
              </select>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-sm text-white outline-none transition-colors focus:border-indigo-400/60 focus:bg-white/[0.08]"
              />
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-sm text-white outline-none transition-colors focus:border-indigo-400/60 focus:bg-white/[0.08]"
              />
            </div>
            <div className="mt-4 flex items-center justify-between">
              <button
                onClick={() => {
                  setSearch("");
                  setPortal("");
                  setStatus("");
                  setDateFrom("");
                  setDateTo("");
                  setPage(1);
                }}
                className="text-sm text-indigo-300 hover:text-white transition-colors"
              >
                Clear Filters
              </button>
              <button
                onClick={exportCSV}
                className="rounded-xl border border-white/10 bg-white/[0.05] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/[0.08] hover:border-indigo-400/60"
              >
                Export to CSV
              </button>
            </div>
            {exportError && <p role="alert" className="mt-3 text-sm text-rose-300">{exportError}</p>}
          </section>

          {/* Applications Table */}
          {loading ? (
            <section className={`${PANEL} lg:col-span-12`} style={d(2)} aria-label="Loading">
              <div className="shimmer h-64 rounded-xl" aria-hidden="true" />
            </section>
          ) : error ? (
            <section className={`${PANEL} p-6 text-center lg:col-span-12`} style={d(2)} role="alert">
              <p className="text-sm text-rose-300">{error}</p>
              <button type="button" onClick={fetchApplications} className="mt-3 font-semibold text-indigo-300 hover:text-white transition-colors">
                Retry
              </button>
            </section>
          ) : (
            <section className={`${PANEL} overflow-hidden lg:col-span-12`} style={d(2)} aria-labelledby="table-heading">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[800px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-white/[0.07] bg-white/[0.02] text-zinc-400">
                      <th className="px-4 py-3 font-semibold">Company</th>
                      <th className="px-4 py-3 font-semibold">Role/Profile</th>
                      <th className="px-4 py-3 font-semibold">Portal</th>
                      <th className="px-4 py-3 font-semibold">Applied Date</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Job Link</th>
                    </tr>
                  </thead>
                  <tbody>
                    {applications.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-zinc-500">
                          No applications found
                        </td>
                      </tr>
                    ) : (
                      applications.map((app, index) => (
                        <tr key={app.application_id} className="rise border-b border-white/[0.04] last:border-0 hover:bg-white/[0.03] transition-colors" style={d(index)}>
                          <td className="px-4 py-3 font-semibold text-white">{app.company_name}</td>
                          <td className="px-4 py-3 text-zinc-300">{app.role_title}</td>
                          <td className="px-4 py-3 text-zinc-300">{app.source}</td>
                          <td className="px-4 py-3 text-zinc-300">
                            {app.applied_at ? new Date(app.applied_at).toLocaleString() : "N/A"}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2 py-1 text-xs font-semibold ${
                                STATUS_COLORS[app.status] || "bg-zinc-400/15 text-zinc-300"
                              }`}
                            >
                              {app.skip_reason
                                ? app.skip_reason.replace(/^Skipped: Job too old \(/, "Skipped (").replace(/\)$/, "")
                                : app.status.charAt(0).toUpperCase() + app.status.slice(1)}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            {app.apply_url ? (
                              <a
                                href={app.apply_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-indigo-300 hover:text-white transition-colors"
                              >
                                View Job
                              </a>
                            ) : (
                              <span className="text-zinc-600">N/A</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="lg:col-span-12 mt-4 flex items-center justify-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-sm text-white transition-colors hover:bg-white/[0.08] disabled:opacity-50 disabled:hover:bg-white/[0.05]"
              >
                Previous
              </button>
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNum;
                if (totalPages <= 5) {
                  pageNum = i + 1;
                } else if (page <= 3) {
                  pageNum = i + 1;
                } else if (page >= totalPages - 2) {
                  pageNum = totalPages - 4 + i;
                } else {
                  pageNum = page - 2 + i;
                }
                return (
                  <button
                    key={pageNum}
                    onClick={() => setPage(pageNum)}
                    className={`rounded-xl border px-3 py-2 text-sm transition-colors ${
                      page === pageNum
                        ? "border-indigo-400 bg-indigo-400 text-zinc-950"
                        : "border-white/10 bg-white/[0.05] text-white hover:bg-white/[0.08]"
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-sm text-white transition-colors hover:bg-white/[0.08] disabled:opacity-50 disabled:hover:bg-white/[0.05]"
              >
                Next
              </button>
            </div>
          )}
        </main>

        {/* Queue Status Drawer */}
        {queueDrawerOpen && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
            <div
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setQueueDrawerOpen(false)}
            />
            <div className="relative z-10 w-full max-w-lg rounded-t-2xl bg-[#0f1422] p-6 shadow-2xl sm:rounded-2xl border border-white/10">
              <div className="mb-4 flex items-center justify-between">
                <h2 className={`${display.className} text-xl font-semibold text-white`}>Queue Status</h2>
                <button
                  onClick={() => setQueueDrawerOpen(false)}
                  className="rounded-lg p-2 text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors"
                >
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
                </button>
              </div>

              <div className="space-y-4">
                {/* Pending Jobs */}
                <div>
                  <h3 className="mb-2 font-semibold text-white flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-amber-400" />
                    Pending Jobs ({queueStatus.pending.length})
                  </h3>
                  {queueStatus.pending.length === 0 ? (
                    <p className="text-sm text-zinc-500">No pending jobs</p>
                  ) : (
                    <div className="max-h-40 space-y-2 overflow-y-auto">
                      {queueStatus.pending.map((job, index) => (
                        <div
                          key={job.application_id}
                          className="rise rounded-xl border border-white/[0.07] bg-white/[0.03] p-3 hover:bg-white/[0.06] transition-colors"
                          style={d(index)}
                        >
                          <p className="font-semibold text-white">{job.role_title}</p>
                          <p className="text-sm text-zinc-400">
                            {job.company_name} · {job.source}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Failed Jobs */}
                <div>
                  <h3 className="mb-2 font-semibold text-white flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-rose-400" />
                    Failed Jobs ({queueStatus.failed.length})
                  </h3>
                  {queueStatus.failed.length === 0 ? (
                    <p className="text-sm text-zinc-500">No failed jobs</p>
                  ) : (
                    <div className="max-h-40 space-y-2 overflow-y-auto">
                      {queueStatus.failed.map((job, index) => (
                        <div
                          key={job.application_id}
                          className="rise rounded-xl border border-rose-400/20 bg-rose-400/5 p-3 hover:bg-rose-400/10 transition-colors"
                          style={d(index)}
                        >
                          <p className="font-semibold text-white">{job.role_title}</p>
                          <p className="text-sm text-zinc-400">
                            {job.company_name} · {job.source}
                          </p>
                          <p className="mt-1 text-xs text-rose-300">Reason: {job.fail_reason}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Skipped Jobs */}
                <div>
                  <h3 className="mb-2 font-semibold text-white flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-zinc-400" />
                    Skipped Jobs ({queueStatus.skipped.length})
                  </h3>
                  {queueStatus.skipped.length === 0 ? (
                    <p className="text-sm text-zinc-500">No skipped jobs</p>
                  ) : (
                    <div className="max-h-40 space-y-2 overflow-y-auto">
                      {queueStatus.skipped.map((job, index) => (
                        <div
                          key={job.application_id}
                          className="rise rounded-xl border border-white/[0.07] bg-white/[0.03] p-3 hover:bg-white/[0.06] transition-colors"
                          style={d(index)}
                        >
                          <p className="font-semibold text-white">{job.role_title}</p>
                          <p className="text-sm text-zinc-400">
                            {job.company_name} · {job.source}
                          </p>
                          <p className="mt-1 text-xs text-zinc-500">Reason: {job.fail_reason}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
