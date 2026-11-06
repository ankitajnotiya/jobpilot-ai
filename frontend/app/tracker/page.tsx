"use client";

import { useState, useEffect, type CSSProperties } from "react";
import Sidebar from "@/components/dashboard/Sidebar";
import DashboardHeader from "@/components/dashboard/DashboardHeader";
import ProtectedRoute from "@/components/ProtectedRoute";
import { body, display } from "@/lib/fonts";

type TrackerItem = { id: number; role: string; company: string; source?: string; note?: string; status?: "Offer" | "Rejected" };
type Stage = { name: string; count: number; items: TrackerItem[] };
type PortalActivity = {
  id: number;
  portal_name: string;
  event_type: string;
  event_text: string | null;
  viewed_at: string;
};

const INITIAL_STAGES: Stage[] = [
  { name: "Saved", count: 8, items: [{ id: 1, role: "UI Engineer", company: "Swiggy" }, { id: 2, role: "React Dev", company: "CRED" }] },
  { name: "Applied", count: 63, items: [{ id: 3, role: "React Developer", company: "Zomato", source: "LinkedIn" }, { id: 4, role: "Full Stack", company: "Paytm", source: "Naukri" }, { id: 5, role: "Frontend Dev", company: "Razorpay", source: "ATS" }] },
  { name: "Viewed / Shortlisted", count: 9, items: [{ id: 6, role: "Laravel Dev", company: "Zoho" }, { id: 7, role: "Web Dev", company: "Pixel Agency" }] },
  { name: "Interview", count: 4, items: [{ id: 8, role: "Frontend Eng", company: "Flipkart", note: "Round 2 · Tue 11am" }, { id: 9, role: "React Dev", company: "Groww", note: "HR call · Thu" }] },
  { name: "Offer / Rejected", count: 2, items: [{ id: 10, role: "SDE-1", company: "Startup X", status: "Offer" }, { id: 11, role: "Developer", company: "ABC Corp", status: "Rejected" }] },
];

const STATUS_STYLE = { Offer: "bg-emerald-400/15 text-emerald-300", Rejected: "bg-rose-400/15 text-rose-300" };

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

