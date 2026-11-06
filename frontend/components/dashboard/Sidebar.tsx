"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { display } from "@/lib/fonts";
import { useDashboardStats } from "@/lib/hooks/useDashboardStats";

const iconProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  className: "h-[18px] w-[18px] shrink-0",
  "aria-hidden": true,
};

function Icon({ children }: { children: ReactNode }) {
  return <svg {...iconProps}>{children}</svg>;
}

function LogoMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3" />
    </svg>
  );
}

const NAV: { label: string; href: string; icon: ReactNode; badge?: string }[] = [
  { label: "Dashboard", href: "/dashboard", icon: <Icon><rect x="3" y="3" width="7" height="9" rx="2" /><rect x="14" y="3" width="7" height="5" rx="2" /><rect x="14" y="12" width="7" height="9" rx="2" /><rect x="3" y="16" width="7" height="5" rx="2" /></Icon> },
  { label: "Portals", href: "/portals", icon: <Icon><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></Icon> },
  { label: "Job Feed", href: "/jobs", icon: <Icon><rect x="3" y="7" width="18" height="13" rx="3" /><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" /></Icon> },
  // COMMENTED OUT: Review Queue page - disabled for now
  // { label: "Review Queue", href: "/review", icon: <Icon><path d="m9 11 3 3 8-8" /><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h8" /></Icon> },
  { label: "Auto-Apply Rules", href: "/rules", icon: <Icon><path d="m13 2-9 12h7l-1 8 9-12h-7l1-8Z" /></Icon> },
  { label: "Applications", href: "/applications", icon: <Icon><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" /><path d="M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2" /><path d="M9 12h6M9 16h6" /></Icon> },
  { label: "Tracker", href: "/tracker", icon: <Icon><path d="M8 6h13M8 12h13M8 18h13" /><circle cx="4" cy="6" r="1" /><circle cx="4" cy="12" r="1" /><circle cx="4" cy="18" r="1" /></Icon> },
  { label: "Resume", href: "/resume", icon: <Icon><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></Icon> },
  { label: "Analytics", href: "/analytics", icon: <Icon><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></Icon> },
  { label: "Settings", href: "/settings", icon: <Icon><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.0 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" /></Icon> },
];

type Props = {
  active?: string;
  open: boolean;
  onClose: () => void;
};

export default function Sidebar({ active = "Dashboard", open, onClose }: Props) {
  const statsQuery = useDashboardStats();
  const applied = statsQuery.data?.applied_today ?? 0;
  const cap = statsQuery.data?.daily_limit ?? 20;
  const [fill, setFill] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setFill(Math.min((applied / cap) * 100, 100)), 250);
    return () => window.clearTimeout(timer);
  }, [applied, cap]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  return (
    <>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close navigation"
        tabIndex={open ? 0 : -1}
        className={`fixed inset-0 z-30 bg-[#07090f]/70 backdrop-blur-[2px] transition-opacity duration-300 lg:hidden ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
      />
      <aside
        aria-label="Sidebar navigation"
        className={`fixed inset-y-0 left-0 z-40 flex w-[220px] flex-col overflow-hidden border-r border-white/[0.07] bg-[#0b0f18] text-white transition-transform duration-300 ease-out lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="relative flex items-center gap-3 px-6 pb-6 pt-7">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#4F46E5] text-white"><LogoMark className="h-5 w-5" /></div>
          <span className={`${display.className} text-[1.3rem] font-bold`}>JobPilot AI</span>
          <button type="button" onClick={onClose} aria-label="Close navigation" className="ml-auto grid h-9 w-9 place-items-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 lg:hidden">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
        </div>

        <nav className="relative flex-1 space-y-1 overflow-y-auto px-3" aria-label="Main">
          {NAV.map((item) => {
            const isActive = item.label === active;
            return (
              <Link
                key={item.label}
                href={item.href}
                onClick={onClose}
                aria-current={isActive ? "page" : undefined}
                className={`group relative flex h-11 items-center gap-3 rounded-xl px-3.5 text-[0.92rem] font-medium outline-none transition-all duration-200 focus-visible:ring-2 focus-visible:ring-indigo-400 ${isActive ? "bg-white/10 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)]" : "text-zinc-400 hover:bg-white/[0.06] hover:text-white"}`}
              >
                <span className={`absolute -left-3 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-indigo-400 transition-all duration-300 ${isActive ? "opacity-100" : "scale-y-0 opacity-0"}`} />
                <span className={`transition-transform duration-200 group-hover:translate-x-0.5 ${isActive ? "text-indigo-300" : ""}`}>{item.icon}</span>
                <span className="flex-1">{item.label}</span>
                {item.badge && <span className="grid h-5 min-w-[22px] place-items-center rounded-full bg-indigo-400 px-1.5 text-[0.7rem] font-bold text-[#07090f]">{item.badge}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="relative p-4">
          <div className="rounded-[12px] border border-white/[0.07] bg-[#0b0f18] p-4 text-white shadow-[0_16px_32px_-20px_rgba(0,0,0,0.55)]">
            <div className="flex items-baseline justify-between">
              <p className={`${display.className} text-[0.95rem] font-bold`}>Today</p>
              <p className="text-[0.85rem] font-semibold text-indigo-300">{applied} / {cap}</p>
            </div>
            <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={applied} aria-valuemin={0} aria-valuemax={cap} aria-label="Daily apply cap">
              <div className="h-full rounded-full bg-emerald-400" style={{ width: `${fill}%`, transition: "width 1s cubic-bezier(.2,.8,.2,1)" }} />
            </div>
            <p className="mt-2 text-[0.76rem] text-zinc-500">daily apply cap</p>
          </div>
        </div>
      </aside>
    </>
  );
}