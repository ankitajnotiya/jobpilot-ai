"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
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
    <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.3-1.6 3.9-5.4 3.9-3.3 0-5.9-2.7-5.9-6s2.6-6 5.9-6c1.9 0 3.2.8 4 1.5l2.7-2.6C16.8 3.1 14.7 2.2 12 2.2 6.9 2.2 2.7 6.4 2.7 11.5S6.9 20.8 12 20.8c6.9 0 11.4-4.9 11.4-11.7 0-.8-.1-1.4-.2-2H12Z" />
    <path fill="#34A853" d="M3.8 7.1l3.6 2.6c1-1.9 3.4-3.3 6.2-3.3 1.9 0 3.2.8 4 1.5l2.7-2.6C16.8 3.1 14.7 2.2 12 2.2 8.1 2.2 4.7 4.5 3.8 7.1Z" />
    <path fill="#FBBC05" d="M3.8 16.9A9.7 9.7 0 0 1 3.3 12c0-1 .2-2 .5-2.9l3.8 2.8c-.2.6-.3 1.2-.3 2.1 0 .8.1 1.5.3 2.1L3.8 16.9Z" />
    <path fill="#4285F4" d="M12 20.8c2.7 0 4.9-.9 6.6-2.5l-3.1-2.6c-.9.6-2 .9-3.5.9-2.8 0-5.2-1.9-5.9-4.5l-3.6 2.8A9.7 9.7 0 0 0 12 20.8Z" />
  </svg>
);

const icon = "h-[18px] w-[18px]";
const svgProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

