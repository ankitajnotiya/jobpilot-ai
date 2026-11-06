"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import { useAuth } from "@/contexts/AuthContext";

const display = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});
const body = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const googleIcon = (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5">
    <path
      fill="#EA4335"
      d="M12 10.2v3.9h5.4c-.2 1.3-1.6 3.9-5.4 3.9-3.3 0-5.9-2.7-5.9-6s2.6-6 5.9-6c1.9 0 3.2.8 4 1.5l2.7-2.6C16.8 3.1 14.7 2.2 12 2.2 6.9 2.2 2.7 6.4 2.7 11.5S6.9 20.8 12 20.8c6.9 0 11.4-4.9 11.4-11.7 0-.8-.1-1.4-.2-2H12Z"
    />
    <path
      fill="#34A853"
      d="M3.8 7.1l3.6 2.6c1-1.9 3.4-3.3 6.2-3.3 1.9 0 3.2.8 4 1.5l2.7-2.6C16.8 3.1 14.7 2.2 12 2.2 8.1 2.2 4.7 4.5 3.8 7.1Z"
    />
    <path
      fill="#FBBC05"
      d="M3.8 16.9A9.7 9.7 0 0 1 3.3 12c0-1 .2-2 .5-2.9l3.8 2.8c-.2.6-.3 1.2-.3 2.1 0 .8.1 1.5.3 2.1L3.8 16.9Z"
    />
    <path
      fill="#4285F4"
      d="M12 20.8c2.7 0 4.9-.9 6.6-2.5l-3.1-2.6c-.9.6-2 .9-3.5.9-2.8 0-5.2-1.9-5.9-4.5l-3.6 2.8A9.7 9.7 0 0 0 12 20.8Z"
    />
  </svg>
);

const MailIcon = () => (
  <svg
    viewBox="0 0 24 24"
    className="h-[18px] w-[18px]"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="3" y="5" width="18" height="14" rx="3" />
    <path d="m4 7 8 6 8-6" />
  </svg>
);

const LockIcon = () => (
  <svg
    viewBox="0 0 24 24"
    className="h-[18px] w-[18px]"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="4" y="10" width="16" height="10" rx="3" />
    <path d="M8 10V7a4 4 0 0 1 8 0v3" />
  </svg>
);

const avatars = [
  { initials: "AS", bg: "linear-gradient(135deg,#FF9A7A,#FF5F6D)" },
  { initials: "RK", bg: "linear-gradient(135deg,#7DD3FC,#6366F1)" },
  { initials: "PN", bg: "linear-gradient(135deg,#FDE68A,#F59E0B)" },
  { initials: "MJ", bg: "linear-gradient(135deg,#86EFAC,#10B981)" },
];

const sparks = [
  { left: "6%", size: 5, dur: "14s", delay: "0s", x: "18px" },
  { left: "16%", size: 3, dur: "11s", delay: "3s", x: "-14px" },
  { left: "27%", size: 6, dur: "17s", delay: "6s", x: "22px" },
  { left: "38%", size: 3, dur: "12s", delay: "1.5s", x: "-20px" },
  { left: "49%", size: 4, dur: "15s", delay: "8s", x: "16px" },
  { left: "58%", size: 6, dur: "13s", delay: "4s", x: "-24px" },
  { left: "68%", size: 3, dur: "16s", delay: "9.5s", x: "20px" },
  { left: "77%", size: 5, dur: "12s", delay: "2.5s", x: "-16px" },
  { left: "86%", size: 4, dur: "18s", delay: "7s", x: "14px" },
  { left: "94%", size: 3, dur: "13s", delay: "5s", x: "-18px" },
];

