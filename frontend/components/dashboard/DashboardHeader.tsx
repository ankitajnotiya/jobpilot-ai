"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { display } from "@/lib/fonts";
import { useAuth } from "@/contexts/AuthContext";
import { useDashboardStats } from "@/lib/hooks/useDashboardStats";

type Props = {
  onMenu: () => void;
  onAddSearch?: () => void;
};

const AVATAR_GRADIENT = "linear-gradient(135deg,#a5b4fc,#6366f1)";

export default function DashboardHeader({ onMenu, onAddSearch }: Props) {
  const { logout, user } = useAuth();
  const { data: stats } = useDashboardStats();
  const newMatches = stats?.top_matches.length ?? 0;
  const displayName = user?.name || "User";
  const [syncing, setSyncing] = useState(false);
  const [synced, setSynced] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [profileImage, setProfileImage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    // Load profile image from localStorage on mount
    const savedImage = localStorage.getItem('profileImage');
    if (savedImage) {
      setProfileImage(savedImage);
    }
  }, []);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const imageData = reader.result as string;
        setProfileImage(imageData);
        localStorage.setItem('profileImage', imageData);
      };
      reader.readAsDataURL(file);
    }
    // Reset so the same file can be selected again later
    e.target.value = "";
  };

  function handleSync() {
    if (syncing) return;
    setSyncing(true);
    setSynced(false);
    timers.current.push(setTimeout(() => {
      setSyncing(false);
      setSynced(true);
      timers.current.push(setTimeout(() => setSynced(false), 2500));
    }, 1100));
  }

  return (
    <header className="sticky top-0 z-20 border-b border-white/10 bg-[#07090f]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-295 items-center gap-3 px-5 py-4 sm:px-8">
        <button type="button" onClick={onMenu} aria-label="Open menu" aria-haspopup="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-[#0b0f18] text-zinc-200 outline-none transition hover:border-indigo-400/50 focus-visible:ring-4 focus-visible:ring-indigo-400/20 lg:hidden">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h10" /></svg>
        </button>

        <div className="min-w-0 flex-1">
          <h1 className={`${display.className} truncate text-[1.5rem] font-extrabold leading-tight text-white sm:text-[1.7rem]`}>
            Hello, {displayName}
          </h1>
          <p className="truncate text-[0.85rem] text-zinc-400">Today's summary: <span className="font-semibold text-indigo-300">{newMatches} new</span> matching jobs found</p>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          <Link href="/notifications" aria-label="Notifications" title="Notifications" className="relative grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-[#0b0f18] text-zinc-200 outline-none transition hover:border-indigo-400/50 focus-visible:ring-4 focus-visible:ring-indigo-400/20">
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9Z" /><path d="M10 20a2 2 0 0 0 4 0" /></svg>
          </Link>
                    <button type="button" onClick={handleSync} disabled={syncing} aria-live="polite" className="flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-[#0b0f18] px-3 text-[0.82rem] font-semibold text-zinc-200 outline-none transition hover:border-indigo-400/50 hover:bg-white/[0.06] focus-visible:ring-4 focus-visible:ring-indigo-400/20 disabled:cursor-wait sm:px-4 sm:text-[0.88rem]">
            {syncing ? <><span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-indigo-400/25 border-t-indigo-400" />Syncing...</> : synced ? <><svg viewBox="0 0 24 24" className="h-4 w-4 text-emerald-400" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10" /></svg>Synced</> : "Sync now"}
          </button>
          {onAddSearch && (
            <button type="button" onClick={onAddSearch} className="flex h-10 items-center gap-1.5 rounded-xl bg-indigo-500 px-3 text-[0.84rem] font-semibold text-white shadow-[0_12px_24px_-10px_rgba(99,102,241,0.6)] outline-none transition hover:bg-indigo-400 focus-visible:ring-4 focus-visible:ring-indigo-400/30 sm:px-4 sm:text-[0.88rem]">
              <span className="text-[1.05rem] leading-none" aria-hidden="true">+</span><span className="hidden sm:inline">Add search</span><span className="sm:hidden">Add</span>
            </button>
          )}
          <div className="relative">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => setShowProfileMenu(!showProfileMenu)}
              aria-label="Profile menu"
              aria-haspopup="true"
              aria-expanded={showProfileMenu}
              className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl outline-none transition hover:scale-105 focus-visible:ring-4 focus-visible:ring-indigo-400/20"
              style={{ background: profileImage ? 'transparent' : AVATAR_GRADIENT }}
            >
              {profileImage ? (
                <img src={profileImage} alt="Profile" className="h-full w-full object-cover" />
              ) : (
                <svg viewBox="0 0 24 24" className="h-5 w-5 text-indigo-950" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M20 21a8 8 0 1 0-16 0" />
                  <circle cx="12" cy="8" r="4" />
                </svg>
              )}
            </button>

            {/* Edit badge: click karne par image upload hoga */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Change photo"
              className="absolute -bottom-1 -right-1 z-10 grid h-[18px] w-[18px] place-items-center rounded-full text-indigo-950 ring-2 ring-[#07090f] outline-none transition hover:scale-110 focus-visible:ring-indigo-400/40"
              style={{ background: AVATAR_GRADIENT }}
            >
              <svg viewBox="0 0 24 24" className="h-2.5 w-2.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                <path d="m15 5 4 4" />
              </svg>
            </button>

            {showProfileMenu && (
              <div className="absolute right-0 top-full z-50 mt-2 w-56 rounded-2xl border border-white/10 bg-[#0b0f18] p-3 shadow-[0_20px_40px_-15px_rgba(0,0,0,0.5)]">
                <div className="mb-3 border-b border-white/10 pb-3">
                  <p className="font-semibold text-white">{displayName}</p>
                  <p className="text-[0.8rem] text-zinc-400">{user?.email || 'user@example.com'}</p>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[0.88rem] font-medium text-rose-300 transition hover:bg-rose-400/10 focus-visible:ring-2 focus-visible:ring-rose-400/20"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                    <polyline points="16 17 21 12 16 7" />
                    <line x1="21" x2="9" y1="12" y2="12" />
                  </svg>
                  Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      <style>{`
        @keyframes wave { 0%,60%,100% { transform: rotate(0); } 10%,30% { transform: rotate(14deg); } 20%,40% { transform: rotate(-8deg); } 50% { transform: rotate(10deg); } }
        @media (prefers-reduced-motion: reduce) { [class*="animate-[wave"] { animation: none !important; } }
      `}</style>
    </header>
  );
}