const MailIcon = () => (
  <svg {...svgProps} className={icon}>
    <rect x="3" y="5" width="18" height="14" rx="3" />
    <path d="m4 7 8 6 8-6" />
  </svg>
);
const LockIcon = () => (
  <svg {...svgProps} className={icon}>
    <rect x="4" y="10" width="16" height="10" rx="3" />
    <path d="M8 10V7a4 4 0 0 1 8 0v3" />
  </svg>
);
const UserIcon = () => (
  <svg {...svgProps} className={icon}>
    <path d="M20 21a8 8 0 1 0-16 0" />
    <circle cx="12" cy="8" r="4" />
  </svg>
);
const LogoMark = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3" />
  </svg>
);
const Tick = ({ className = "h-3 w-3" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m5 12 5 5 9-10" />
  </svg>
);

const EMAIL_RE = /^\S+@\S+\.\S+$/;
const strengthLabels = ["", "Weak", "Okay", "Good", "Strong"];
const strengthColors = ["#E3DDF5", "#FF6B57", "#F5A524", "#5B3FD6", "#10B981"];

function passwordScore(p: string) {
  if (!p) return 0;
  let s = 0;
  if (p.length >= 6) s++;
  if (p.length >= 10) s++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
  if (/\d/.test(p) || /[^A-Za-z0-9]/.test(p)) s++;
  return Math.max(s, 1);
}

export default function SignupPage() {
  const { signup } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [agree, setAgree] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [shakeKey, setShakeKey] = useState(0);
  const [ringReady, setRingReady] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setRingReady(true), 700);
    return () => clearTimeout(t);
  }, []);

  const score = passwordScore(password);
  const matches = confirmPassword.length > 0 && password === confirmPassword;

  const checks = [
    { label: "Name added", ok: name.trim().length > 1 },
    { label: "Email verified format", ok: EMAIL_RE.test(email) },
    { label: "Strong password", ok: score >= 3 },
    { label: "Passwords match", ok: matches },
  ];
  const pct = Math.round((checks.filter((c) => c.ok).length / checks.length) * 100);
  const CIRC = 163.4;

  const initials =
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase() || "?";

  function fail(msg: string) {
    setError(msg);
    setShakeKey((k) => k + 1);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (!name.trim()) return fail("Please enter your full name");
    if (!EMAIL_RE.test(email)) return fail("Please enter a valid email address");
    if (password.length < 6) return fail("Password must be at least 6 characters long");
    if (password !== confirmPassword) return fail("Passwords do not match");
    if (!agree) return fail("Please accept the terms and privacy policy to continue");

    setLoading(true);
    const result = await signup(name.trim(), email.trim(), password);

    if (result.success) {
      setDone(true);
    } else {
      fail(result.error || 'Signup failed. Please try again.');
    }

    setLoading(false);
  }

  const inputWrap =
    "group flex h-[52px] items-center gap-3 rounded-2xl border border-[#E3DDF5] bg-white px-4 text-[#8B83A8] transition-all duration-300 hover:border-[#CFC6F2] focus-within:border-[#5B3FD6] focus-within:text-[#5B3FD6] focus-within:shadow-[0_14px_26px_-14px_rgba(91,63,214,0.55)] focus-within:ring-4 focus-within:ring-[#5B3FD6]/15";
  const inputBase =
    "h-full w-full bg-transparent text-[0.95rem] text-[#1C1237] outline-none placeholder:text-[#A9A2C2]";
  const labelCls = "mb-1.5 block text-[0.85rem] font-semibold text-[#1C1237]";
  const delay = (n: number) => ({ animationDelay: `${0.08 * n + 0.1}s` });

  return (
    <main className={`${body.className} min-h-screen bg-[#FBF9FF] lg:grid lg:min-h-screen lg:grid-cols-[1.08fr_1fr]`}>
      <style>{`
        @keyframes rise { from { opacity: 0; transform: translateY(26px) rotate(var(--r, 0deg)); } to { opacity: 1; transform: translateY(0) rotate(var(--r, 0deg)); } }
        @keyframes drift { 0%,100% { transform: translateY(0) rotate(var(--r, 0deg)); } 50% { transform: translateY(-8px) rotate(var(--r, 0deg)); } }
        @keyframes fieldIn { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes pop { 0% { transform: scale(.6); opacity: 0; } 70% { transform: scale(1.06); } 100% { transform: scale(1); opacity: 1; } }
        @keyframes shake { 0%,100% { transform: translateX(0); } 20% { transform: translateX(-6px); } 40% { transform: translateX(5px); } 60% { transform: translateX(-4px); } 80% { transform: translateX(3px); } }
        @keyframes pulseRing { 0% { box-shadow: 0 0 0 0 rgba(255,122,89,.55); } 100% { box-shadow: 0 0 0 12px rgba(255,122,89,0); } }
        .card-in { opacity: 0; animation: rise .8s cubic-bezier(.2,.8,.2,1) forwards, drift 7s ease-in-out 1.6s infinite; }
        .field-in { opacity: 0; animation: fieldIn .6s cubic-bezier(.2,.8,.2,1) forwards; }
        .pop-in { animation: pop .5s cubic-bezier(.2,.8,.2,1) both; }
        .shake { animation: shake .4s ease-in-out; }
        .pulse { animation: pulseRing 2s ease-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .card-in { opacity: 1; animation: none; transform: rotate(var(--r, 0deg)); }
          .field-in { opacity: 1; animation: none; }
          .pop-in, .shake, .pulse { animation: none; }
        }
      `}</style>

      {/* LEFT — live profile preview */}
      <section className="relative hidden overflow-hidden bg-[#241456] text-white lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-14">
        <div className="pointer-events-none absolute -left-24 top-1/3 h-[420px] w-[420px] rounded-full bg-[#5B3FD6] opacity-50 blur-[110px]" />
        <div className="pointer-events-none absolute -right-20 -top-20 h-[320px] w-[320px] rounded-full bg-[#FF7A59] opacity-40 blur-[110px]" />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: "radial-gradient(#fff 1px, transparent 1px)", backgroundSize: "22px 22px" }}
        />

        <header className="relative flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#FF7A59] text-[#241456]">
            <LogoMark className="h-5 w-5" />
          </div>
          <span className={`${display.className} text-[1.35rem] font-bold tracking-tight`}>Lakshya</span>
        </header>

        <div className="relative my-8">
          <h2 className={`${display.className} max-w-[460px] text-[2.8rem] font-extrabold leading-[1.04] tracking-[-0.035em] xl:text-[3.1rem]`}>
            Start your next chapter.
          </h2>
          <p className="mt-4 max-w-[400px] text-[1.02rem] leading-relaxed text-[#CFC6F2]">
            Fill in the form and watch your profile come together. AI starts matching you with roles right after.
          </p>

          <div className="relative mt-9 h-[330px] w-full max-w-[520px]">
            {/* Live profile card */}
            <div
              className="card-in absolute left-0 top-0 w-[340px] rounded-3xl bg-[#FFF6EC] p-5 text-[#1C1237] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.55)]"
              style={{ ["--r" as string]: "-2deg", animationDelay: "0.1s, 1.6s" }}
            >
              <div className="flex items-center gap-3">
                <div
                  className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-[1rem] font-bold text-[#241456] transition-colors duration-500"
                  style={{ background: name.trim() ? "linear-gradient(135deg,#FFB59F,#FF7A59)" : "#EADFCF" }}
                >
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <p className={`${display.className} truncate text-[1.05rem] font-bold leading-tight`}>
                    {name.trim() || "Your name"}
                  </p>
                  <p className="text-[0.78rem] text-[#6B6286]">Open to work</p>
                </div>
                <div className="relative h-[52px] w-[52px] shrink-0">
                  <svg viewBox="0 0 64 64" className="h-full w-full -rotate-90" aria-hidden="true">
                    <circle cx="32" cy="32" r="26" fill="none" stroke="#EDE7FF" strokeWidth="7" />
                    <circle
                      cx="32"
                      cy="32"
                      r="26"
                      fill="none"
                      stroke="#5B3FD6"
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray={CIRC}
                      strokeDashoffset={ringReady ? CIRC * (1 - pct / 100) : CIRC}
                      style={{ transition: "stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)" }}
                    />
                  </svg>
                  <span className="absolute inset-0 grid place-items-center text-[0.72rem] font-bold text-[#4B2AAD]">{pct}%</span>
                </div>
              </div>

              <ul className="mt-5 space-y-2.5">
                {checks.map((c) => (
                  <li key={c.label} className="flex items-center gap-3 text-[0.85rem]">
                    <span
                      className={`grid h-5 w-5 place-items-center rounded-full border-2 transition-all duration-300 ${
                        c.ok ? "scale-110 border-[#10B981] bg-[#10B981] text-white" : "border-[#D9CFEF] text-transparent"
                      }`}
                    >
                      <Tick className="h-2.5 w-2.5" />
                    </span>
                    <span className={`transition-colors duration-300 ${c.ok ? "font-semibold text-[#1C1237]" : "text-[#8B83A8]"}`}>
                      {c.label}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Chips */}
            <div
              className="card-in absolute right-0 top-[36px] flex items-center gap-3 rounded-2xl bg-white p-3.5 pr-5 text-[#1C1237] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.55)]"
              style={{ ["--r" as string]: "3deg", animationDelay: "0.45s, 2s" }}
            >
              <span className="pulse grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#FF7A59] text-[0.85rem] font-bold text-[#241456]">24</span>
              <div>
                <p className={`${display.className} text-[0.95rem] font-bold leading-tight`}>New matches</p>
                <p className="text-[0.76rem] text-[#6B6286]">Waiting for your profile</p>
              </div>
            </div>

            <div
              className="card-in absolute bottom-0 right-6 flex items-center gap-3 rounded-2xl bg-[#241456] p-3.5 pr-5 text-white shadow-[0_30px_60px_-20px_rgba(0,0,0,0.7)] ring-1 ring-white/15"
              style={{ ["--r" as string]: "-1.5deg", animationDelay: "0.7s, 2.3s" }}
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#D9F7E8] text-[#0B7A52]">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m3 17 6-6 4 4 8-8" />
                  <path d="M15 7h6v6" />
                </svg>
              </span>
              <div>
                <p className={`${display.className} text-[0.95rem] font-bold leading-tight`}>Resume score +18</p>
                <p className="text-[0.76rem] text-[#CFC6F2]">after your first upload</p>
              </div>
            </div>
          </div>
        </div>

        <footer className="relative flex items-center gap-4">
          <div className="flex -space-x-2.5">
            {[
              ["AS", "linear-gradient(135deg,#FF9A7A,#FF5F6D)"],
              ["RK", "linear-gradient(135deg,#7DD3FC,#6366F1)"],
              ["PN", "linear-gradient(135deg,#FDE68A,#F59E0B)"],
              ["MJ", "linear-gradient(135deg,#86EFAC,#10B981)"],
            ].map(([i, bg]) => (
              <span key={i} className="grid h-9 w-9 place-items-center rounded-full border-2 border-[#241456] text-[0.7rem] font-bold text-[#241456]" style={{ background: bg }}>
                {i}
              </span>
            ))}
          </div>
          <p className="text-[0.88rem] leading-snug text-[#CFC6F2]">
            Join <span className="font-semibold text-white">12,400+ job seekers</span> building a stronger future
          </p>
        </footer>
      </section>

      {/* RIGHT — form */}
      <section className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-[420px]">
          <div className="field-in mb-8 flex items-center gap-3 lg:hidden" style={delay(0)}>
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#241456] text-[#FF9C80]">
              <LogoMark className="h-5 w-5" />
            </div>
            <span className={`${display.className} text-[1.35rem] font-bold tracking-tight text-[#241456]`}>Lakshya</span>
          </div>

          {done ? (
            <div role="status" aria-live="polite" className="py-10">
              <span className="pop-in grid h-16 w-16 place-items-center rounded-2xl bg-[#D9F7E8] text-[#0B7A52]">
                <Tick className="h-8 w-8" />
              </span>
              <h1 className={`${display.className} mt-6 text-[2.3rem] font-extrabold leading-[1.05] tracking-[-0.035em] text-[#1C1237]`}>
                You&apos;re in, {name.trim().split(/\s+/)[0]}!
              </h1>
              <p className="mt-2.5 text-[0.98rem] leading-relaxed text-[#6B6286]">
                Your account is ready. Login to upload your resume and see your first matches.
              </p>
              <Link
                href="/login"
                className="mt-8 flex h-[52px] w-full items-center justify-center rounded-2xl bg-[#241456] text-[1rem] font-semibold text-white shadow-[0_14px_28px_-10px_rgba(36,20,86,0.55)] transition hover:bg-[#32207A] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#5B3FD6]/30"
              >
                Go to login
              </Link>
            </div>
          ) : (
            <>
              <div className="field-in" style={delay(0)}>
                <h1 className={`${display.className} text-[2.3rem] font-extrabold leading-[1.05] tracking-[-0.035em] text-[#1C1237]`}>
                  Create account
                </h1>
                <p className="mt-2.5 text-[0.98rem] leading-relaxed text-[#6B6286]">
                  Sign up to unlock personalized job matches and career guidance.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="mt-8 space-y-4" noValidate>
                <div className="field-in" style={delay(1)}>
                  <label htmlFor="name" className={labelCls}>Full name</label>
                  <div className={inputWrap}>
                    <UserIcon />
                    <input id="name" type="text" autoComplete="name" placeholder="Enter your name" value={name} onChange={(e) => setName(e.target.value)} className={inputBase} />
                  </div>
                </div>

                <div className="field-in" style={delay(2)}>
                  <label htmlFor="email" className={labelCls}>Email address</label>
                  <div className={inputWrap}>
                    <MailIcon />
                    <input id="email" type="email" autoComplete="email" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className={inputBase} />
                  </div>
                </div>

                <div className="field-in" style={delay(3)}>
                  <label htmlFor="password" className={labelCls}>Password</label>
                  <div className={inputWrap}>
                    <LockIcon />
                    <input id="password" type={showPassword ? "text" : "password"} autoComplete="new-password" placeholder="Create a password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputBase} />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="rounded-md px-1 text-[0.8rem] font-semibold text-[#5B3FD6] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[#5B3FD6]/40"
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>

                  {/* strength meter */}
                  <div className="mt-2.5 flex items-center gap-3" aria-live="polite">
                    <div className="flex flex-1 gap-1.5">
                      {[1, 2, 3, 4].map((i) => (
                        <span
                          key={i}
                          className="h-1.5 flex-1 rounded-full transition-all duration-500"
                          style={{ background: i <= score ? strengthColors[score] : "#E3DDF5" }}
                        />
                      ))}
                    </div>
                    <span className="w-14 text-right text-[0.78rem] font-semibold" style={{ color: score ? strengthColors[score] : "#A9A2C2" }}>
                      {strengthLabels[score]}
                    </span>
                  </div>
                </div>

                <div className="field-in" style={delay(4)}>
                  <label htmlFor="confirmPassword" className={labelCls}>Confirm password</label>
                  <div className={`${inputWrap} ${matches ? "!border-[#10B981]" : ""}`}>
                    <LockIcon />
                    <input id="confirmPassword" type={showPassword ? "text" : "password"} autoComplete="new-password" placeholder="Confirm your password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className={inputBase} />
                    <span
                      className={`grid h-5 w-5 place-items-center rounded-full bg-[#10B981] text-white transition-all duration-300 ${
                        matches ? "scale-100 opacity-100" : "scale-50 opacity-0"
                      }`}
                    >
                      <Tick className="h-2.5 w-2.5" />
                    </span>
                  </div>
                </div>

                {error && (
                  <p key={shakeKey} role="alert" className="shake rounded-xl border border-[#FFC9BA] bg-[#FFF1EC] px-4 py-2.5 text-[0.85rem] text-[#B4411F]">
                    {error}
                  </p>
                )}

                <label className="field-in flex cursor-pointer items-start gap-2.5 text-[0.88rem] leading-snug text-[#4A4166]" style={delay(5)}>
                  <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-[#CFC6F2] accent-[#5B3FD6]" />
                  <span>
                    I agree to the{" "}
                    <a href="#" className="font-semibold text-[#5B3FD6] hover:underline">terms</a> and{" "}
                    <a href="#" className="font-semibold text-[#5B3FD6] hover:underline">privacy policy</a>
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  style={delay(6)}
                  className="field-in flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#241456] text-[1rem] font-semibold text-white shadow-[0_14px_28px_-10px_rgba(36,20,86,0.55)] transition hover:bg-[#32207A] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#5B3FD6]/30 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {loading ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                      Creating account...
                    </>
                  ) : (
                    "Create account"
                  )}
                </button>
              </form>

              <div className="field-in" style={delay(7)}>
                <div className="my-6 flex items-center gap-4 text-[0.8rem] text-[#A9A2C2]">
                  <span className="h-px flex-1 bg-[#E3DDF5]" />
                  or
                  <span className="h-px flex-1 bg-[#E3DDF5]" />
                </div>

                <button
                  type="button"
                  className="flex h-[52px] w-full items-center justify-center gap-3 rounded-2xl border border-[#E3DDF5] bg-white text-[0.97rem] font-semibold text-[#1C1237] transition hover:border-[#CFC6F2] hover:bg-[#FAF8FF] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#5B3FD6]/15"
                >
                  {googleIcon}
                  Continue with Google
                </button>

                <p className="mt-8 text-center text-[0.92rem] text-[#6B6286]">
                  Already have an account?{" "}
                  <Link href="/login" className="font-semibold text-[#5B3FD6] hover:underline">
                    Login
                  </Link>
                </p>
              </div>
            </>
          )}
        </div>
      </section>
    </main>
  );
}