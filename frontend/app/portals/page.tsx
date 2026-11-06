"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import Sidebar from "@/components/dashboard/Sidebar";
import DashboardHeader from "@/components/dashboard/DashboardHeader";
import ProtectedRoute from "@/components/ProtectedRoute";
import { body, display } from "@/lib/fonts";
import { api, type PortalConnection } from "@/lib/api";

type Portal = {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  status: string;
  tone: "green" | "amber" | "gray" | "purple";
  mode: string;
  connected: boolean;
};

const INITIAL_PORTALS: Portal[] = [
  { id: "linkedin", name: "LinkedIn", description: "Browser session detected by extension", icon: "in", color: "bg-[#0875C9]", status: "Not linked", tone: "gray", mode: "Assist (1-click)", connected: false },
  { id: "naukri", name: "Naukri", description: "Daily cap + pacing ON", icon: "N", color: "bg-[#2345B8]", status: "Not linked", tone: "gray", mode: "Assist (1-click)", connected: false },
  { id: "indeed", name: "Indeed", description: "Browser session detected by extension", icon: "i", color: "bg-[#285DB7]", status: "Not linked", tone: "gray", mode: "Discover only", connected: false },
  { id: "apna", name: "Apna", description: "Web + app jobs", icon: "a", color: "bg-[#13A85B]", status: "Not linked", tone: "gray", mode: "Assist (1-click)", connected: false },
  { id: "foundit", name: "Foundit / Shine", description: "Alerts email parse", icon: "F", color: "bg-[#753DF2]", status: "Not linked", tone: "gray", mode: "Discover only", connected: false },
  { id: "greenhouse", name: "Greenhouse / Lever / Ashby", description: "Official public job feeds", icon: "GH", color: "bg-[#17233C]", status: "48 boards", tone: "green", mode: "Auto-discover", connected: false },
  { id: "aggregators", name: "Adzuna / JSearch / Jooble", description: "Aggregator APIs", icon: "Ad", color: "bg-[#F59E0B]", status: "API keys set", tone: "green", mode: "Auto-discover", connected: false },
  { id: "wellfound", name: "Wellfound / Internshala", description: "Startup + fresher roles", icon: "W", color: "bg-[#182334]", status: "Not linked", tone: "gray", mode: "Assist (1-click)", connected: false },
  { id: "company", name: "Company career pages", description: "Paste any careers link", icon: "@", color: "bg-[#E32778]", status: "+ Add", tone: "purple", mode: "Custom URL", connected: false },
];

/* Dark control-room palette, same family as the dashboard: one periwinkle accent, green/amber only for status. */
const STATUS_STYLES = {
  green: "bg-emerald-400/15 text-emerald-300",
  amber: "bg-amber-400/15 text-amber-300",
  gray: "bg-white/[0.08] text-zinc-400",
  purple: "bg-indigo-400/15 text-indigo-300",
} as const;

const STATUS_DOT = {
  green: "bg-emerald-400",
  amber: "bg-amber-400",
  gray: "bg-zinc-500",
  purple: "bg-indigo-400",
} as const;

const MODE_OPTIONS = ["Assist (1-click)", "Discover only", "Auto-discover", "Custom URL"];
const portalKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "");
const PORTAL_URLS: Record<string, string> = {
  naukri: "https://www.naukri.com/",
  linkedin: "https://www.linkedin.com/",
  indeed: "https://www.indeed.com/",
};

const MODE_BAR: Record<string, string> = {
  "Assist (1-click)": "bg-indigo-400",
  "Discover only": "bg-sky-400",
  "Auto-discover": "bg-emerald-400",
  "Custom URL": "bg-violet-300",
};

const SAFETY = [
  { title: "No passwords stored", text: "Portal password hum store nahi karte." },
  { title: "You log in yourself", text: "Aap apne browser me khud login karte ho." },
  { title: "Only on your click", text: "Extension usi session me, aapke click par kaam karta hai." },
];