export default function TrackerPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [tableView, setTableView] = useState(false);
  const [notice, setNotice] = useState("");
  const [portalActivity, setPortalActivity] = useState<PortalActivity[]>([]);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState("");
  const applications = INITIAL_STAGES.flatMap((stage) => stage.items.map((item) => ({ ...item, stage: stage.name })));

  useSpotlight();
  useReveal();

  useEffect(() => {
    let active = true;
    const loadPortalActivity = async () => {
      try {
        const response = await fetch("/api/api_analytics_recruiter_views.php?limit=100", { cache: "no-store" });
        const result: { success?: boolean; data?: PortalActivity[]; error?: string } = await response.json();
        if (!response.ok || !result.success || !Array.isArray(result.data)) {
          throw new Error(result.error || `Activity request failed (${response.status})`);
        }
        if (active) {
          setPortalActivity(result.data);
          setActivityError("");
        }
      } catch (error) {
        if (active) setActivityError(error instanceof Error ? error.message : "Could not load portal activity");
      } finally {
        if (active) setActivityLoading(false);
      }
    };

    void loadPortalActivity();
    const interval = window.setInterval(loadPortalActivity, 30000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  function exportCsv() {
    const rows = [["Role", "Company", "Stage", "Source", "Status"], ...applications.map((item) => [item.role, item.company, item.stage, item.source ?? "", item.status ?? ""])];
    const csv = rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "jobpilot-application-tracker.csv";
    link.click();
    URL.revokeObjectURL(url);
    setNotice("Tracker exported as CSV.");
  }

  return (
    <ProtectedRoute>
      <div className={`${body.className} stage min-h-screen text-zinc-100 lg:pl-[220px]`}>
      <style>{`
        @keyframes rise { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes liveDot { 0%, 100% { opacity: 1; box-shadow: 0 0 0 0 rgba(52,211,153,.6); } 50% { opacity: .6; box-shadow: 0 0 0 6px rgba(52,211,153,0); } }
        @keyframes floaty { 0%, 100% { transform: translate(0, 0); } 50% { transform: translate(-22px, 18px); } }
        @keyframes shimmer { from { background-position: -400px 0; } to { background-position: 400px 0; } }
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
      <Sidebar active="Tracker" open={menuOpen} onClose={() => setMenuOpen(false)} />
      <DashboardHeader onMenu={() => setMenuOpen(true)} />

      <main className="mx-auto grid max-w-295 gap-4 px-5 py-5 sm:px-8 sm:py-6 lg:grid-cols-12 lg:content-start">
        <section className={`${PANEL} relative overflow-hidden p-6 sm:p-8 lg:col-span-12`} style={d(0)} aria-labelledby="tracker-heading">
          <span aria-hidden="true" className="floaty pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(99,102,241,0.22),transparent_70%)]" />
          <div className="relative flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-zinc-300">
                <span className="live-dot h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                Live Tracker
              </span>
              <h1 id="tracker-heading" className={`${display.className} mt-4 text-4xl font-semibold leading-[1.05] tracking-tight text-white sm:text-5xl`}>
                Application Tracker
              </h1>
              <p className="mt-3 max-w-lg text-[0.95rem] leading-relaxed text-zinc-400">
                Saari applications ek board me, status auto-update
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setTableView((current) => !current)} className="sheen inline-flex h-10 items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-4 text-sm font-semibold text-white outline-none transition hover:bg-white/[0.08] focus-visible:ring-4 focus-visible:ring-indigo-400/30 active:scale-95">
                {tableView ? "Board view" : "Table view"}
              </button>
              <button type="button" onClick={exportCsv} className="sheen inline-flex h-10 items-center gap-2 rounded-full bg-indigo-500 px-4 text-sm font-semibold text-white shadow-[0_0_24px_-4px_rgba(99,102,241,0.7)] outline-none transition hover:bg-indigo-400 focus-visible:ring-4 focus-visible:ring-indigo-400/30 active:scale-95">
                Export CSV
              </button>
            </div>
          </div>
        </section>

        {tableView ? (
          <section className={`${PANEL} overflow-hidden lg:col-span-12`} style={d(1)} aria-labelledby="table-heading">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-white/[0.07] bg-white/[0.02] text-zinc-400">
                    <th scope="col" className="px-4 py-3 font-semibold">Job</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Company</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Stage</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Source</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {applications.map((application, index) => (
                    <tr key={application.id} className="rise border-b border-white/[0.04] last:border-0 hover:bg-white/[0.03] transition-colors" style={d(index)}>
                      <td className="px-4 py-3 font-semibold text-white">{application.role}</td>
                      <td className="px-4 py-3 text-zinc-300">{application.company}</td>
                      <td className="px-4 py-3 text-zinc-300">{application.stage}</td>
                      <td className="px-4 py-3 text-zinc-300">{application.source ?? "-"}</td>
                      <td className="px-4 py-3">
                        {application.status ? (
                          <span className={`rounded-full px-2 py-1 text-xs font-semibold ${STATUS_STYLE[application.status]}`}>{application.status}</span>
                        ) : (
                          <span className="text-zinc-500">Active</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          <section className={`${PANEL} overflow-hidden lg:col-span-12`} style={d(1)} aria-labelledby="board-heading">
            <div className="overflow-x-auto pb-2">
              <div className="grid min-w-[890px] grid-cols-5 gap-3 xl:min-w-0">
                {INITIAL_STAGES.map((stage, stageIndex) => (
                  <section key={stage.name} className="min-h-[142px] rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3" aria-label={`${stage.name}, ${stage.count} applications`}>
                    <h2 className="mb-2 px-1 text-sm font-bold text-zinc-200">{stage.name} ({stage.count})</h2>
                    <div className="space-y-2">
                      {stage.items.map((item, itemIndex) => (
                        <article key={item.id} className="rise rounded-xl border border-white/[0.07] bg-white/[0.05] px-3 py-2.5 shadow-sm hover:bg-white/[0.08] transition-colors" style={d(itemIndex)}>
                          <h3 className="text-sm font-bold leading-tight text-white">{item.role}</h3>
                          <p className="mt-1 text-xs leading-tight text-zinc-400">{item.company}{item.source ? ` · ${item.source}` : ""}</p>
                          {item.note && <p className="mt-1 text-xs leading-tight text-zinc-500">{item.note}</p>}
                          {item.status && <span className={`mt-1.5 inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[item.status]}`}>{item.status}</span>}
                        </article>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </div>
          </section>
        )}

        <section className={`${PANEL} p-5 lg:col-span-12`} style={d(2)} aria-labelledby="portal-activity-heading">
          <h2 id="portal-activity-heading" className={`${display.className} border-b border-white/[0.07] pb-3 text-lg font-semibold text-white`}>
            Naukri, LinkedIn &amp; Indeed activity
          </h2>
          <div className="mt-4 space-y-2.5">
            {activityLoading ? (
              <p className="text-sm text-zinc-400">Loading portal activity...</p>
            ) : activityError ? (
              <p role="alert" className="text-sm text-rose-300">{activityError}</p>
            ) : portalActivity.length === 0 ? (
              <p className="text-sm text-zinc-500">No profile or resume activity detected yet. Activity shown here is only what a supported portal displays in your account.</p>
            ) : portalActivity.map((activity) => (
              <article key={activity.id} className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-zinc-100">{activity.event_text || activity.event_type.replaceAll("_", " ")}</p>
                  <time className="text-xs text-zinc-500" dateTime={activity.viewed_at}>
                    {new Date(activity.viewed_at.replace(" ", "T")).toLocaleString("en-IN")}
                  </time>
                </div>
                <p className="mt-1 text-xs capitalize text-zinc-400">{activity.portal_name} · {activity.event_type.replaceAll("_", " ")}</p>
              </article>
            ))}
          </div>
        </section>

        <aside className={`${PANEL} mt-2 p-4 lg:col-span-12`} style={d(2)} aria-label="Follow-up reminder">
          <div className="flex items-start gap-3">
            <span className="bob grid h-8 w-8 shrink-0 place-items-center rounded-full bg-amber-400/15 text-amber-300">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3 2" /></svg>
            </span>
            <div>
              <p className="text-sm font-semibold text-amber-300">Follow-up reminder</p>
              <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">It’s been 7 days since you applied to Paytm. Your follow-up email draft is ready.</p>
            </div>
          </div>
        </aside>
      </main>

      {notice && <div role="status" className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-lg bg-[#172238] px-4 py-3 text-sm font-medium text-white shadow-xl">{notice}<button type="button" onClick={() => setNotice("")} aria-label="Dismiss notification" className="text-white/70 hover:text-white">×</button></div>}
      </div>
    </ProtectedRoute>
  );
}