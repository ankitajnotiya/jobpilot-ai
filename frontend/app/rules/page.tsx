"use client";

import { useState, useEffect, type CSSProperties } from "react";
import Sidebar from "@/components/dashboard/Sidebar";
import DashboardHeader from "@/components/dashboard/DashboardHeader";
import ProtectedRoute from "@/components/ProtectedRoute";
import { body, display } from "@/lib/fonts";
import { useAuth } from "@/contexts/AuthContext";

type JobFilters = {
  minimum_salary_lpa: number | null;
  blacklisted_companies: string | null;
  preferred_locations: string | null;
};

const PANEL = "panel spot reveal";
const d = (n: number) => ({ "--i": n }) as CSSProperties;
const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const SALARY_PRESETS = [5, 8, 12, 20];
const splitList = (value: string | null) => (value ?? "").split(",").map((item) => item.trim()).filter(Boolean);
const joinList = (items: string[]) => (items.length > 0 ? items.join(", ") : null);

const STEPS = [
  { title: "Min salary", text: "Jobs paying less than this LPA are filtered out." },
  { title: "Preferred locations", text: "Only jobs in these places are added to the queue." },
  { title: "Blacklisted companies", text: "Jobs from these companies are never queued." },
];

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

const CHIP_TONES = {
  indigo: "border-indigo-400/30 bg-indigo-400/10 text-indigo-200",
  rose: "border-rose-400/30 bg-rose-400/10 text-rose-200",
  emerald: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
} as const;

function Chip({ label, tone, index, onRemove }: { label: string; tone: keyof typeof CHIP_TONES; index: number; onRemove?: () => void }) {
  return (
    <span className={`chip-in inline-flex items-center gap-1.5 rounded-full border py-1 pl-3 ${onRemove ? "pr-1.5" : "pr-3"} text-xs font-medium ${CHIP_TONES[tone]}`} style={d(index)}>
      {label}
      {onRemove && <button type="button" onClick={onRemove} aria-label={`Remove ${label}`} className="grid h-4 w-4 place-items-center rounded-full text-[0.8rem] leading-none opacity-70 outline-none transition hover:bg-white/15 hover:opacity-100 focus-visible:ring-2 focus-visible:ring-white/40">×</button>}
    </span>
  );
}