const jobs = [
  "Product Designer",
  "Frontend Engineer",
  "Data Analyst",
  "Growth Marketer",
  "ML Engineer",
  "UX Researcher",
  "Backend Developer",
  "Content Strategist",
];

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setError("Please enter a valid email address, such as name@example.com");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters long");
      return;
    }

    setLoading(true);
    const result = await login(email.trim(), password);

    if (result.success) {
      router.push("/dashboard");
    } else {
      setError(result.error || 'Login failed. Please try again.');
    }

    setLoading(false);
  }

  const inputWrap =
    "group flex h-[52px] items-center gap-3 rounded-2xl border border-[#E3DDF5] bg-white px-4 text-[#8B83A8] transition-all duration-300 hover:border-[#CFC6F2] focus-within:-translate-y-0.5 focus-within:border-[#5B3FD6] focus-within:text-[#5B3FD6] focus-within:shadow-[0_14px_26px_-14px_rgba(91,63,214,0.55)] focus-within:ring-4 focus-within:ring-[#5B3FD6]/15";
  const inputBase =
    "h-full w-full bg-transparent text-[0.95rem] text-[#1C1237] outline-none placeholder:text-[#A9A2C2]";

  return (
    <main
      className={`${body.className} h-screen overflow-hidden bg-[#FBF9FF] lg:grid lg:grid-cols-[1.08fr_1fr]`}
    >
      <style>{`
        @keyframes rise {
          from { opacity: 0; transform: translateY(28px) rotate(var(--r, 0deg)); }
          to { opacity: 1; transform: translateY(0) rotate(var(--r, 0deg)); }
        }
        @keyframes drift {
          0%,100% { transform: translate(0,0) rotate(var(--r, 0deg)); }
          50% { transform: translate(var(--sx, 0px),-12px) rotate(calc(var(--r, 0deg) * -0.4)); }
        }
        @keyframes spin360 {
          to { transform: rotate(360deg); }
        }
        @keyframes marquee {
          to { transform: translateX(-50%); }
        }
        @keyframes slot {
          0%,20% { transform: translateY(0); }
          25%,45% { transform: translateY(-20px); }
          50%,70% { transform: translateY(-40px); }
          75%,95% { transform: translateY(-60px); }
          100% { transform: translateY(-80px); }
        }
        @keyframes sparkup {
          0% { transform: translate(0,0) scale(.6); opacity: 0; }
          10% { opacity: .9; }
          85% { opacity: .5; }
          100% { transform: translate(var(--x, 0px),-105vh) scale(1.1); opacity: 0; }
        }
        @keyframes toast {
          0% { opacity: 0; transform: translateY(14px) scale(.94); }
          6%,38% { opacity: 1; transform: translateY(0) scale(1); }
          46%,100% { opacity: 0; transform: translateY(-8px) scale(.97); }
        }
        @keyframes scan {
          0% { transform: translateY(-10%); opacity: 0; }
          15%,85% { opacity: 1; }
          100% { transform: translateY(1000%); opacity: 0; }
        }
        @keyframes badgepulse {
          0%,100% { box-shadow: 0 0 0 0 rgba(16,185,129,.45); }
          50% { box-shadow: 0 0 0 7px rgba(16,185,129,0); }
        }
        @keyframes barfill {
          0%,100% { width: 38%; }
          50% { width: 92%; }
        }
        @keyframes blob {
          0%,100% { transform: translate(0,0) scale(1); }
          33% { transform: translate(36px,-28px) scale(1.12); }
          66% { transform: translate(-24px,22px) scale(.94); }
        }
        @keyframes gridpan {
          to { background-position: 22px 22px; }
        }
        @keyframes ringfill {
          from { stroke-dasharray: 0 164; }
          to { stroke-dasharray: 134 164; }
        }
        @keyframes fadeup {
          from { opacity: 0; transform: translateY(18px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes slidein {
          from { opacity: 0; transform: translateX(-26px); }
          to { opacity: 1; transform: translateX(0); }
        }
        @keyframes pop {
          0% { opacity: 0; transform: scale(.3); }
          70% { opacity: 1; transform: scale(1.12); }
          100% { opacity: 1; transform: scale(1); }
        }
        @keyframes ping {
          0% { transform: scale(1); opacity: .7; }
          100% { transform: scale(2.8); opacity: 0; }
        }
        @keyframes shine {
          0% { transform: translateX(-130%) skewX(-18deg); }
          55%,100% { transform: translateX(480%) skewX(-18deg); }
        }
        @keyframes shake {
          0%,100% { transform: translateX(0); }
          20% { transform: translateX(-7px); }
          40% { transform: translateX(6px); }
          60% { transform: translateX(-4px); }
          80% { transform: translateX(3px); }
        }
        @keyframes pulseglow {
          0%,100% { box-shadow: 0 0 0 0 rgba(255,122,89,.5); }
          50% { box-shadow: 0 0 0 10px rgba(255,122,89,0); }
        }

        .card-in {
          opacity: 0;
          animation: rise .8s cubic-bezier(.2,.8,.2,1) forwards, drift var(--dur, 7s) ease-in-out 1.6s infinite;
          transition: filter .3s ease;
        }
        .spin-slow { animation: spin360 60s linear infinite; }
        .spin-rev { animation: spin360 90s linear infinite reverse; }
        .marquee-track { animation: marquee 32s linear infinite; }
        .marquee-wrap:hover .marquee-track { animation-play-state: paused; }
        .slot-track { animation: slot 10s cubic-bezier(.65,0,.35,1) 1.5s infinite; }
        .spark { animation: sparkup var(--dur, 14s) linear var(--dl, 0s) infinite; }
        .toast-a { animation: toast 12s ease-in-out 2.4s infinite; }
        .toast-b { animation: toast 12s ease-in-out 8.4s infinite; }
        .scan-line { animation: scan 3.6s ease-in-out 2s infinite; }
        .badge-pulse { animation: pop .55s cubic-bezier(.3,1.4,.5,1) both, badgepulse 2.4s ease-out 1.6s infinite; animation-delay: var(--d, 0s), 1.6s; }
        .bar-fill { animation: barfill 5s ease-in-out 1.5s infinite; }
        .card-in:hover {
          animation-play-state: running, paused;
          filter: brightness(1.04);
        }
        .fade-up {
          animation: fadeup .75s cubic-bezier(.2,.8,.2,1) both;
          animation-delay: var(--d, 0s);
        }
        .slide-in {
          animation: slidein .8s cubic-bezier(.2,.8,.2,1) both;
          animation-delay: var(--d, 0s);
        }
        .pop-in {
          animation: pop .55s cubic-bezier(.3,1.4,.5,1) both;
          animation-delay: var(--d, 0s);
        }
        .blob-a { animation: blob 16s ease-in-out infinite; }
        .blob-b { animation: blob 20s ease-in-out -6s infinite reverse; }
        .grid-pan { animation: gridpan 8s linear infinite; }
        .ring-fill { animation: ringfill 1.5s cubic-bezier(.3,.8,.2,1) 1.1s both; }
        .ping-ring { animation: ping 1.8s cubic-bezier(0,0,.2,1) infinite; }
        .shine-sweep { animation: shine 5.5s ease-in-out 2.4s infinite; }
        .shake-in { animation: shake .45s ease both; }
        .logo-glow { animation: pulseglow 3s ease-out infinite; }

        .btn-shine { position: relative; overflow: hidden; }
        .btn-shine::after {
          content: "";
          position: absolute;
          top: 0; bottom: 0; left: 0;
          width: 35%;
          background: linear-gradient(90deg, transparent, rgba(255,255,255,.28), transparent);
          transform: translateX(-130%) skewX(-18deg);
          pointer-events: none;
        }
        .btn-shine:hover:not(:disabled)::after {
          animation: shine 1s ease-in-out;
        }

        @media (prefers-reduced-motion: reduce) {
          .card-in {
            opacity: 1;
            animation: none;
            transform: rotate(var(--r, 0deg));
          }
          .fade-up, .slide-in, .pop-in, .blob-a, .blob-b, .grid-pan,
          .ring-fill, .ping-ring, .shine-sweep, .shake-in, .logo-glow,
          .spin-slow, .spin-rev, .marquee-track, .slot-track, .spark,
          .toast-a, .toast-b, .scan-line, .badge-pulse, .bar-fill {
            animation: none;
          }
          .spark, .toast-a, .toast-b, .scan-line { display: none; }
        }
      `}</style>

      <section className="relative hidden overflow-hidden bg-[#241456] text-white lg:flex lg:flex-col lg:justify-between lg:p-8 xl:p-10">
        <div className="blob-a pointer-events-none absolute -left-24 top-1/3 h-[340px] w-[340px] rounded-full bg-[#5B3FD6] opacity-50 blur-[110px]" />
        <div className="blob-b pointer-events-none absolute -right-20 -top-20 h-[260px] w-[260px] rounded-full bg-[#FF7A59] opacity-40 blur-[110px]" />
        <div className="blob-b pointer-events-none absolute -bottom-24 right-10 h-[220px] w-[220px] rounded-full bg-[#7C5CFF] opacity-30 blur-[100px]" />
        <div
          className="grid-pan pointer-events-none absolute inset-0 opacity-[0.08]"
          style={{
            backgroundImage: "radial-gradient(#fff 1px, transparent 1px)",
            backgroundSize: "22px 22px",
          }}
        />

        <div className="pointer-events-none absolute -right-48 top-1/2 -translate-y-1/2">
          <div className="spin-slow relative h-[460px] w-[460px] rounded-full border border-white/10">
            <span className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rounded-full bg-[#FF7A59] shadow-[0_0_18px_4px_rgba(255,122,89,0.65)]" />
            <span className="absolute -bottom-1 left-[22%] h-2 w-2 rounded-full bg-white/70" />
          </div>
          <div className="spin-rev absolute left-1/2 top-1/2 h-[680px] w-[680px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-white/10">
            <span className="absolute -top-1 left-[30%] h-2 w-2 rounded-full bg-[#9B86FF] shadow-[0_0_14px_3px_rgba(155,134,255,0.7)]" />
            <span className="absolute right-0 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-[#FFB59F]" />
          </div>
        </div>

        {sparks.map((s, i) => (
          <span
            key={i}
            className="spark pointer-events-none absolute -bottom-3 rounded-full bg-white/80"
            style={{
              left: s.left,
              width: s.size,
              height: s.size,
              boxShadow: "0 0 10px 2px rgba(255,255,255,0.45)",
              ["--dur" as string]: s.dur,
              ["--dl" as string]: s.delay,
              ["--x" as string]: s.x,
            }}
          />
        ))}

        <header
          className="slide-in relative flex items-center gap-3"
          style={{ ["--d" as string]: "0s" }}
        >
          <div className="logo-glow grid h-10 w-10 place-items-center rounded-xl bg-[#FF7A59] text-[#241456] transition-transform duration-500 hover:rotate-[-8deg] hover:scale-110">
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="8" />
              <circle cx="12" cy="12" r="3" />
              <path d="M12 2v3" />
            </svg>
          </div>
          <span className={`${display.className} text-[1.35rem] font-bold tracking-tight`}>
            Lakshya
          </span>

          <div className="ml-auto flex items-center gap-2 rounded-full border border-white/15 bg-white/10 py-1.5 pl-3 pr-4 text-[0.78rem] text-[#E6E0FF] backdrop-blur">
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="ping-ring absolute inline-flex h-full w-full rounded-full bg-[#34D399]" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#34D399]" />
            </span>
            <span>Matching</span>
            <span className="relative inline-block h-5 w-[84px] overflow-hidden font-semibold text-white">
              <span className="slot-track block">
                {["Designers", "Developers", "Analysts", "Marketers", "Designers"].map((t, i) => (
                  <span key={i} className="block h-5 leading-5">
                    {t}
                  </span>
                ))}
              </span>
            </span>
          </div>
        </header>

        <div className="relative my-4">
          <h2
            className={`${display.className} fade-up max-w-[460px] text-[2.4rem] font-extrabold leading-[1.04] tracking-[-0.035em] xl:text-[3rem]`}
            style={{ ["--d" as string]: "0.15s" }}
          >
            Your next job, powered by AI.
          </h2>
          <p
            className="fade-up mt-4 max-w-[400px] text-[1rem] leading-relaxed text-[#CFC6F2]"
            style={{ ["--d" as string]: "0.3s" }}
          >
            Upload your resume and let the platform match your skills to the right
            opportunities and guide you through each step.
          </p>

          <div className="relative mt-6 h-[280px] w-full max-w-[500px]">
            <div className="toast-a pointer-events-none absolute right-0 top-0 z-10 flex w-[172px] items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-3 py-2 text-[0.72rem] leading-snug text-white opacity-0 shadow-lg backdrop-blur">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#34D399] text-[0.65rem] font-bold text-[#0B3B2A]">
                ✓
              </span>
              Recruiter viewed your profile
            </div>
            <div className="toast-b pointer-events-none absolute right-0 top-0 z-10 flex w-[172px] items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-3 py-2 text-[0.72rem] leading-snug text-white opacity-0 shadow-lg backdrop-blur">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#FF7A59] text-[0.65rem] font-bold text-[#241456]">
                +3
              </span>
              New matches found for you
            </div>

            <div
              className="card-in absolute left-0 top-0 w-[310px] overflow-hidden rounded-3xl bg-[#FFF6EC] p-4 text-[#1C1237] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.55)]"
              style={{
                ["--r" as string]: "-2.5deg",
                ["--dur" as string]: "7s",
                ["--sx" as string]: "6px",
                animationDelay: "0.1s, 1.6s",
              }}
            >
              <div className="shine-sweep pointer-events-none absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-transparent via-white/70 to-transparent" />
              <div className="flex items-start gap-3">
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#241456] text-sm font-bold text-[#FFB59F]">
                  Rz
                </div>
                <div className="min-w-0 flex-1">
                  <p className={`${display.className} text-[1rem] font-bold leading-tight`}>
                    Product Designer
                  </p>
                  <p className="mt-0.5 text-[0.76rem] text-[#6B6286]">
                    Razorpay · Bengaluru · Hybrid
                  </p>
                </div>
                <span
                  className="badge-pulse rounded-full bg-[#D9F7E8] px-2.5 py-1 text-[0.72rem] font-semibold text-[#0B7A52]"
                  style={{ ["--d" as string]: "0.9s" }}
                >
                  94% match
                </span>
              </div>
              <div className="mt-4 flex flex-wrap gap-2 text-[0.72rem] font-medium">
                <span
                  className="pop-in rounded-full bg-[#EDE7FF] px-3 py-1 text-[#4B2AAD]"
                  style={{ ["--d" as string]: "1.05s" }}
                >
                  Figma
                </span>
                <span
                  className="pop-in rounded-full bg-[#EDE7FF] px-3 py-1 text-[#4B2AAD]"
                  style={{ ["--d" as string]: "1.2s" }}
                >
                  Design systems
                </span>
                <span
                  className="pop-in rounded-full bg-[#FFE3DA] px-3 py-1 text-[#B4411F]"
                  style={{ ["--d" as string]: "1.35s" }}
                >
                  ₹18–24 LPA
                </span>
              </div>
            </div>

            <div
              className="card-in absolute right-0 top-[95px] w-[250px] overflow-hidden rounded-3xl bg-white p-4 text-[#1C1237] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.55)]"
              style={{
                ["--r" as string]: "2deg",
                ["--dur" as string]: "8.5s",
                ["--sx" as string]: "-7px",
                animationDelay: "0.35s, 1.9s",
              }}
            >
              <div className="scan-line pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#5B3FD6] to-transparent opacity-0" />
              <div className="flex items-center gap-4">
                <svg viewBox="0 0 64 64" className="h-14 w-14 shrink-0 -rotate-90" aria-hidden="true">
                  <circle cx="32" cy="32" r="26" fill="none" stroke="#EDE7FF" strokeWidth="7" />
                  <circle
                    className="ring-fill"
                    cx="32"
                    cy="32"
                    r="26"
                    fill="none"
                    stroke="#5B3FD6"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray="134 164"
                  />
                </svg>
                <div>
                  <p className={`${display.className} text-[1.5rem] font-extrabold leading-none`}>
                    82<span className="text-[0.85rem] font-semibold text-[#8B83A8]">/100</span>
                  </p>
                  <p className="mt-1 text-[0.75rem] text-[#6B6286]">Resume score</p>
                </div>
              </div>
              <p className="mt-3 rounded-xl bg-[#F5F2FF] px-3 py-2 text-[0.75rem] leading-snug text-[#4B2AAD]">
                Add two strong project metrics and your score can reach 90+.
              </p>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#EDE7FF]">
                <div className="bar-fill h-full rounded-full bg-gradient-to-r from-[#5B3FD6] to-[#FF7A59]" />
              </div>
            </div>

            <div
              className="card-in absolute bottom-0 left-8 flex w-[290px] items-center gap-3 rounded-3xl bg-[#FF7A59] p-4 text-[#241456] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.55)]"
              style={{
                ["--r" as string]: "-1deg",
                ["--dur" as string]: "6s",
                ["--sx" as string]: "5px",
                animationDelay: "0.6s, 2.2s",
              }}
            >
              <div className="relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#241456] text-[#FFD2C4]">
                <svg
                  viewBox="0 0 24 24"
                  className="h-6 w-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="3" y="5" width="18" height="16" rx="3" />
                  <path d="M3 10h18M8 3v4M16 3v4" />
                </svg>
                <span className="absolute -right-1 -top-1 flex h-3 w-3">
                  <span className="ping-ring absolute inline-flex h-full w-full rounded-full bg-[#34D399]" />
                  <span className="relative inline-flex h-3 w-3 rounded-full border-2 border-[#FF7A59] bg-[#34D399]" />
                </span>
              </div>
              <div>
                <p className={`${display.className} text-[0.96rem] font-bold leading-tight`}>
                  Interview tomorrow at 11:00 AM
                </p>
                <p className="text-[0.76rem] opacity-80">AI mock round is ready</p>
              </div>
            </div>
          </div>
        </div>

        <div
          className="marquee-wrap relative -mx-8 hidden overflow-hidden py-1 xl:-mx-10 [@media(min-height:760px)]:block"
          style={{
            maskImage: "linear-gradient(90deg, transparent, #000 12%, #000 88%, transparent)",
            WebkitMaskImage: "linear-gradient(90deg, transparent, #000 12%, #000 88%, transparent)",
          }}
        >
          <div className="marquee-track flex w-max gap-3">
            {[...jobs, ...jobs].map((j, i) => (
              <span
                key={i}
                className="flex items-center gap-2 whitespace-nowrap rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-[0.78rem] font-medium text-[#E6E0FF] backdrop-blur"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#FF7A59]" />
                {j}
              </span>
            ))}
          </div>
        </div>

        <footer className="relative flex items-center gap-4">
          <div className="flex -space-x-2.5">
            {avatars.map((a, i) => (
              <span
                key={a.initials}
                className="pop-in grid h-9 w-9 place-items-center rounded-full border-2 border-[#241456] text-[0.7rem] font-bold text-[#241456] transition-transform duration-300 hover:-translate-y-1.5 hover:scale-110"
                style={{ background: a.bg, ["--d" as string]: `${1.4 + i * 0.12}s` }}
              >
                {a.initials}
              </span>
            ))}
          </div>
          <p
            className="fade-up flex items-center gap-2 text-[0.88rem] leading-snug text-[#CFC6F2]"
            style={{ ["--d" as string]: "1.9s" }}
          >
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="ping-ring absolute inline-flex h-full w-full rounded-full bg-[#34D399]" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#34D399]" />
            </span>
            <span>
              This month, <span className="font-semibold text-white">12,400+ people</span> reached offers
            </span>
          </p>
        </footer>
      </section>

      <section className="relative flex h-full items-center justify-center overflow-hidden px-5 py-10 sm:px-10">
        <div className="blob-a pointer-events-none absolute -right-24 -top-24 h-[280px] w-[280px] rounded-full bg-[#E4DBFF] opacity-60 blur-[90px]" />
        <div className="blob-b pointer-events-none absolute -bottom-24 -left-16 h-[240px] w-[240px] rounded-full bg-[#FFD9CC] opacity-50 blur-[90px]" />

        <div className="relative w-full max-w-[420px]">
          <div
            className="fade-up mb-8 flex items-center gap-3 lg:hidden"
            style={{ ["--d" as string]: "0s" }}
          >
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#241456] text-[#FF9C80]">
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="8" />
                <circle cx="12" cy="12" r="3" />
                <path d="M12 2v3" />
              </svg>
            </div>
            <span className={`${display.className} text-[1.35rem] font-bold tracking-tight text-[#241456]`}>
              Lakshya
            </span>
          </div>

          <h1
            className={`${display.className} fade-up text-[2.2rem] font-extrabold leading-[1.05] tracking-[-0.035em] text-[#1C1237]`}
            style={{ ["--d" as string]: "0.1s" }}
          >
            Welcome back
          </h1>
          <p
            className="fade-up mt-2.5 text-[0.98rem] leading-relaxed text-[#6B6286]"
            style={{ ["--d" as string]: "0.2s" }}
          >
            Sign in to continue your job search and build your next opportunity.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-4" noValidate>
            <div className="fade-up" style={{ ["--d" as string]: "0.3s" }}>
              <label htmlFor="email" className="mb-1.5 block text-[0.85rem] font-semibold text-[#1C1237]">
                Email address
              </label>
              <div className={inputWrap}>
                <MailIcon />
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputBase}
                />
              </div>
            </div>

            <div className="fade-up" style={{ ["--d" as string]: "0.4s" }}>
              <label htmlFor="password" className="mb-1.5 block text-[0.85rem] font-semibold text-[#1C1237]">
                Password
              </label>
              <div className={inputWrap}>
                <LockIcon />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={inputBase}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="rounded-md px-1 text-[0.8rem] font-semibold text-[#5B3FD6] outline-none transition active:scale-90 hover:underline focus-visible:ring-2 focus-visible:ring-[#5B3FD6]/40"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {error && (
              <p
                role="alert"
                className="shake-in rounded-xl border border-[#FFC9BA] bg-[#FFF1EC] px-4 py-2.5 text-[0.85rem] text-[#B4411F]"
              >
                {error}
              </p>
            )}

            <div
              className="fade-up flex items-center justify-between pt-1 text-[0.88rem]"
              style={{ ["--d" as string]: "0.5s" }}
            >
              <label className="flex cursor-pointer items-center gap-2 text-[#4A4166]">
                <input type="checkbox" className="h-4 w-4 rounded border-[#CFC6F2] accent-[#5B3FD6]" />
                Remember me
              </label>
              <a href="/forgot-password" className="font-semibold text-[#5B3FD6] transition hover:underline">
                Forgot password?
              </a>
            </div>

            <button
              type="submit"
              disabled={loading}
              style={{ ["--d" as string]: "0.6s" }}
              className="btn-shine fade-up flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#241456] text-[1rem] font-semibold text-white shadow-[0_14px_28px_-10px_rgba(36,20,86,0.55)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#32207A] hover:shadow-[0_20px_34px_-12px_rgba(36,20,86,0.65)] active:translate-y-0 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#5B3FD6]/30 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:translate-y-0"
            >
              {loading ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  Logging in...
                </>
              ) : (
                "Login"
              )}
            </button>
          </form>

          <div
            className="fade-up my-6 flex items-center gap-4 text-[0.8rem] text-[#A9A2C2]"
            style={{ ["--d" as string]: "0.7s" }}
          >
            <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#E3DDF5]" />
            or
            <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#E3DDF5]" />
          </div>

          <button
            type="button"
            style={{ ["--d" as string]: "0.8s" }}
            className="fade-up flex h-[52px] w-full items-center justify-center gap-3 rounded-2xl border border-[#E3DDF5] bg-white text-[0.97rem] font-semibold text-[#1C1237] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#CFC6F2] hover:bg-[#FAF8FF] hover:shadow-[0_14px_26px_-14px_rgba(36,20,86,0.35)] active:translate-y-0 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#5B3FD6]/15"
          >
            <span className="transition-transform duration-300 group-hover:rotate-12">{googleIcon}</span>
            Continue with Google
          </button>

          <p
            className="fade-up mt-8 text-center text-[0.92rem] text-[#6B6286]"
            style={{ ["--d" as string]: "0.9s" }}
          >
            New account?{" "}
            <a href="/signup" className="font-semibold text-[#5B3FD6] hover:underline">
              Sign up for free
            </a>
          </p>
        </div>
      </section>
    </main>
  );
}