const PANEL = "panel spot reveal";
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

/* Sections fade and rise as they scroll into view (also picks up cards added later). */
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

function PortalStat({ label, value, hint, index, tone, path }: { label: string; value: number; hint: string; index: number; tone: string; path: string }) {
  const [ref, seen] = useInView<HTMLElement>();
  const count = useCountUp(seen ? value : 0, 900, 120 + index * 90);
  return (
    <article ref={ref} className="group bg-[#0b0f18] p-5 transition-colors hover:bg-[#0f1422]">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-zinc-400">{label}</p>
        <svg viewBox="0 0 24 24" className={`h-[18px] w-[18px] transition-transform duration-300 group-hover:scale-125 ${tone}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
      </div>
      <p className={`${display.className} mt-4 text-5xl font-semibold leading-none tracking-tight text-white tabular-nums`}>{count}</p>
      <p className="mt-2 text-xs text-zinc-500">{hint}</p>
    </article>
  );
}

/* Coverage: one segment per portal that lights up when connected, plus how the portals are split by mode. */
function Coverage({ portals }: { portals: Portal[] }) {
  const [ref, seen] = useInView<HTMLElement>();
  const total = portals.length;
  const connected = portals.filter((portal) => portal.connected).length;
  const pct = total > 0 ? Math.round((connected / total) * 100) : 0;
  const animatedPct = useCountUp(seen ? pct : 0, 1000, 150);
  return (
    <section ref={ref} className={`${PANEL} relative overflow-hidden p-6 lg:col-span-8`} style={d(2)} aria-labelledby="coverage-heading">
      <span aria-hidden="true" className="floaty pointer-events-none absolute -right-20 -top-20 h-52 w-52 rounded-full bg-indigo-500/15 blur-3xl" />
      <div className="relative">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="coverage-heading" className={`${display.className} text-lg font-semibold text-white`}>Coverage</h2>
            <p className="mt-0.5 text-sm text-zinc-500">How many portals are feeding you jobs</p>
          </div>
          <div className="text-right">
            <p className={`${display.className} text-5xl font-semibold leading-none tracking-tight text-white tabular-nums`}>{animatedPct}<span className="text-2xl text-zinc-500">%</span></p>
            <p className="mt-1 text-xs text-zinc-500">{connected} of {total} portals connected</p>
          </div>
        </div>

        <div className="mt-6 flex gap-1.5" role="img" aria-label={`${connected} of ${total} portals connected`}>
          {portals.map((portal, i) => (
            <span key={portal.id} title={`${portal.name}: ${portal.connected ? "connected" : "not connected"}`} className={`bar-x sheen h-3 flex-1 rounded-full transition-colors duration-500 ${portal.connected ? "bg-gradient-to-r from-indigo-500 to-violet-300 shadow-[0_0_14px_-2px_rgba(129,140,248,0.8)]" : "bg-white/10"}`} style={{ animationDelay: `${0.3 + i * 0.08}s` }} />
          ))}
        </div>

        <ul className="mt-7 grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {MODE_OPTIONS.map((mode, i) => {
            const count = portals.filter((portal) => portal.mode === mode).length;
            return (
              <li key={mode}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="flex items-center gap-2 text-sm text-zinc-300"><span className={`h-1.5 w-1.5 rounded-full ${MODE_BAR[mode]}`} aria-hidden="true" />{mode}</span>
                  <span className={`${display.className} text-lg font-semibold tabular-nums text-white`}>{count}</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.07]"><div className={`bar-x sheen h-full rounded-full ${MODE_BAR[mode]}`} style={{ width: `${count > 0 ? Math.max(6, (count / Math.max(1, total)) * 100) : 0}%`, animationDelay: `${0.5 + i * 0.12}s` }} /></div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

function Safety() {
  return (
    <aside className={`${PANEL} relative overflow-hidden p-6 lg:col-span-4`} style={d(3)} aria-label="Security notice">
      <span aria-hidden="true" className="floaty pointer-events-none absolute -bottom-16 -left-16 h-44 w-44 rounded-full bg-emerald-500/15 blur-3xl" style={{ animationDelay: "-5s" }} />
      <div className="relative flex h-full flex-col">
        <div className="flex items-center gap-3">
          <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300">
            <span className="ping-ring absolute inset-0 rounded-xl border border-emerald-400/50" aria-hidden="true" />
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6l-8-3ZM9 12l2 2 4-4" /></svg>
          </span>
          <div>
            <h2 className={`${display.className} text-lg font-semibold text-white`}>Safety</h2>
            <p className="text-sm text-zinc-500">Your accounts stay yours</p>
          </div>
        </div>
        <ul className="mt-5 space-y-3">
          {SAFETY.map((item, i) => (
            <li key={item.title} className="rise flex items-start gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-3" style={d(i)}>
              <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-400/20 text-emerald-300">
                <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg>
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">{item.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">{item.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}

export default function PortalsPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [portals, setPortals] = useState<Portal[]>(INITIAL_PORTALS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [customUrl, setCustomUrl] = useState("");
  const [notice, setNotice] = useState("");
  const [connectionError, setConnectionError] = useState("");
  useSpotlight();
  useReveal();

  const selectedPortal = portals.find((portal) => portal.id === selectedId) ?? null;
  const modalOpen = connectOpen || selectedPortal !== null;

  useEffect(() => {
    let active = true;
    const syncConnections = async () => {
      const response = await api.getPortals();
      if (!active) return;
      if (response.error) {
        setConnectionError(`Portal connection status could not be loaded: ${response.error}`);
        return;
      }

      const connections = response.data ?? [];
      setConnectionError("");
      setPortals((current) => {
        const statusById = new Map<string, PortalConnection>();
        connections.forEach((connection) => statusById.set(portalKey(connection.name), connection));
        const updateFromConnection = (portal: Portal, connection: PortalConnection | undefined): Portal => {
          if (!connection) return { ...portal, connected: false, status: portal.id === "greenhouse" ? "48 boards" : portal.id === "aggregators" ? "API keys set" : "Not linked", tone: portal.id === "greenhouse" || portal.id === "aggregators" ? "green" : "gray" };
          if (connection.status === "connected") return { ...portal, connected: true, status: "Connected", tone: "green" };
          if (connection.status === "reauth_required") return { ...portal, connected: false, status: "Re-login", tone: "amber" };
          return { ...portal, connected: false, status: "Not linked", tone: "gray" };
        };
        const knownIds = new Set(current.map((portal) => portalKey(portal.id)));
        const updated = current.map((portal) =>
          updateFromConnection(portal, statusById.get(portalKey(portal.id)))
        );
        const added = connections
          .filter((connection) => !knownIds.has(portalKey(connection.name)))
          .map((connection) => {
            const name = connection.name
              .split(/[-_ ]+/)
              .filter(Boolean)
              .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
              .join(" ");
            const portal: Portal = {
              id: connection.name.toLowerCase().replace(/[^a-z0-9-]+/g, "-"),
              name,
              description: "Browser session detected by extension",
              icon: name.slice(0, 2),
              color: "bg-[#2345B8]",
              status: "Not linked",
              tone: "gray",
              mode: "Assist (1-click)",
              connected: false,
            };
            return updateFromConnection(portal, connection);
          });
        return [...updated, ...added];
      });
    };

    void syncConnections();
    const interval = window.setInterval(() => void syncConnections(), 10000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  const connectedCount = portals.filter((portal) => portal.connected).length;
  const attentionCount = portals.filter((portal) => portal.tone === "amber").length;
  const notLinkedCount = portals.filter((portal) => portal.tone === "gray").length;
  const autoCount = portals.filter((portal) => portal.mode === "Auto-discover").length;
  const cards = [
    { label: "Connected", value: connectedCount, hint: `of ${portals.length} portals`, tone: "text-emerald-400", path: "M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" },
    { label: "Needs attention", value: attentionCount, hint: "Re-login required", tone: "text-amber-400", path: "M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" },
    { label: "Not linked", value: notLinkedCount, hint: "Ready to connect", tone: "text-sky-400", path: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM8 12h8" },
    { label: "Auto-discover", value: autoCount, hint: "Feeds running on their own", tone: "text-violet-400", path: "M13 2 3 14h9l-1 8 10-12h-9l1-8Z" },
  ];

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setConnectOpen(false);
        setSelectedId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen]);

  function updatePortal(id: string, update: Partial<Portal>) {
    setPortals((current) => current.map((portal) => portal.id === id ? { ...portal, ...update } : portal));
  }

  function openPortal(portal: Portal) {
    const url = PORTAL_URLS[portal.id] ?? (portal.id.startsWith("custom-") ? portal.description : null);
    if (!url) {
      setNotice(`Automatic login detection is not available for ${portal.name} yet.`);
      return;
    }

    window.open(url, "_blank", "noopener,noreferrer");
    setConnectOpen(false);
    setSelectedId(null);
    setNotice(`Log in to ${portal.name}; the extension will sync its status automatically.`);
  }

  function addCustomPortal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const url = customUrl.trim();
    if (!url) return;
    const custom: Portal = {
      id: `custom-${Date.now()}`,
      name: new URL(url.startsWith("http") ? url : `https://${url}`).hostname.replace(/^www\./, ""),
      description: url,
      icon: "↗",
      color: "bg-[#E32778]",
      status: "Not linked",
      tone: "gray",
      mode: "Custom URL",
      connected: false,
    };
    setPortals((current) => [...current, custom]);
    setCustomUrl("");
    setConnectOpen(false);
    setNotice(`${custom.name} added. Automatic connection detection is not available for custom URLs.`);
  }

  return (
    <ProtectedRoute>
      <div className={`${body.className} stage min-h-screen text-zinc-100 lg:pl-[220px]`}>
      <style>{`
        @keyframes rise { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes liveDot { 0%, 100% { opacity: 1; box-shadow: 0 0 0 0 rgba(52,211,153,.6); } 50% { opacity: .6; box-shadow: 0 0 0 6px rgba(52,211,153,0); } }
        @keyframes warnDot { 0%, 100% { opacity: 1; box-shadow: 0 0 0 0 rgba(251,191,36,.6); } 50% { opacity: .6; box-shadow: 0 0 0 6px rgba(251,191,36,0); } }
        @keyframes floaty { 0%, 100% { transform: translate(0, 0); } 50% { transform: translate(-22px, 18px); } }
        @keyframes growX { from { transform: scaleX(0); } to { transform: scaleX(1); } }
        @keyframes sheen { to { transform: translateX(100%); } }
        @keyframes ping { from { transform: scale(1); opacity: .8; } to { transform: scale(2.1); opacity: 0; } }
        @keyframes swap { from { opacity: 0; transform: translateY(12px) scale(.98); filter: blur(4px); } to { opacity: 1; transform: translateY(0) scale(1); filter: blur(0); } }
        @keyframes fadeIn { from { opacity: 0; } }
        .stage { background-color: #07090f; background-image: radial-gradient(900px 420px at 72% -8%, rgba(99,102,241,.16), transparent 70%), radial-gradient(rgba(255,255,255,.045) 1px, transparent 1px); background-size: auto, 24px 24px; }
        .panel { position: relative; border-radius: 22px; border: 1px solid rgba(255,255,255,.07); background: linear-gradient(180deg, rgba(255,255,255,.045), rgba(255,255,255,.015)); }
        .panel::before { content: ""; position: absolute; inset: -1px; border-radius: inherit; padding: 1px; pointer-events: none; opacity: 0; transition: opacity .3s; background: radial-gradient(240px circle at var(--mx, -200px) var(--my, -200px), rgba(129,140,248,.85), transparent 65%); -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude; }
        .panel:hover::before { opacity: 1; }
        .reveal { opacity: 0; transform: translateY(26px) scale(.985); transition: opacity .8s cubic-bezier(.2,.8,.2,1), transform .8s cubic-bezier(.2,.8,.2,1); transition-delay: calc(var(--i, 0) * 80ms); }
        .reveal.in { opacity: 1; transform: none; }
        .reveal:not(.in) :is(.bar-x, .rise, .ping-ring, .live-dot, .warn-dot) { animation-play-state: paused; }
        .rise { animation: rise .7s cubic-bezier(.2,.8,.2,1) backwards; animation-delay: calc(var(--i, 0) * 90ms + .3s); }
        .live-dot { animation: liveDot 2s ease-in-out infinite; }
        .warn-dot { animation: warnDot 1.6s ease-in-out infinite; }
        .floaty { animation: floaty 12s ease-in-out infinite; }
        .ping-ring { animation: ping 2.4s ease-out infinite; }
        .bar-x { transform-origin: left; animation: growX 1s cubic-bezier(.2,.8,.2,1) backwards; }
        .sheen { position: relative; overflow: hidden; }
        .sheen::after { content: ""; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 30%, rgba(255,255,255,.35) 50%, transparent 70%); transform: translateX(-100%); animation: sheen 3.2s ease-in-out 1.5s infinite; }
        .sheen-dark::after { background: linear-gradient(100deg, transparent 30%, rgba(99,102,241,.3) 50%, transparent 70%); }
        .swap { animation: swap .45s cubic-bezier(.2,.8,.2,1); }
        .backdrop-in { animation: fadeIn .25s ease; }
        .tile { transition: transform .3s cubic-bezier(.34,1.56,.64,1), box-shadow .3s; }
        .card:hover .tile { transform: scale(1.12) rotate(-5deg); box-shadow: 0 0 22px -2px rgba(129,140,248,.55); }
        @media (prefers-reduced-motion: reduce) {
          .rise, .live-dot, .warn-dot, .floaty, .ping-ring, .bar-x, .swap, .backdrop-in, .sheen::after { animation: none; }
          .reveal { opacity: 1; transform: none; transition: none; }
          .card:hover .tile { transform: none; }
        }
      `}</style>

      <Sidebar active="Portals" open={menuOpen} onClose={() => setMenuOpen(false)} />
      <DashboardHeader onMenu={() => setMenuOpen(true)} />

      <main className="mx-auto grid min-h-[calc(100vh-73px)] max-w-295 gap-4 px-5 py-6 sm:px-8 lg:grid-cols-12 lg:content-start">
        <div className="reveal flex flex-wrap items-center justify-between gap-4 lg:col-span-12" style={d(0)}>
          <div>
            <h1 className={`${display.className} text-[1.65rem] font-semibold leading-tight tracking-tight text-white sm:text-[1.85rem]`}>Portal Connections</h1>
            <p className="mt-1 text-sm text-zinc-400">Har portal ka mode aur risk level yahan se control karo</p>
          </div>
          <button type="button" onClick={() => setConnectOpen(true)} className="group inline-flex items-center gap-2 text-sm font-semibold text-white outline-none">
            <span className="sheen sheen-dark inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-zinc-900 shadow-[0_0_30px_-4px_rgba(129,140,248,0.7)] transition-transform duration-300 group-hover:scale-105 group-active:scale-95 group-focus-visible:ring-2 group-focus-visible:ring-indigo-400">
              <span aria-hidden="true" className="text-base leading-none">+</span> Connect portal
            </span>
          </button>
        </div>

        <section aria-label="Summary" className="reveal relative grid grid-cols-2 gap-px overflow-hidden rounded-[22px] border border-white/[0.07] bg-white/[0.07] lg:col-span-12 lg:grid-cols-4" style={d(1)}>
          {cards.map((stat, index) => <PortalStat key={stat.label} {...stat} index={index} />)}
        </section>

        {connectionError && <p role="alert" className="lg:col-span-12 rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">{connectionError}</p>}

        <section aria-label="Job portals" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-12 xl:grid-cols-3">
          {portals.map((portal, index) => (
            <article key={portal.id} className={`${PANEL} card relative overflow-hidden p-4`} style={d(index % 6)}>
              {portal.connected && <span aria-hidden="true" className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/60 to-transparent" />}
              <div className="grid grid-cols-[36px_minmax(0,1fr)_auto] items-start gap-3">
                <span className={`tile grid h-9 w-9 shrink-0 place-items-center rounded-[10px] ${portal.color} text-xs font-extrabold text-white ring-1 ring-white/15`} aria-hidden="true">{portal.icon}</span>
                <div className="min-w-0 pt-0.5">
                  <h2 className="text-sm font-semibold leading-tight text-white">{portal.name}</h2>
                  <p className="mt-0.5 truncate text-xs leading-tight text-zinc-500">{portal.description}</p>
                </div>
                <span className={`mt-0.5 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[0.68rem] font-semibold ${STATUS_STYLES[portal.tone]}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[portal.tone]} ${portal.tone === "green" ? "live-dot" : portal.tone === "amber" ? "warn-dot" : ""}`} aria-hidden="true" />
                  {portal.status}
                </span>
              </div>
              <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/[0.07] pt-3">
                <span className="min-w-0 truncate rounded-full bg-white/[0.06] px-2.5 py-1 text-[0.68rem] font-medium text-zinc-300">Mode: {portal.mode}</span>
                <button type="button" onClick={() => setSelectedId(portal.id)} className="h-8 shrink-0 rounded-lg border border-white/15 px-3.5 text-xs font-semibold text-zinc-200 outline-none transition-colors hover:border-indigo-400/50 hover:bg-white/[0.06] hover:text-white focus-visible:ring-2 focus-visible:ring-indigo-400/60">Manage</button>
              </div>
            </article>
          ))}
        </section>

        <Coverage portals={portals} />
        <Safety />
      </main>

      {notice && <div role="status" className="swap fixed bottom-5 right-5 z-50 flex max-w-[calc(100vw-2.5rem)] items-center gap-3 rounded-xl border border-white/10 bg-[#0f1422] px-4 py-3 text-sm font-medium text-white shadow-[0_10px_40px_-8px_rgba(99,102,241,0.55)]"><span className="live-dot h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" aria-hidden="true" />{notice}<button type="button" onClick={() => setNotice("")} aria-label="Dismiss notification" className="text-zinc-400 hover:text-white">×</button></div>}

      {(connectOpen || selectedPortal) && (
        <div className="backdrop-in fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) { setConnectOpen(false); setSelectedId(null); } }}>
          {connectOpen ? (
            <section role="dialog" aria-modal="true" aria-labelledby="connect-title" className="swap w-full max-w-[460px] rounded-2xl border border-white/10 bg-[#0b0f18] p-5 text-zinc-100 shadow-[0_30px_80px_-20px_rgba(99,102,241,0.45)] sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div><p className="text-[0.72rem] font-semibold uppercase tracking-[0.08em] text-indigo-300">Connections</p><h2 id="connect-title" className={`${display.className} mt-1 text-[1.4rem] font-semibold tracking-tight text-white`}>Connect a portal</h2><p className="mt-1 text-sm text-zinc-500">Choose a portal to set up in your browser.</p></div>
                <button type="button" onClick={() => setConnectOpen(false)} aria-label="Close dialog" className="grid h-8 w-8 place-items-center rounded-md text-zinc-400 transition-colors hover:bg-white/10 hover:text-white">×</button>
              </div>
              <div className="mt-5 space-y-2">
                {portals.filter((portal) => !portal.connected && PORTAL_URLS[portal.id]).map((portal) => (
                  <button key={portal.id} type="button" onClick={() => openPortal(portal)} className="group flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-left outline-none transition-colors hover:border-indigo-400/40 hover:bg-white/[0.07] focus-visible:ring-2 focus-visible:ring-indigo-400/60">
                    <span className={`grid h-8 w-8 place-items-center rounded-lg ${portal.color} text-xs font-bold text-white ring-1 ring-white/15`}>{portal.icon}</span><span className="flex-1"><span className="block text-sm font-semibold text-white">{portal.name}</span><span className="block text-xs text-zinc-500">{portal.description}</span></span><span className="text-xs font-semibold text-indigo-300 transition-transform group-hover:translate-x-0.5">Connect</span>
                  </button>
                ))}
              </div>
              <form onSubmit={addCustomPortal} className="mt-4 border-t border-white/[0.08] pt-4">
                <label className="block text-xs font-semibold text-zinc-300">Add a company careers URL<input type="url" required value={customUrl} onChange={(event) => setCustomUrl(event.target.value)} placeholder="https://careers.example.com" className="mt-1.5 h-10 w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 text-sm font-normal text-white outline-none placeholder:text-zinc-600 focus:border-indigo-400/70 focus:ring-4 focus:ring-indigo-400/15" /></label>
                <button type="submit" className="mt-3 h-9 rounded-lg bg-indigo-500 px-3.5 text-xs font-semibold text-white outline-none transition-colors hover:bg-indigo-400 focus-visible:ring-4 focus-visible:ring-indigo-400/30">Add custom URL</button>
              </form>
            </section>
          ) : selectedPortal ? (
            <section role="dialog" aria-modal="true" aria-labelledby="manage-title" className="swap w-full max-w-[420px] rounded-2xl border border-white/10 bg-[#0b0f18] p-5 text-zinc-100 shadow-[0_30px_80px_-20px_rgba(99,102,241,0.45)] sm:p-6">
              <div className="flex items-start gap-3">
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${selectedPortal.color} text-sm font-extrabold text-white ring-1 ring-white/15`}>{selectedPortal.icon}</span>
                <div className="min-w-0 flex-1"><h2 id="manage-title" className={`${display.className} text-[1.25rem] font-semibold leading-tight tracking-tight text-white`}>{selectedPortal.name}</h2><p className="mt-1 text-sm text-zinc-500">{selectedPortal.description}</p></div>
                <button type="button" onClick={() => setSelectedId(null)} aria-label="Close dialog" className="grid h-8 w-8 place-items-center rounded-md text-zinc-400 transition-colors hover:bg-white/10 hover:text-white">×</button>
              </div>
              <label className="mt-5 block text-xs font-semibold text-zinc-300">Connection mode<select value={selectedPortal.mode} onChange={(event) => updatePortal(selectedPortal.id, { mode: event.target.value })} className="mt-1.5 h-10 w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 text-sm font-medium text-white outline-none [color-scheme:dark] focus:border-indigo-400/70 focus:ring-4 focus:ring-indigo-400/15">{MODE_OPTIONS.map((mode) => <option key={mode}>{mode}</option>)}</select></label>
              <div className="mt-4 flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.04] px-3 py-2.5"><span className="text-xs font-medium text-zinc-400">Current status</span><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_STYLES[selectedPortal.tone]}`}><span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[selectedPortal.tone]}`} aria-hidden="true" />{selectedPortal.status}</span></div>
              <div className="mt-5 flex justify-end gap-2">
                <button type="button" onClick={() => setSelectedId(null)} className="h-9 rounded-lg border border-white/15 px-3.5 text-xs font-semibold text-zinc-200 transition-colors hover:bg-white/[0.07]">Close</button>
                {PORTAL_URLS[selectedPortal.id] && <button type="button" onClick={() => openPortal(selectedPortal)} className="h-9 rounded-lg bg-indigo-500 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-400">{selectedPortal.connected ? "Open portal" : selectedPortal.status === "Re-login" ? "Re-login" : "Connect portal"}</button>}
              </div>
            </section>
          ) : null}
        </div>
      )}
      </div>
    </ProtectedRoute>
  );
}