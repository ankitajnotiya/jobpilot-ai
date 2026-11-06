"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";

const display = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});
const body = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const MailIcon = () => (
  <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="5" width="18" height="14" rx="3" />
    <path d="m4 7 8 6 8-6" />
  </svg>
);

const KeyIcon = () => (
  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="8" cy="15" r="4" />
    <path d="m11 12 9-9M16 7l3 3M14 9l2 2" />
  </svg>
);

const LogoMark = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3" />
  </svg>
);

const steps = [
  { title: "Enter your email", text: "The one you signed up with." },
  { title: "Open the link", text: "It lands in your inbox in seconds." },
  { title: "Set a new password", text: "Then you're back to job hunting." },
];

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [token, setToken] = useState("");

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function sendLink() {
    setLoading(true);
    try {
      const response = await fetch('http://localhost:8000/api/forgot-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: email.trim(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to send reset link');
      }

      setToken(data.token);
      setSent(true);
      setCooldown(30);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send reset link. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setError("Please enter a valid email address");
      return;
    }
    await sendLink();
  }

  const inputWrap =
    "group flex h-[52px] items-center gap-3 rounded-2xl border border-[#E3DDF5] bg-white px-4 text-[#8B83A8] transition-all duration-300 hover:border-[#CFC6F2] focus-within:border-[#5B3FD6] focus-within:text-[#5B3FD6] focus-within:shadow-[0_14px_26px_-14px_rgba(91,63,214,0.55)] focus-within:ring-4 focus-within:ring-[#5B3FD6]/15";
  const inputBase =
    "h-full w-full bg-transparent text-[0.95rem] text-[#1C1237] outline-none placeholder:text-[#A9A2C2]";

  return (
    <main className={`${body.className} min-h-screen bg-[#FBF9FF] lg:grid lg:min-h-screen lg:grid-cols-[1.08fr_1fr]`}>
      <style>{`
        @keyframes rise { from { opacity: 0; transform: translateY(26px) rotate(var(--r, 0deg)); } to { opacity: 1; transform: translateY(0) rotate(var(--r, 0deg)); } }
        @keyframes drift { 0%,100% { transform: translateY(0) rotate(var(--r, 0deg)); } 50% { transform: translateY(-7px) rotate(var(--r, 0deg)); } }
        @keyframes pop { 0% { transform: scale(.6); opacity: 0; } 70% { transform: scale(1.06); } 100% { transform: scale(1); opacity: 1; } }
        .card-in { opacity: 0; animation: rise .8s cubic-bezier(.2,.8,.2,1) forwards, drift 7s ease-in-out 1.6s infinite; }
        .pop-in { animation: pop .5s cubic-bezier(.2,.8,.2,1) both; }
        @media (prefers-reduced-motion: reduce) {
          .card-in { opacity: 1; animation: none; transform: rotate(var(--r, 0deg)); }
          .pop-in { animation: none; }
        }
      `}</style>

      {/* LEFT — visual panel */}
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
            Locked out? We&apos;ll get you back in.
          </h2>
          <p className="mt-4 max-w-[400px] text-[1.02rem] leading-relaxed text-[#CFC6F2]">
            A secure reset link is one email away. Your saved jobs and resume are exactly where you left them.
          </p>

          {/* Email preview composition */}
          <div className="relative mt-9 h-[230px] w-full max-w-[500px]">
            <div
              className="card-in absolute left-0 top-0 w-[340px] rounded-3xl bg-[#FFF6EC] p-5 text-[#1C1237] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.55)]"
              style={{ ["--r" as string]: "-2deg", animationDelay: "0.1s, 1.6s" }}
            >
              <div className="flex items-center gap-3">
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-[#241456] text-[#FFB59F]">
                  <LogoMark className="h-[18px] w-[18px]" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[0.82rem] font-semibold leading-tight">Lakshya</p>
                  <p className="text-[0.72rem] text-[#6B6286]">to you · just now</p>
                </div>
              </div>
              <p className={`${display.className} mt-4 text-[1.1rem] font-bold leading-tight`}>Reset your password</p>
              <div className="mt-3 space-y-2">
                <span className="block h-2 w-full rounded-full bg-[#EADFCF]" />
                <span className="block h-2 w-4/5 rounded-full bg-[#EADFCF]" />
              </div>
              <span className="mt-4 inline-block rounded-xl bg-[#FF7A59] px-4 py-2 text-[0.82rem] font-semibold text-[#241456]">
                Reset password
              </span>
            </div>

            <div
              className="card-in absolute right-0 top-[84px] flex items-center gap-3 rounded-2xl bg-white p-4 pr-5 text-[#1C1237] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.55)]"
              style={{ ["--r" as string]: "2.5deg", animationDelay: "0.4s, 1.9s" }}
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#D9F7E8] text-[#0B7A52]">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
              </span>
              <div>
                <p className={`${display.className} text-[0.95rem] font-bold leading-tight`}>One-time secure link</p>
                <p className="text-[0.78rem] text-[#6B6286]">Expires in 15 minutes</p>
              </div>
            </div>
          </div>
        </div>

        {/* Steps — a real sequence */}
        <ol className="relative grid grid-cols-3 gap-5">
          {steps.map((s, i) => (
            <li key={s.title} className="relative">
              <div className="flex items-center gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/15 text-[0.82rem] font-bold">
                  {i + 1}
                </span>
                {i < steps.length - 1 && <span className="h-px flex-1 bg-white/20" />}
              </div>
              <p className="mt-3 text-[0.92rem] font-semibold leading-tight">{s.title}</p>
              <p className="mt-1 text-[0.8rem] leading-snug text-[#CFC6F2]">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* RIGHT — form / success */}
      <section className="flex min-h-screen flex-col px-5 py-8 sm:px-10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 lg:hidden">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#241456] text-[#FF9C80]">
              <LogoMark className="h-5 w-5" />
            </div>
            <span className={`${display.className} text-[1.25rem] font-bold tracking-tight text-[#241456]`}>Lakshya</span>
          </div>
          <Link
            href="/login"
            className="ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[0.88rem] font-semibold text-[#4A4166] transition hover:bg-[#EFEAFF] hover:text-[#5B3FD6] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#5B3FD6]/15 lg:ml-0"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m15 18-6-6 6-6" />
            </svg>
            Back to login
          </Link>
        </div>

        <div className="flex flex-1 items-center justify-center py-8">
          <div className="w-full max-w-[420px]">
            {!sent ? (
              <>
                <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[#EDE7FF] text-[#5B3FD6]">
                  <KeyIcon />
                </span>

                <h1 className={`${display.className} mt-6 text-[2.3rem] font-extrabold leading-[1.05] tracking-[-0.035em] text-[#1C1237]`}>
                  Forgot password?
                </h1>
                <p className="mt-2.5 text-[0.98rem] leading-relaxed text-[#6B6286]">
                  No worries. Enter your email and we&apos;ll send a link to set a new one.
                </p>

                <form onSubmit={handleSubmit} className="mt-8 space-y-4" noValidate>
                  <div>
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

                  {error && (
                    <p role="alert" className="rounded-xl border border-[#FFC9BA] bg-[#FFF1EC] px-4 py-2.5 text-[0.85rem] text-[#B4411F]">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#241456] text-[1rem] font-semibold text-white shadow-[0_14px_28px_-10px_rgba(36,20,86,0.55)] transition hover:bg-[#32207A] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#5B3FD6]/30 disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    {loading ? (
                      <>
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                        Sending...
                      </>
                    ) : (
                      "Send reset link"
                    )}
                  </button>
                </form>

                <p className="mt-8 text-center text-[0.92rem] text-[#6B6286]">
                  Remember your password?{" "}
                  <Link href="/login" className="font-semibold text-[#5B3FD6] hover:underline">
                    Back to login
                  </Link>
                </p>
              </>
            ) : (
              <div role="status" aria-live="polite">
                <div className="pop-in relative inline-block">
                  <span className="grid h-16 w-16 place-items-center rounded-2xl bg-[#EDE7FF] text-[#5B3FD6]">
                    <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="3" y="5" width="18" height="14" rx="3" />
                      <path d="m4 7 8 6 8-6" />
                    </svg>
                  </span>
                  <span className="absolute -bottom-1.5 -right-1.5 grid h-7 w-7 place-items-center rounded-full border-[3px] border-[#FBF9FF] bg-[#10B981] text-white">
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m5 12 5 5 9-10" />
                    </svg>
                  </span>
                </div>

                <h1 className={`${display.className} mt-6 text-[2.3rem] font-extrabold leading-[1.05] tracking-[-0.035em] text-[#1C1237]`}>
                  Check your inbox
                </h1>
                <p className="mt-2.5 text-[0.98rem] leading-relaxed text-[#6B6286]">
                  We sent a reset link to <span className="break-all font-semibold text-[#1C1237]">{email}</span>. It expires in 15 minutes.
                </p>

                <div className="mt-4 rounded-xl bg-[#F5F2FF] px-4 py-3 text-[0.85rem] leading-snug text-[#4B2AAD]">
                  <p className="font-semibold">Development Mode:</p>
                  <p className="break-all">Token: {token}</p>
                </div>

                <div className="mt-8 space-y-3">
                  <button
                    type="button"
                    onClick={sendLink}
                    disabled={loading || cooldown > 0}
                    className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#241456] text-[1rem] font-semibold text-white shadow-[0_14px_28px_-10px_rgba(36,20,86,0.55)] transition hover:bg-[#32207A] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#5B3FD6]/30 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {loading ? (
                      <>
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                        Sending...
                      </>
                    ) : cooldown > 0 ? (
                      `Resend link in ${cooldown}s`
                    ) : (
                      "Resend link"
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSent(false);
                      setCooldown(0);
                    }}
                    className="flex h-[52px] w-full items-center justify-center rounded-2xl border border-[#E3DDF5] bg-white text-[0.97rem] font-semibold text-[#1C1237] transition hover:border-[#CFC6F2] hover:bg-[#FAF8FF] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#5B3FD6]/15"
                  >
                    Use a different email
                  </button>

                  <Link
                    href={`/reset-password?token=${token}`}
                    className="flex h-[52px] w-full items-center justify-center rounded-2xl bg-[#5B3FD6] text-[1rem] font-semibold text-white shadow-[0_14px_28px_-10px_rgba(91,63,214,0.55)] transition hover:bg-[#6B4FE6] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#5B3FD6]/30"
                  >
                    Reset password now
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}