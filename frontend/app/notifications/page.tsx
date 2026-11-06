"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Sidebar from "@/components/dashboard/Sidebar";
import ProtectedRoute from "@/components/ProtectedRoute";
import { body, display } from "@/lib/fonts";

type Notification = {
  id: number;
  title: string;
  message: string;
  read: boolean;
};

type NotificationResponse = {
  notifications: Notification[];
};

type Filter = "all" | "unread";

const READ_NOTIFICATIONS_KEY = "lakshya-read-notifications";

function isNotificationResponse(value: unknown): value is NotificationResponse {
  if (!value || typeof value !== "object" || !("notifications" in value)) return false;
  const notifications = value.notifications;
  return Array.isArray(notifications) && notifications.every((item) =>
    item !== null
    && typeof item === "object"
    && "id" in item && typeof item.id === "number"
    && "title" in item && typeof item.title === "string"
    && "message" in item && typeof item.message === "string"
    && "read" in item && typeof item.read === "boolean"
  );
}

function notificationIcon(title: string) {
  const normalizedTitle = title.toLowerCase();
  if (normalizedTitle.includes("interview")) {
    return {
      label: "Interview",
      tone: "text-emerald-300 bg-emerald-400/10",
      path: "M8 3v3m8-3v3M4 9h16M6 5h12a2 2 0 0 1 2 2v12H4V7a2 2 0 0 1 2-2Z",
    };
  }
  if (normalizedTitle.includes("portal") || normalizedTitle.includes("login")) {
    return {
      label: "Account",
      tone: "text-amber-300 bg-amber-400/10",
      path: "M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z M9 12l2 2 4-4",
    };
  }
  return {
    label: "Job match",
    tone: "text-indigo-300 bg-indigo-400/10",
    path: "M20 7h-9m9 10h-9M4 7h.01M4 17h.01M7 12h.01M20 12h-9",
  };
}

function readStoredIds() {
  try {
    const storedValue: unknown = JSON.parse(localStorage.getItem(READ_NOTIFICATIONS_KEY) ?? "[]");
    return Array.isArray(storedValue) && storedValue.every((id) => typeof id === "number")
      ? new Set(storedValue)
      : new Set<number>();
  } catch (error) {
    console.error("Could not read saved notification state:", error);
    return new Set<number>();
  }
}

