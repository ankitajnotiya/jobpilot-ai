"use client";

import { useEffect, useRef, useState, type CSSProperties, type DragEvent, type FormEvent } from "react";
import Sidebar from "@/components/dashboard/Sidebar";
import DashboardHeader from "@/components/dashboard/DashboardHeader";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useAuth } from "@/contexts/AuthContext";
import { body, display } from "@/lib/fonts";

type Settings = {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  targetRole: string;
  workMode: string;
  experience: string;
  dailyCap: number;
  maxJobAgeDays: number;
  maxJobAgeSelection: string;
  emailUpdates: boolean;
  interviewAlerts: boolean;
  weeklySummary: boolean;
  profileVisibility: boolean;
};

const DEFAULT_SETTINGS: Settings = {
  fullName: "",
  email: "",
  phone: "+91 98765 43210",
  location: "Bengaluru, India",
  targetRole: "Frontend Developer",
  workMode: "Hybrid",
  experience: "1-3 years",
  dailyCap: 25,
  maxJobAgeDays: 1,
  maxJobAgeSelection: "1",
  emailUpdates: true,
  interviewAlerts: true,
  weeklySummary: false,
  profileVisibility: true,
};

const STORAGE_KEY = "lakshya-settings";
const SAFE_CAP = 20;

const NAV = [
  { id: "profile", label: "Profile", path: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0" },
  { id: "job-preferences", label: "Job preferences", path: "M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8ZM9 6V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V6M3 13h18" },
  { id: "notifications", label: "Notifications", path: "M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9ZM13.7 21a2 2 0 0 1-3.4 0" },
  { id: "privacy", label: "Privacy and data", path: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3Z" },
];
const NAV_IDS = NAV.map((item) => item.id);

const PANEL = "panel spot reveal";
const d = (n: number) => ({ "--i": n }) as CSSProperties;
const INPUT = "mt-1.5 h-10 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 text-sm text-white outline-none transition placeholder:text-zinc-600 focus:border-indigo-400/70 focus:ring-4 focus:ring-indigo-400/15";
const LABEL = "block text-xs font-medium text-zinc-400";
const GHOST = "inline-flex h-9 items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 text-sm font-medium text-zinc-200 outline-none transition hover:bg-white/[0.08] focus-visible:ring-2 focus-visible:ring-indigo-400/60 active:scale-95";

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

/* Highlights the nav item of the section currently near the top of the screen. */
function useScrollSpy(ids: string[]) {
  const [active, setActive] = useState(ids[0]);
  useEffect(() => {
    const onScroll = () => {
      let current = ids[0];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= window.innerHeight * 0.35) current = id;
      }
      setActive(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [ids]);
  return active;
}

function goTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function Icon({ path, className = "h-[18px] w-[18px]" }: { path: string; className?: string }) {
  return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>;
}

function SectionHeading({ id, title, description, path }: { id: string; title: string; description: string; path: string }) {
  return (
    <div className="flex items-start gap-3.5 border-b border-white/[0.07] pb-4">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-400/15 text-indigo-300"><Icon path={path} /></span>
      <div className="min-w-0">
        <h2 id={id} className={`${display.className} text-lg font-semibold text-white`}>{title}</h2>
        <p className="mt-0.5 text-sm leading-relaxed text-zinc-500">{description}</p>
      </div>
    </div>
  );
}

function Field({ id, label, value, onChange, type = "text", autoComplete }: { id: string; label: string; value: string; onChange: (value: string) => void; type?: string; autoComplete?: string }) {
  const filled = value.trim().length > 0;
  return (
    <div>
      <label htmlFor={id} className={`${LABEL} flex items-center justify-between`}>
        {label}
        <span className={`h-1.5 w-1.5 rounded-full transition-colors duration-500 ${filled ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" : "bg-white/15"}`} aria-hidden="true" />
      </label>
      <input id={id} type={type} autoComplete={autoComplete} value={value} onChange={(event) => onChange(event.target.value)} className={INPUT} />
    </div>
  );
}

function Segmented({ id, label, options, value, onChange }: { id: string; label: string; options: string[]; value: string; onChange: (value: string) => void }) {
  return (
    <div>
      <span id={id} className={LABEL}>{label}</span>
      <div role="radiogroup" aria-labelledby={id} className="mt-1.5 flex flex-wrap gap-2">
        {options.map((option) => {
          const on = option === value;
          return (
            <button key={option} type="button" role="radio" aria-checked={on} onClick={() => onChange(option)} className={`h-9 rounded-full border px-4 text-sm font-medium outline-none transition-all duration-300 focus-visible:ring-2 focus-visible:ring-indigo-400/60 active:scale-95 ${on ? "border-indigo-400/60 bg-indigo-400/15 text-white shadow-[0_0_18px_-4px_rgba(129,140,248,0.8)]" : "border-white/10 text-zinc-400 hover:border-white/25 hover:text-zinc-200"}`}>
              {option}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Toggle({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-3.5">
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-zinc-200">{label}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-zinc-500">{description}</span>
      </span>
      <span className="relative inline-flex h-6 w-11 shrink-0 items-center">
        <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} className="peer sr-only" />
        <span className="absolute inset-0 rounded-full bg-white/10 transition-all duration-300 peer-checked:bg-indigo-500 peer-checked:shadow-[0_0_16px_rgba(99,102,241,0.7)] peer-focus-visible:ring-4 peer-focus-visible:ring-indigo-400/50" />
        <span className="absolute left-1 h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-300 peer-checked:translate-x-5" />
      </span>
    </label>
  );
}

/* Daily limit slider with a visible safe zone, so the risk of a high number is obvious. */
function CapMeter({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const min = 5;
  const max = 40;
  const pct = ((value - min) / (max - min)) * 100;
  const safeEnd = ((SAFE_CAP - min) / (max - min)) * 100;
  const tone = value <= SAFE_CAP ? { chip: "bg-emerald-400/15 text-emerald-300", label: "Safe pace" } : value <= 30 ? { chip: "bg-amber-400/15 text-amber-300", label: "Aggressive" } : { chip: "bg-rose-400/15 text-rose-300", label: "Risky" };
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span id="cap-label" className={LABEL}>Daily application limit</span>
        <span className="text-sm text-zinc-400"><b className={`${display.className} text-xl font-semibold tabular-nums text-white`}>{value}</b> jobs a day</span>
      </div>
      <div className="relative mt-5 h-2 rounded-full bg-white/10">
        <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300 transition-[width] duration-150" style={{ width: `${Math.min(pct, safeEnd)}%` }} />
        {pct > safeEnd && <div className="absolute inset-y-0 rounded-full bg-gradient-to-r from-amber-400 to-rose-400 transition-[width] duration-150" style={{ left: `${safeEnd}%`, width: `${pct - safeEnd}%` }} />}
        <span aria-hidden="true" className="absolute -top-1 h-4 w-px bg-white/30" style={{ left: `${safeEnd}%` }} />
        <input aria-labelledby="cap-label" type="range" min={min} max={max} step="5" value={value} onChange={(event) => onChange(Number(event.target.value))} className="cap-range" />
      </div>
      <div className="relative mt-3 h-4 text-[0.68rem] text-zinc-600" aria-hidden="true">
        <span className="absolute left-0">{min}</span>
        <span className="absolute -translate-x-1/2 text-zinc-500" style={{ left: `${safeEnd}%` }}>{SAFE_CAP} safe limit</span>
        <span className="absolute right-0">{max}</span>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <span className={`rounded-full px-3 py-1 text-xs font-medium ${tone.chip}`}>{tone.label}</span>
        <span className="text-xs text-zinc-500">About {value * 7} applications a week. {value > SAFE_CAP ? `Above ${SAFE_CAP} a day is riskier for your job-portal accounts.` : "Gentle on your job-portal accounts."}</span>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const { user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [savedJson, setSavedJson] = useState("");
  const [justSaved, setJustSaved] = useState(false);
  const [notice, setNotice] = useState("");

  useSpotlight();
  useReveal();
  const active = useScrollSpy(NAV_IDS);

  useEffect(() => {
    let initial: Settings = { ...DEFAULT_SETTINGS, fullName: user?.name ?? "", email: user?.email ?? "" };
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      const savedSettings = saved ? JSON.parse(saved) as Partial<Settings> : {};
      initial = {
        ...DEFAULT_SETTINGS,
        ...savedSettings,
        fullName: user?.name ?? savedSettings.fullName ?? "",
        email: user?.email ?? savedSettings.email ?? "",
      };
    } catch {
      window.localStorage.removeItem(STORAGE_KEY);
    }
    setSettings(initial);
    setSavedJson(JSON.stringify(initial));
    let active = true;
    fetch("/api/api_job_filters.php", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not load job age setting");
        return result;
      })
      .then((result) => {
        const age = Number(result.data?.max_job_age_days);
        if (!active || !Number.isInteger(age) || age < 1 || age > 365) return;
        setSettings((current) => ({
          ...current,
          maxJobAgeDays: age,
          maxJobAgeSelection: [1, 2, 3, 7, 14, 21].includes(age) ? String(age) : "custom",
        }));
        setSavedJson((current) => {
          if (!current) return current;
          const parsed = JSON.parse(current) as Settings;
          return JSON.stringify({
            ...parsed,
            maxJobAgeDays: age,
            maxJobAgeSelection: [1, 2, 3, 7, 14, 21].includes(age) ? String(age) : "custom",
          });
        });
      })
      .catch((error) => console.error("Could not load saved job age setting:", error));
    return () => { active = false; };
  }, [user?.email, user?.name]);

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

  function update<K extends keyof Settings>(key: K, value: Settings[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const response = await fetch("/api/api_job_filters.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ max_job_age_days: settings.maxJobAgeDays }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save job age filter");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save job age filter.");
      return;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    setSavedJson(JSON.stringify(settings));
    setJustSaved(true);
    setNotice("Settings saved on this device.");
  }

  function discardChanges() {
    try { setSettings(JSON.parse(savedJson) as Settings); } catch { /* keep current values */ }
  }

  function resetDefaults() {
    setSettings({ ...DEFAULT_SETTINGS, fullName: user?.name ?? "", email: user?.email ?? "" });
    setNotice("Defaults restored. Press Save changes to keep them.");
  }

  function clearSavedData() {
    window.localStorage.removeItem(STORAGE_KEY);
    setSavedJson(JSON.stringify(settings));
    setNotice("Saved settings were cleared from this device.");
  }

  function pickFile(file?: File | null) {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setNotice("Please choose a PDF file.");
      return;
    }
    setResumeFile(file);
  }

  function onDrop(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault();
    setDragOver(false);
    pickFile(event.dataTransfer.files?.[0]);
  }

  const dirty = savedJson !== "" && JSON.stringify(settings) !== savedJson;
  const initials = (settings.fullName.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join("") || "U").toUpperCase();
  const formatDate = (value: string) => {
    const date = new Date(value.replace(" ", "T"));
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  };

  return (
    <ProtectedRoute>
      <div className={`${body.className} stage min-h-screen text-zinc-100 lg:pl-[220px]`}>
      <style>{`
        @keyframes rise { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes liveDot { 0%, 100% { opacity: 1; box-shadow: 0 0 0 0 rgba(52,211,153,.6); } 50% { opacity: .6; box-shadow: 0 0 0 6px rgba(52,211,153,0); } }
        @keyframes warnDot { 0%, 100% { opacity: 1; box-shadow: 0 0 0 0 rgba(251,191,36,.6); } 50% { opacity: .6; box-shadow: 0 0 0 6px rgba(251,191,36,0); } }
        @keyframes floaty { 0%, 100% { transform: translate(0, 0); } 50% { transform: translate(-22px, 18px); } }
        @keyframes shimmer { from { background-position: -400px 0; } to { background-position: 400px 0; } }
        @keyframes sheen { to { transform: translateX(100%); } }
        @keyframes ping { from { transform: scale(1); opacity: .8; } to { transform: scale(2.1); opacity: 0; } }
        @keyframes swap { from { opacity: 0; transform: translateY(12px); filter: blur(4px); } to { opacity: 1; transform: translateY(0); filter: blur(0); } }
        @keyframes bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes popIn { from { opacity: 0; transform: scale(.4); } }
        .stage { background-color: #07090f; background-image: radial-gradient(900px 420px at 72% -8%, rgba(99,102,241,.16), transparent 70%), radial-gradient(rgba(255,255,255,.045) 1px, transparent 1px); background-size: auto, 24px 24px; }
        .panel { position: relative; border-radius: 22px; border: 1px solid rgba(255,255,255,.07); background: linear-gradient(180deg, rgba(255,255,255,.045), rgba(255,255,255,.015)); }
        .panel::before { content: ""; position: absolute; inset: -1px; border-radius: inherit; padding: 1px; pointer-events: none; opacity: 0; transition: opacity .3s; background: radial-gradient(240px circle at var(--mx, -200px) var(--my, -200px), rgba(129,140,248,.85), transparent 65%); -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude; }
        .panel:hover::before { opacity: 1; }
        .reveal { opacity: 0; transform: translateY(26px) scale(.985); transition: opacity .8s cubic-bezier(.2,.8,.2,1), transform .8s cubic-bezier(.2,.8,.2,1); transition-delay: calc(var(--i, 0) * 80ms); }
        .reveal.in { opacity: 1; transform: none; }
        .reveal:not(.in) :is(.live-dot, .warn-dot, .ping-ring) { animation-play-state: paused; }
        .rise { animation: rise .6s cubic-bezier(.2,.8,.2,1) backwards; animation-delay: calc(var(--i, 0) * 70ms); }
        .live-dot { animation: liveDot 2s ease-in-out infinite; }
        .warn-dot { animation: warnDot 1.6s ease-in-out infinite; }
        .floaty { animation: floaty 12s ease-in-out infinite; }
        .ping-ring { animation: ping 2.4s ease-out infinite; }
        .bob { animation: bob 3s ease-in-out infinite; }
        .swap { animation: swap .5s cubic-bezier(.2,.8,.2,1); }
        .spinner { animation: spin .8s linear infinite; }
        .pop-in { animation: popIn .45s cubic-bezier(.34,1.56,.64,1) backwards; }
        .shimmer { background-image: linear-gradient(90deg, rgba(255,255,255,.04), rgba(255,255,255,.09), rgba(255,255,255,.04)); background-size: 400px 100%; animation: shimmer 1.6s linear infinite; }
        .sheen { position: relative; overflow: hidden; }
        .sheen::after { content: ""; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 30%, rgba(255,255,255,.35) 50%, transparent 70%); transform: translateX(-100%); animation: sheen 3.2s ease-in-out 1.5s infinite; }
        .cap-range { -webkit-appearance: none; appearance: none; position: absolute; left: 0; top: -10px; width: 100%; height: 28px; margin: 0; background: transparent; cursor: pointer; }
        .cap-range:focus-visible { outline: none; }
        .cap-range::-webkit-slider-runnable-track { height: 8px; background: transparent; }
        .cap-range::-moz-range-track { height: 8px; background: transparent; }
        .cap-range::-webkit-slider-thumb { -webkit-appearance: none; width: 20px; height: 20px; margin-top: -6px; border-radius: 50%; background: #fff; border: 3px solid #818cf8; box-shadow: 0 0 14px rgba(129,140,248,.8); transition: transform .2s; }
        .cap-range::-moz-range-thumb { width: 14px; height: 14px; border-radius: 50%; background: #fff; border: 3px solid #818cf8; box-shadow: 0 0 14px rgba(129,140,248,.8); }
        .cap-range:hover::-webkit-slider-thumb, .cap-range:focus-visible::-webkit-slider-thumb { transform: scale(1.15); }
        .cap-range:focus-visible::-webkit-slider-thumb { box-shadow: 0 0 0 5px rgba(129,140,248,.35), 0 0 14px rgba(129,140,248,.8); }
        @media (prefers-reduced-motion: reduce) {
          .rise, .live-dot, .warn-dot, .floaty, .ping-ring, .bob, .swap, .spinner, .pop-in, .shimmer, .sheen::after { animation: none; }
          .reveal { opacity: 1; transform: none; transition: none; }
        }
      `}</style>
      <Sidebar active="Settings" open={menuOpen} onClose={() => setMenuOpen(false)} />
      <DashboardHeader onMenu={() => setMenuOpen(true)} />

      <main className="mx-auto grid max-w-295 gap-4 px-5 py-5 sm:px-8 sm:py-6 lg:grid-cols-12 lg:content-start">
        <section className={`${PANEL} relative overflow-hidden p-6 sm:p-8 lg:col-span-12`} style={d(0)} aria-labelledby="settings-heading">
          <span aria-hidden="true" className="floaty pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(99,102,241,0.22),transparent_70%)]" />
          <div className="relative flex flex-wrap items-end justify-between gap-6">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-zinc-300">
                <span className="live-dot h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                Your workspace
              </span>
              <h1 id="settings-heading" className={`${display.className} mt-4 text-4xl font-semibold leading-[1.05] tracking-tight text-white sm:text-5xl`}>Settings</h1>
              <p className="mt-3 max-w-lg text-[0.95rem] leading-relaxed text-zinc-400">Profile, search preferences and account controls</p>
            </div>
            <dl className="flex flex-wrap gap-3">
              {[
                { label: "Target role", value: settings.targetRole || "Not set" },
                { label: "Daily limit", value: `${settings.dailyCap} jobs` },
              ].map((item) => (
                <div key={item.label} className="min-w-28 rounded-2xl border border-white/[0.07] bg-white/[0.04] px-4 py-3">
                  <dt className="text-xs text-zinc-500">{item.label}</dt>
                  <dd className={`${display.className} mt-1 max-w-40 truncate text-base font-semibold text-white`}>{item.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <nav aria-label="Settings sections" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 lg:hidden">
          {NAV.map((item) => (
            <button key={item.id} type="button" onClick={() => goTo(item.id)} className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-indigo-400/60 ${active === item.id ? "border-indigo-400/50 bg-indigo-400/15 text-white" : "border-white/10 text-zinc-400"}`}>{item.label}</button>
          ))}
        </nav>

        <div className="grid items-start gap-4 lg:col-span-12 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-4">
            <form onSubmit={saveSettings} className="space-y-4">
              <section id="profile" className={`${PANEL} scroll-mt-24 p-6`} style={d(1)} aria-labelledby="profile-heading">
                <SectionHeading id="profile-heading" title="Profile" description="The details used on your account and job applications." path={NAV[0].path} />
                <div className="mt-5 flex items-center gap-4">
                  <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-400 to-violet-500 text-lg font-semibold text-white shadow-[0_0_24px_-4px_rgba(129,140,248,0.8)]">{initials}</span>
                  <div className="min-w-0">
                    <p className={`${display.className} truncate text-base font-semibold text-white`}>{settings.fullName || "Your name"}</p>
                    <p className="truncate text-sm text-zinc-500">{settings.email || "Your email"}</p>
                  </div>
                </div>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <Field id="set-name" label="Full name" autoComplete="name" value={settings.fullName} onChange={(v) => update("fullName", v)} />
                  <Field id="set-email" label="Email address" type="email" autoComplete="email" value={settings.email} onChange={(v) => update("email", v)} />
                  <Field id="set-phone" label="Phone number" type="tel" autoComplete="tel" value={settings.phone} onChange={(v) => update("phone", v)} />
                  <Field id="set-location" label="Location" autoComplete="address-level2" value={settings.location} onChange={(v) => update("location", v)} />
                </div>
              </section>

              <section id="job-preferences" className={`${PANEL} scroll-mt-24 p-6`} style={d(1)} aria-labelledby="preferences-heading">
                <SectionHeading id="preferences-heading" title="Job preferences" description="Set the defaults used to find and pace your applications." path={NAV[1].path} />
                <div className="mt-5 space-y-6">
                  <Field id="set-role" label="Target role" value={settings.targetRole} onChange={(v) => update("targetRole", v)} />
                  <Segmented id="set-mode" label="Work arrangement" options={["Remote", "Hybrid", "On-site", "Any"]} value={settings.workMode} onChange={(v) => update("workMode", v)} />
                  <Segmented id="set-exp" label="Experience level" options={["Entry level", "1-3 years", "3-5 years", "5+ years"]} value={settings.experience} onChange={(v) => update("experience", v)} />
                  <CapMeter value={settings.dailyCap} onChange={(v) => update("dailyCap", v)} />
                  <label className="block text-xs font-medium text-zinc-400" htmlFor="max-job-age">Maximum job age</label>
                  <div className="-mt-5 grid gap-2 sm:grid-cols-[minmax(0,1fr)_150px]">
                    <select
                      id="max-job-age"
                      value={settings.maxJobAgeSelection}
                      onChange={(event) => {
                        const selection = event.target.value;
                        update("maxJobAgeSelection", selection);
                        if (selection !== "custom") update("maxJobAgeDays", Number(selection));
                      }}
                      className={`${INPUT} [color-scheme:dark]`}
                    >
                      <option className="bg-[#0b0f18] text-white" value="1">1 Day (24h)</option>
                      <option className="bg-[#0b0f18] text-white" value="2">2 Days</option>
                      <option className="bg-[#0b0f18] text-white" value="3">3 Days</option>
                      <option className="bg-[#0b0f18] text-white" value="7">1 Week (7 Days)</option>
                      <option className="bg-[#0b0f18] text-white" value="14">2 Weeks (14 Days)</option>
                      <option className="bg-[#0b0f18] text-white" value="21">3 Weeks (21 Days)</option>
                      <option className="bg-[#0b0f18] text-white" value="custom">Custom Days</option>
                    </select>
                    {settings.maxJobAgeSelection === "custom" && (
                      <input
                        aria-label="Custom maximum job age in days"
                        type="number"
                        min="1"
                        max="365"
                        step="1"
                        value={settings.maxJobAgeDays}
                        onChange={(event) => update("maxJobAgeDays", Math.max(1, Math.min(365, Number(event.target.value) || 1)))}
                        className={INPUT}
                      />
                    )}
                  </div>
                </div>
              </section>

              <section id="notifications" className={`${PANEL} scroll-mt-24 px-6 pb-3 pt-6`} style={d(1)} aria-labelledby="notifications-heading">
                <SectionHeading id="notifications-heading" title="Notifications" description="Choose which updates you want to receive." path={NAV[2].path} />
                <div className="divide-y divide-white/[0.07]">
                  <Toggle label="Job and application updates" description="Important changes to saved jobs and application status." checked={settings.emailUpdates} onChange={(value) => update("emailUpdates", value)} />
                  <Toggle label="Interview alerts" description="Get notified when an interview is scheduled or updated." checked={settings.interviewAlerts} onChange={(value) => update("interviewAlerts", value)} />
                  <Toggle label="Weekly activity summary" description="A weekly email with your application activity and results." checked={settings.weeklySummary} onChange={(value) => update("weeklySummary", value)} />
                </div>
              </section>

              <section id="privacy" className={`${PANEL} scroll-mt-24 px-6 pb-6 pt-6`} style={d(1)} aria-labelledby="privacy-heading">
                <SectionHeading id="privacy-heading" title="Privacy and data" description="Control how your profile is used and what stays on this device." path={NAV[3].path} />
                <Toggle label="Use my profile for job matching" description="Allow Lakshya to use your profile details to rank job matches." checked={settings.profileVisibility} onChange={(value) => update("profileVisibility", value)} />
                <div className="mt-2 rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4">
                  <p className="text-sm font-semibold text-zinc-200">Data on this device</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">These settings are stored in this browser only.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={resetDefaults} className={GHOST}>Reset to defaults</button>
                    <button type="button" onClick={clearSavedData} className="inline-flex h-9 items-center gap-2 rounded-full border border-rose-400/30 px-4 text-sm font-medium text-rose-300 outline-none transition hover:bg-rose-400/10 focus-visible:ring-2 focus-visible:ring-rose-400/50 active:scale-95">Clear saved settings</button>
                  </div>
                </div>
              </section>

              <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0b0f18]/90 px-5 py-3 shadow-[0_10px_40px_-10px_rgba(0,0,0,0.8)] backdrop-blur-xl">
                <p role="status" className={`flex items-center gap-2 text-sm ${dirty ? "text-amber-300" : "text-zinc-400"}`}>
                  {justSaved ? (
                    <span className="pop-in grid h-5 w-5 place-items-center rounded-full bg-emerald-400/20 text-emerald-300"><svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg></span>
                  ) : (
                    <span className={`h-1.5 w-1.5 rounded-full ${dirty ? "warn-dot bg-amber-400" : "bg-emerald-400"}`} aria-hidden="true" />
                  )}
                  {justSaved ? "Saved on this device" : dirty ? "You have unsaved changes" : "No unsaved changes"}
                </p>
                <div className="flex items-center gap-2">
                  {dirty && <button type="button" onClick={discardChanges} className={`${GHOST} swap`}>Discard</button>}
                  <button type="submit" className="sheen inline-flex h-10 items-center justify-center rounded-full bg-indigo-400 px-6 text-sm font-semibold text-zinc-950 shadow-[0_0_24px_-4px_rgba(129,140,248,0.8)] outline-none transition hover:bg-indigo-300 focus-visible:ring-4 focus-visible:ring-indigo-400/30 active:scale-95">Save changes</button>
                </div>
              </div>
            </form>
          </div>

          <aside className="hidden space-y-4 lg:sticky lg:top-6 lg:block" aria-label="Account summary">
            <div className={`${PANEL} p-5`} style={d(1)}>
              <div className="flex items-center gap-3">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-400 to-violet-500 font-semibold text-white">{initials}</span>
                <div className="min-w-0">
                  <p className={`${display.className} truncate text-base font-semibold text-white`}>{settings.fullName || "Your profile"}</p>
                  <p className="truncate text-xs text-zinc-500">{settings.email}</p>
                </div>
              </div>
              <p className={`mt-4 flex items-center gap-2 rounded-xl bg-white/[0.04] px-3 py-2 text-xs ${dirty ? "text-amber-300" : "text-zinc-400"}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${dirty ? "warn-dot bg-amber-400" : "bg-emerald-400"}`} aria-hidden="true" />
                {dirty ? "Unsaved changes" : "Saved settings stay in this browser"}
              </p>
            </div>

            <nav className={`${PANEL} p-2.5`} style={d(2)} aria-label="Jump to section">
              <ul className="space-y-0.5">
                {NAV.map((item) => {
                  const on = active === item.id;
                  return (
                    <li key={item.id}>
                      <button type="button" onClick={() => goTo(item.id)} aria-current={on ? "true" : undefined} className={`relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-indigo-400/60 ${on ? "bg-indigo-400/10 text-white" : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"}`}>
                        <span aria-hidden="true" className={`absolute inset-y-2.5 left-0 w-0.5 rounded-full bg-indigo-400 shadow-[0_0_10px_rgba(129,140,248,0.9)] transition-opacity duration-300 ${on ? "opacity-100" : "opacity-0"}`} />
                        <span className={on ? "text-indigo-300" : "text-zinc-500"}><Icon path={item.path} /></span>
                        {item.label}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className={`${PANEL} p-5`} style={d(3)}>
              <h2 className={`${display.className} text-sm font-semibold text-white`}>Search at a glance</h2>
              <p className="mt-0.5 text-xs text-zinc-500">How jobs will be found for you</p>
              <dl className="mt-4 space-y-3 text-sm">
                {[
                  ["Role", settings.targetRole || "Not set"],
                  ["Work", settings.workMode],
                  ["Experience", settings.experience],
                  ["Location", settings.location || "Not set"],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-baseline justify-between gap-3">
                    <dt className="text-zinc-500">{label}</dt>
                    <dd className="truncate text-right font-medium text-zinc-200">{value}</dd>
                  </div>
                ))}
                <div className="flex items-baseline justify-between gap-3 border-t border-white/[0.07] pt-3">
                  <dt className="text-zinc-500">Pace</dt>
                  <dd className={`font-medium ${settings.dailyCap <= SAFE_CAP ? "text-emerald-300" : "text-amber-300"}`}>{settings.dailyCap} a day</dd>
                </div>
              </dl>
            </div>
          </aside>
        </div>
      </main>

      {notice && <div role="status" className="swap fixed bottom-5 right-5 z-50 flex max-w-[calc(100vw-2.5rem)] items-center gap-3 rounded-xl border border-white/10 bg-[#0f1422] px-4 py-3 text-sm font-medium text-white shadow-[0_10px_40px_-8px_rgba(99,102,241,0.55)]"><span className="live-dot h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" aria-hidden="true" />{notice}<button type="button" onClick={() => setNotice("")} aria-label="Dismiss notification" className="text-zinc-400 hover:text-white">×</button></div>}
      </div>
    </ProtectedRoute>
  );
}