export default function RulesPage() {
  const { token } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [filters, setFilters] = useState<JobFilters>({
    minimum_salary_lpa: null,
    blacklisted_companies: null,
    preferred_locations: null,
  });
  const [savedFilters, setSavedFilters] = useState<JobFilters | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [notice, setNotice] = useState("");

  useSpotlight();
  useReveal();

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API}/api_job_filters.php`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (data.success && !cancelled) {
          setFilters(data.data);
          setSavedFilters(data.data);
        }
      } catch (error) {
        console.error("Failed to fetch filters:", error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [token]);

  // Notification and the "Saved" tick disappear by themselves.
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (!justSaved) return;
    const timer = window.setTimeout(() => setJustSaved(false), 2200);
    return () => window.clearTimeout(timer);
  }, [justSaved]);

  async function saveFilters() {
    setSaving(true);
    try {
      const res = await fetch(`${API}/api_job_filters.php`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(filters),
      });
      const data = await res.json();
      if (data.success) {
        setNotice("Filters saved successfully");
        setSavedFilters(filters);
        setJustSaved(true);
      } else {
        setNotice(data.error || "Failed to save filters");
      }
    } catch {
      setNotice("Failed to save filters");
    } finally {
      setSaving(false);
    }
  }

  const dirty = savedFilters !== null && JSON.stringify(filters) !== JSON.stringify(savedFilters);
  const locations = splitList(filters.preferred_locations);
  const blocked = splitList(filters.blacklisted_companies);
  const salary = filters.minimum_salary_lpa;
  const activeCount = (salary ? 1 : 0) + locations.length + blocked.length;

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
        @keyframes chipIn { from { opacity: 0; transform: scale(.6) translateY(6px); } 60% { transform: scale(1.06); } to { opacity: 1; transform: none; } }
        @keyframes tick { from { stroke-dashoffset: 24; } to { stroke-dashoffset: 0; } }
        @keyframes drift { 0%, 100% { background-position: 0% 50%; } 50% { background-position: 100% 50%; } }
        .stage { background-color: #07090f; background-image: radial-gradient(900px 420px at 72% -8%, rgba(99,102,241,.16), transparent 70%), radial-gradient(700px 360px at 4% 105%, rgba(34,211,238,.08), transparent 70%), radial-gradient(rgba(255,255,255,.045) 1px, transparent 1px); background-size: auto, auto, 24px 24px; }
        .panel { position: relative; border-radius: 22px; border: 1px solid rgba(255,255,255,.07); background: linear-gradient(180deg, rgba(255,255,255,.045), rgba(255,255,255,.015)); transition: transform .35s cubic-bezier(.2,.8,.2,1), border-color .3s, box-shadow .35s; }
        .panel:hover { border-color: rgba(129,140,248,.25); box-shadow: 0 24px 50px -28px rgba(99,102,241,.5); }
        .panel::before { content: ""; position: absolute; inset: -1px; border-radius: inherit; padding: 1px; pointer-events: none; opacity: 0; transition: opacity .3s; background: radial-gradient(240px circle at var(--mx, -200px) var(--my, -200px), rgba(129,140,248,.85), transparent 65%); -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude; }
        .panel:hover::before { opacity: 1; }
        .reveal { opacity: 0; transform: translateY(26px) scale(.985); transition: opacity .8s cubic-bezier(.2,.8,.2,1), transform .8s cubic-bezier(.2,.8,.2,1), border-color .3s, box-shadow .35s; transition-delay: calc(var(--i, 0) * 80ms), calc(var(--i, 0) * 80ms), 0s, 0s; }
        .reveal.in { opacity: 1; transform: none; }
        .reveal:not(.in) :is(.bar-x, .live-dot, .ping-ring, .step-n) { animation-play-state: paused; }
        .rise { animation: rise .6s cubic-bezier(.2,.8,.2,1) backwards; animation-delay: calc(var(--i, 0) * 70ms); }
        .live-dot { animation: liveDot 2s ease-in-out infinite; }
        .floaty { animation: floaty 12s ease-in-out infinite; }
        .ping-ring { animation: ping 2.4s ease-out infinite; }
        .bob { animation: bob 3s ease-in-out infinite; }
        .swap { animation: swap .5s cubic-bezier(.2,.8,.2,1); }
        .spinner { animation: spin .8s linear infinite; }
        .shimmer { background-image: linear-gradient(90deg, rgba(255,255,255,.04), rgba(255,255,255,.09), rgba(255,255,255,.04)); background-size: 400px 100%; animation: shimmer 1.6s linear infinite; }
        .bar-x { transform-origin: left; animation: growX 1s cubic-bezier(.2,.8,.2,1) backwards; }
        .chip-in { animation: chipIn .45s cubic-bezier(.2,.8,.2,1) backwards; animation-delay: calc(var(--i, 0) * 55ms); }
        .tick path { stroke-dasharray: 24; animation: tick .5s ease-out forwards; }
        .sheen { position: relative; overflow: hidden; }
        .sheen::after { content: ""; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 30%, rgba(255,255,255,.35) 50%, transparent 70%); transform: translateX(-100%); animation: sheen 3.2s ease-in-out 1.5s infinite; }
        .title-grad { background: linear-gradient(100deg, #fff 20%, #a5b4fc 55%, #67e8f9 90%); background-size: 200% 100%; -webkit-background-clip: text; background-clip: text; color: transparent; animation: drift 8s ease-in-out infinite; }
        .field { transition: border-color .25s, background .25s, box-shadow .25s; }
        .field:focus { box-shadow: 0 0 0 4px rgba(99,102,241,.16), 0 0 24px -6px rgba(99,102,241,.5); }
        .step { position: relative; padding-left: 46px; }
        .step:not(:last-child)::after { content: ""; position: absolute; left: 15px; top: 36px; bottom: -18px; width: 1px; background: linear-gradient(rgba(129,140,248,.7), rgba(129,140,248,.05)); transform-origin: top; transform: scaleY(0); transition: transform .9s cubic-bezier(.2,.8,.2,1) calc(var(--i, 0) * 80ms + 350ms); }
        .step.in:not(:last-child)::after { transform: scaleY(1); }
        .step-n { position: absolute; left: 0; top: 0; display: grid; place-items: center; width: 31px; height: 31px; border-radius: 50%; font-size: .8rem; font-weight: 700; color: #fff; background: linear-gradient(135deg, #6366f1, #8b5cf6); box-shadow: 0 0 20px -2px rgba(99,102,241,.7); }
        .step-n::before { content: ""; position: absolute; inset: 0; border-radius: 50%; border: 1px solid rgba(129,140,248,.7); animation: ping 2.8s ease-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .rise, .live-dot, .floaty, .ping-ring, .bob, .swap, .spinner, .shimmer, .bar-x, .chip-in, .tick path, .title-grad, .step-n::before, .sheen::after { animation: none; }
          .tick path { stroke-dasharray: none; }
          .reveal { opacity: 1; transform: none; transition: none; }
          .step:not(:last-child)::after { transform: none; transition: none; }
        }
      `}</style>
      <Sidebar active="Auto-Apply Rules" open={menuOpen} onClose={() => setMenuOpen(false)} />
      <DashboardHeader onMenu={() => setMenuOpen(true)} />

      <main className="mx-auto grid max-w-295 gap-4 px-5 py-5 sm:px-8 sm:py-6 lg:grid-cols-12 lg:content-start">
        {/* Header Section */}
        <section className={`${PANEL} relative overflow-hidden p-6 sm:p-8 lg:col-span-12`} style={d(0)} aria-labelledby="rules-heading">
          <span aria-hidden="true" className="floaty pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(99,102,241,0.22),transparent_70%)]" />
          <span aria-hidden="true" className="floaty pointer-events-none absolute -bottom-28 left-1/4 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(34,211,238,0.12),transparent_70%)]" style={{ animationDelay: "-5s" }} />
          <div className="relative flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-zinc-300">
                <span className="live-dot h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                Auto-Apply Rules
              </span>
              <h1 id="rules-heading" className={`${display.className} title-grad mt-4 text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl`}>
                Job Filters & Blacklist
              </h1>
              <p className="mt-3 max-w-lg text-[0.95rem] leading-relaxed text-zinc-400">
                Filter jobs before they enter the queue
              </p>
            </div>
            <div className="flex items-center gap-3">
              {dirty && !saving && (
                <span role="status" className="swap inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1.5 text-xs font-medium text-amber-200">
                  <span className="relative grid h-2 w-2 place-items-center" aria-hidden="true"><span className="ping-ring absolute h-2 w-2 rounded-full bg-amber-400" /><span className="h-2 w-2 rounded-full bg-amber-400" /></span>
                  Unsaved changes
                </span>
              )}
              <button
                type="button"
                onClick={saveFilters}
                disabled={saving}
                className={`${dirty ? "sheen " : ""}inline-flex h-10 min-w-32 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold text-white outline-none transition focus-visible:ring-4 focus-visible:ring-indigo-400/30 active:scale-95 disabled:opacity-50 disabled:shadow-none ${justSaved ? "bg-emerald-500 shadow-[0_0_24px_-4px_rgba(16,185,129,0.7)]" : "bg-indigo-500 shadow-[0_0_24px_-4px_rgba(99,102,241,0.7)] hover:bg-indigo-400"}`}
              >
                {saving && <span className="spinner h-3.5 w-3.5 rounded-full border-2 border-white/30 border-t-white" aria-hidden="true" />}
                {justSaved && !saving && <svg viewBox="0 0 24 24" className="tick h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7" /></svg>}
                {saving ? "Saving..." : justSaved ? "Saved" : "Save filters"}
              </button>
            </div>
          </div>
        </section>

        <section className={`${PANEL} p-6 lg:col-span-7`} style={d(1)} aria-labelledby="filters-title">
          <h2 id="filters-title" className={`${display.className} border-b border-white/[0.07] pb-3 text-lg font-semibold text-white`}>Smart Filters</h2>
          {loading ? (
            <div className="mt-4 space-y-4" aria-hidden="true"><div className="shimmer h-10 rounded-xl" /><div className="shimmer h-20 rounded-xl" /><div className="shimmer h-20 rounded-xl" /></div>
          ) : (
            <div className="mt-4 space-y-5">
              <div className="grid items-center gap-3 sm:grid-cols-[150px_minmax(0,1fr)]">
                <label htmlFor="min-salary" className="text-sm font-medium text-zinc-300">Min salary (LPA)</label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id="min-salary"
                    type="number"
                    min="0"
                    step="0.1"
                    value={filters.minimum_salary_lpa ?? ""}
                    onChange={(e) => setFilters({ ...filters, minimum_salary_lpa: e.target.value ? Number(e.target.value) : null })}
                    className="field w-24 rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-right text-sm font-semibold text-indigo-300 outline-none focus:border-indigo-400/60 focus:bg-white/[0.08]"
                    placeholder="Any"
                  />
                  {SALARY_PRESETS.map((value) => (
                    <button key={value} type="button" onClick={() => setFilters({ ...filters, minimum_salary_lpa: salary === value ? null : value })} aria-pressed={salary === value} className={`rounded-full border px-3 py-1 text-xs font-semibold outline-none transition active:scale-95 focus-visible:ring-2 focus-visible:ring-indigo-400/50 ${salary === value ? "border-indigo-400/60 bg-indigo-500/25 text-indigo-100 shadow-[0_0_16px_-4px_rgba(99,102,241,0.8)]" : "border-white/10 bg-white/[0.04] text-zinc-400 hover:border-white/25 hover:text-zinc-200"}`}>{value}+</button>
                  ))}
                </div>
              </div>
              <div className="grid items-start gap-3 sm:grid-cols-[150px_minmax(0,1fr)]">
                <label htmlFor="locations" className="pt-2 text-sm font-medium text-zinc-300">Preferred locations</label>
                <textarea
                  id="locations"
                  value={filters.preferred_locations ?? ""}
                  onChange={(e) => setFilters({ ...filters, preferred_locations: e.target.value || null })}
                  placeholder="Delhi NCR, Remote, Mumbai (comma-separated)"
                  rows={3}
                  className="field w-full resize-y rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-sm text-zinc-300 outline-none focus:border-indigo-400/60 focus:bg-white/[0.08] placeholder:text-zinc-600"
                />
              </div>
              <div className="grid items-start gap-3 sm:grid-cols-[150px_minmax(0,1fr)]">
                <label htmlFor="blacklist" className="pt-2 text-sm font-medium text-zinc-300">Blacklisted companies</label>
                <textarea
                  id="blacklist"
                  value={filters.blacklisted_companies ?? ""}
                  onChange={(e) => setFilters({ ...filters, blacklisted_companies: e.target.value || null })}
                  placeholder="Company A, Company B (comma-separated)"
                  rows={3}
                  className="field w-full resize-y rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-sm text-zinc-300 outline-none focus:border-rose-400/60 focus:bg-white/[0.08] placeholder:text-zinc-600"
                />
              </div>
            </div>
          )}
        </section>

        <section className={`${PANEL} p-6 lg:col-span-5`} style={d(2)} aria-labelledby="info-title">
          <h2 id="info-title" className={`${display.className} border-b border-white/[0.07] pb-3 text-lg font-semibold text-white`}>How it works</h2>
          <ol className="mt-5 space-y-6">
            {STEPS.map((step, index) => (
              <li key={step.title} className="step reveal" style={d(index + 3)}>
                <span className="step-n" aria-hidden="true">{index + 1}</span>
                <p className="text-sm font-semibold text-zinc-100">{step.title}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-zinc-400">{step.text}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5 text-xs leading-relaxed text-zinc-500">Filters apply when you collect jobs from portal search pages using the extension.</p>
        </section>

        <section className={`${PANEL} p-6 lg:col-span-12`} style={d(3)} aria-labelledby="active-title">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-3">
            <h2 id="active-title" className={`${display.className} text-lg font-semibold text-white`}>Active rules</h2>
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium tabular-nums text-zinc-300">{activeCount} {activeCount === 1 ? "rule" : "rules"} active</span>
          </div>
          {activeCount === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-6 text-center text-sm text-zinc-500">No rules yet. Every job found on a search page will be queued.</p>
          ) : (
            <div className="mt-4 grid gap-5 sm:grid-cols-3">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">Minimum salary</p>
                <div className="flex flex-wrap gap-2">{salary ? <Chip key={salary} label={`${salary} LPA or more`} tone="emerald" index={0} onRemove={() => setFilters({ ...filters, minimum_salary_lpa: null })} /> : <span className="text-xs text-zinc-600">Any</span>}</div>
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">Locations ({locations.length})</p>
                <div className="flex flex-wrap gap-2">{locations.length > 0 ? locations.map((item, index) => <Chip key={`${item}-${index}`} label={item} tone="indigo" index={index} onRemove={() => setFilters({ ...filters, preferred_locations: joinList(locations.filter((_, i) => i !== index)) })} />) : <span className="text-xs text-zinc-600">Anywhere</span>}</div>
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">Blocked companies ({blocked.length})</p>
                <div className="flex flex-wrap gap-2">{blocked.length > 0 ? blocked.map((item, index) => <Chip key={`${item}-${index}`} label={item} tone="rose" index={index} onRemove={() => setFilters({ ...filters, blacklisted_companies: joinList(blocked.filter((_, i) => i !== index)) })} />) : <span className="text-xs text-zinc-600">None</span>}</div>
              </div>
            </div>
          )}
        </section>
      </main>

      {notice && <div role="status" className="swap fixed bottom-5 right-5 z-50 flex max-w-[calc(100vw-2.5rem)] items-center gap-3 rounded-xl border border-white/10 bg-[#0f1422] px-4 py-3 text-sm font-medium text-white shadow-[0_10px_40px_-8px_rgba(99,102,241,0.55)]"><span className="live-dot h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" aria-hidden="true" />{notice}<button type="button" onClick={() => setNotice("")} aria-label="Dismiss notification" className="text-zinc-400 hover:text-white">×</button></div>}
      </div>
    </ProtectedRoute>
  );
}