export default function NotificationsPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadNotifications() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch("/api/notifications", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`Could not load notifications (${response.status}). Please try again.`);
        }
        if (!(response.headers.get("content-type") ?? "").includes("application/json")) {
          throw new Error("The notifications service returned an unexpected response. Please try again.");
        }

        const payload: unknown = await response.json();
        if (!isNotificationResponse(payload)) {
          throw new Error("The notifications response was invalid. Please try again.");
        }

        const storedIds = readStoredIds();
        setNotifications(payload.notifications.map((notification) => ({
          ...notification,
          read: notification.read || storedIds.has(notification.id),
        })));
      } catch (loadError) {
        if (controller.signal.aborted) return;
        const message = loadError instanceof Error ? loadError.message : "Could not load notifications.";
        setError(message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadNotifications();
    return () => controller.abort();
  }, [retry]);

  const unreadCount = useMemo(
    () => notifications.filter((notification) => !notification.read).length,
    [notifications],
  );
  const visibleNotifications = useMemo(
    () => filter === "unread"
      ? notifications.filter((notification) => !notification.read)
      : notifications,
    [filter, notifications],
  );

  function saveReadIds(readIds: number[]) {
    try {
      localStorage.setItem(READ_NOTIFICATIONS_KEY, JSON.stringify(readIds));
    } catch (saveError) {
      console.error("Could not save notification state:", saveError);
    }
  }

  function markAsRead(id: number) {
    const updated = notifications.map((notification) =>
      notification.id === id ? { ...notification, read: true } : notification
    );
    setNotifications(updated);
    saveReadIds(updated.filter((notification) => notification.read).map((notification) => notification.id));
  }

  function markAllAsRead() {
    const updated = notifications.map((notification) => ({ ...notification, read: true }));
    setNotifications(updated);
    saveReadIds(updated.map((notification) => notification.id));
  }

  return (
    <ProtectedRoute>
      <div className={`${body.className} min-h-screen bg-[#07090f] text-zinc-100 lg:pl-[220px]`}>
        <Sidebar active="Notifications" open={menuOpen} onClose={() => setMenuOpen(false)} />

        <header className="sticky top-0 z-20 border-b border-white/10 bg-[#07090f]/90 backdrop-blur-md">
          <div className="mx-auto flex max-w-295 items-center gap-3 px-5 py-4 sm:px-8">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open menu"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-[#0b0f18] text-zinc-200 outline-none transition hover:border-indigo-400/50 focus-visible:ring-4 focus-visible:ring-indigo-400/20 lg:hidden"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <path d="M4 7h16M4 12h16M4 17h10" />
              </svg>
            </button>
            <div className="min-w-0 flex-1">
              <h1 className={`${display.className} truncate text-[1.5rem] font-extrabold leading-tight text-white sm:text-[1.7rem]`}>
                Notifications
              </h1>
              <p className="truncate text-[0.85rem] text-zinc-400">Updates about your jobs, interviews, and connected portals</p>
            </div>
            <Link
              href="/dashboard"
              className="shrink-0 rounded-xl border border-white/10 bg-[#0b0f18] px-3 py-2 text-sm font-medium text-zinc-300 outline-none transition hover:border-indigo-400/50 hover:text-white focus-visible:ring-4 focus-visible:ring-indigo-400/20 sm:px-4"
            >
              Dashboard
            </Link>
          </div>
        </header>

        <main className="mx-auto max-w-295 px-5 py-7 sm:px-8 sm:py-9">
          <section aria-labelledby="notification-list-heading">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-sm text-zinc-400">
                  {unreadCount === 0 ? "You're all caught up" : `${unreadCount} unread ${unreadCount === 1 ? "update" : "updates"}`}
                </p>
                <h2 id="notification-list-heading" className={`${display.className} mt-1 text-2xl font-bold text-white`}>
                  Your updates
                </h2>
              </div>
              <button
                type="button"
                onClick={markAllAsRead}
                disabled={unreadCount === 0 || loading}
                className="rounded-lg px-2.5 py-2 text-sm font-medium text-indigo-300 outline-none transition hover:bg-white/5 hover:text-white focus-visible:ring-2 focus-visible:ring-indigo-400/50 disabled:cursor-not-allowed disabled:text-zinc-600"
              >
                Mark all as read
              </button>
            </div>

            <div className="mb-4 flex gap-2" role="group" aria-label="Filter notifications">
              {([
                { value: "all", label: "All", count: notifications.length },
                { value: "unread", label: "Unread", count: unreadCount },
              ] as const).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setFilter(option.value)}
                  aria-pressed={filter === option.value}
                  className={`rounded-full border px-3.5 py-1.5 text-sm font-medium outline-none transition focus-visible:ring-2 focus-visible:ring-indigo-400/50 ${
                    filter === option.value
                      ? "border-indigo-400/30 bg-indigo-400/10 text-indigo-200"
                      : "border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white"
                  }`}
                >
                  {option.label}<span className="ml-2 text-xs opacity-70">{option.count}</span>
                </button>
              ))}
            </div>

            <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0b0f18]">
              {loading ? (
                <div className="divide-y divide-white/[0.07]" aria-label="Loading notifications">
                  {[0, 1, 2].map((item) => (
                    <div key={item} className="flex animate-pulse gap-4 p-5">
                      <div className="h-11 w-11 shrink-0 rounded-xl bg-white/[0.07]" />
                      <div className="flex-1 space-y-3 py-1">
                        <div className="h-3 w-1/3 rounded bg-white/[0.07]" />
                        <div className="h-3 w-4/5 rounded bg-white/[0.05]" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : error ? (
                <div className="p-8 text-center" role="alert">
                  <p className="font-medium text-white">Notifications couldn&apos;t load</p>
                  <p className="mt-2 text-sm text-zinc-400">{error}</p>
                  <button
                    type="button"
                    onClick={() => setRetry((value) => value + 1)}
                    className="mt-5 rounded-xl bg-indigo-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-400/30"
                  >
                    Try again
                  </button>
                </div>
              ) : visibleNotifications.length === 0 ? (
                <div className="p-10 text-center">
                  <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white/[0.05] text-zinc-400">
                    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
                      <path d="M10 21h4" />
                    </svg>
                  </div>
                  <h3 className="mt-4 font-semibold text-white">
                    {filter === "unread" ? "No unread notifications" : "No notifications yet"}
                  </h3>
                  <p className="mt-1 text-sm text-zinc-400">
                    {filter === "unread" ? "You’re all caught up." : "New job and application updates will show up here."}
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-white/[0.07]">
                  {visibleNotifications.map((notification) => {
                    const icon = notificationIcon(notification.title);
                    return (
                      <li key={notification.id}>
                        <button
                          type="button"
                          onClick={() => markAsRead(notification.id)}
                          aria-label={`${notification.read ? "Read" : "Mark as read"}: ${notification.title}`}
                          className="flex w-full items-start gap-4 p-5 text-left outline-none transition hover:bg-white/[0.025] focus-visible:bg-white/[0.04] sm:p-6"
                        >
                          <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${icon.tone}`} aria-label={icon.label}>
                            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d={icon.path} />
                            </svg>
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className={`font-semibold ${notification.read ? "text-zinc-300" : "text-white"}`}>{notification.title}</span>
                              {!notification.read && <span className="h-2 w-2 rounded-full bg-indigo-400" aria-label="Unread" />}
                            </span>
                            <span className="mt-1 block text-sm leading-relaxed text-zinc-400">{notification.message}</span>
                          </span>
                          {!notification.read && (
                            <span className="hidden shrink-0 rounded-lg border border-white/10 px-2.5 py-1 text-xs font-medium text-zinc-400 sm:inline">
                              Mark read
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
        </main>
      </div>
    </ProtectedRoute>
  );
}
