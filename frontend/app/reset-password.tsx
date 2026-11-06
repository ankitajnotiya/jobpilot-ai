"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import { useSearchParams } from "next/navigation";

const display = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});
const body = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const LockIcon = () => (
  <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="4" y="10" width="16" height="10" rx="3" />
    <path d="M8 10V7a4 4 0 0 1 8 0v3" />
  </svg>
);

const LogoMark = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3" />
  </svg>
);

export default function ResetPasswordPage() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (!token) {
      setError("Invalid or missing reset token");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters long");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('http://localhost:8000/api/reset-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          token: token,
          password: password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to reset password');
      }

      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset password. Please try again.');
    } finally {
      setLoading(false);
    }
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
            Set your new password
          </h2>
          <p className="mt-4 max-w-[400px] text-[1.02rem] leading-relaxed text-[#CFC6F2]">
            Choose a strong password to secure your account. Make it unique and hard to guess.
          </p>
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
            {done ? (
              <div role="status" aria-live="polite" className="py-10">
                <span className="pop-in grid h-16 w-16 place-items-center rounded-2xl bg-[#D9F7E8] text-[#0B7A52]">
                  <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m5 12 5 5 9-10" />
                  </svg>
                </span>
                <h1 className={`${display.className} mt-6 text-[2.3rem] font-extrabold leading-[1.05] tracking-[-0.035em] text-[#1C1237]`}>
                  Password updated!
                </h1>
                <p className="mt-2.5 text-[0.98rem] leading-relaxed text-[#6B6286]">
                  Your password has been reset successfully. You can now login with your new password.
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
                <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[#EDE7FF] text-[#5B3FD6]">
                  <LockIcon />
                </span>

                <h1 className={`${display.className} mt-6 text-[2.3rem] font-extrabold leading-[1.05] tracking-[-0.035em] text-[#1C1237]`}>
                  Reset password
                </h1>
                <p className="mt-2.5 text-[0.98rem] leading-relaxed text-[#6B6286]">
                  Enter your new password below.
                </p>

                <form onSubmit={handleSubmit} className="mt-8 space-y-4" noValidate>
                  <div>
                    <label htmlFor="password" className="mb-1.5 block text-[0.85rem] font-semibold text-[#1C1237]">
                      New password
                    </label>
                    <div className={inputWrap}>
                      <LockIcon />
                      <input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="Enter new password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className={inputBase}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="rounded-md px-1 text-[0.8rem] font-semibold text-[#5B3FD6] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[#5B3FD6]/40"
                      >
                        {showPassword ? "Hide" : "Show"}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="confirmPassword" className="mb-1.5 block text-[0.85rem] font-semibold text-[#1C1237]">
                      Confirm password
                    </label>
                    <div className={inputWrap}>
                      <LockIcon />
                      <input
                        id="confirmPassword"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="Confirm new password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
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
                        Resetting...
                      </>
                    ) : (
                      "Reset password"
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
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
