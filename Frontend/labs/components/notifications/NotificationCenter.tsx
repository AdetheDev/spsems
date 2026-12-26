"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { api } from "@/lib/api/client";
import {
  type BrowserNotificationPermission,
  type LocalNotification,
  type StoredNotificationState,
  fireOsNotification,
  formatRelativeTime,
  getBrowserPermission,
  markAllNotificationsRead,
  markNotificationRead,
  readNotificationState,
  reconcileNotificationFeed,
  requestBrowserPermission,
  sendTestLocalNotification,
  subscribeLocalToasts,
  subscribeNotificationState,
  updateNotificationPrefs,
} from "@/lib/notifications";
import styles from "./NotificationCenter.module.css";

type Props = {
  /** Stable identifier per console, e.g. "spsems-console", "legend-labs", or any future console ID. */
  consoleId: string;
  /** Human-readable name displayed in desktop notifications and settings. */
  consoleName: string;
  /** Icon URL shown on native OS notifications (defaults to "/icon.svg"). */
  iconPath?: string;
};

const POLL_MS = 30_000;
const TOAST_TTL_MS = 6_000;
const MAX_TOASTS = 3;
const PERM_EVENT = "console:notifications:permission";

function BellIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

function useStoredNotificationState(consoleId: string): StoredNotificationState {
  const subscribe = useCallback(
    (onStoreChange: () => void) => subscribeNotificationState(consoleId, onStoreChange),
    [consoleId],
  );
  const getSnapshot = useCallback(() => {
    if (typeof window === "undefined") return "";
    return window.localStorage.getItem(`${consoleId}:notifications:v1`) ?? "";
  }, [consoleId]);
  const raw = useSyncExternalStore(subscribe, getSnapshot, () => "");
  return useMemo(() => {
    void raw;
    return readNotificationState(consoleId);
  }, [consoleId, raw]);
}

function useBrowserPermission(): [BrowserNotificationPermission, () => Promise<BrowserNotificationPermission>] {
  const subscribe = useCallback((onStoreChange: () => void) => {
    if (typeof window === "undefined") return () => {};
    window.addEventListener(PERM_EVENT, onStoreChange);
    window.addEventListener("focus", onStoreChange);
    return () => {
      window.removeEventListener(PERM_EVENT, onStoreChange);
      window.removeEventListener("focus", onStoreChange);
    };
  }, []);

  const perm = useSyncExternalStore(
    subscribe,
    () => getBrowserPermission(),
    (): BrowserNotificationPermission => "default",
  );

  const request = useCallback(async () => {
    const next = await requestBrowserPermission();
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(PERM_EVENT));
    }
    return next;
  }, []);

  return [perm, request];
}

function severityClass(severity: LocalNotification["severity"]): string {
  switch (severity) {
    case "error":
      return styles.sev_error;
    case "warning":
      return styles.sev_warning;
    case "success":
      return styles.sev_success;
    default:
      return styles.sev_info;
  }
}

/**
 * Drop-in local notification bell, liquid-glass inbox popover, OS notification dispatcher,
 * and in-app toast stack. Mount once inside any console's shell topbar.
 */
export function NotificationCenter({ consoleId, consoleName, iconPath = "/icon.svg" }: Props) {
  const router = useRouter();
  const stored = useStoredNotificationState(consoleId);
  const [permission, requestPermission] = useBrowserPermission();

  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [items, setItems] = useState<LocalNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [toasts, setToasts] = useState<LocalNotification[]>([]);
  const toastTimers = useRef<Map<string, number>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimers.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      toastTimers.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (item: LocalNotification) => {
      setToasts((prev) => {
        const deduped = prev.filter((t) => t.id !== item.id);
        return [item, ...deduped].slice(0, MAX_TOASTS);
      });
      const existing = toastTimers.current.get(item.id);
      if (existing !== undefined) window.clearTimeout(existing);
      const id = window.setTimeout(() => {
        toastTimers.current.delete(item.id);
        setToasts((prev) => prev.filter((t) => t.id !== item.id));
      }, TOAST_TTL_MS);
      toastTimers.current.set(item.id, id);
    },
    [],
  );

  const navigate = useCallback(
    (href: string) => {
      if (href.startsWith("/")) {
        router.push(href);
      }
    },
    [router],
  );

  const poll = useCallback(async () => {
    try {
      const res = await api<{ notifications: LocalNotification[] }>("/notifications");
      const list = Array.isArray(res?.notifications) ? res.notifications : [];
      setItems(list);
      const { newlyArrived, state } = reconcileNotificationFeed(consoleId, list);
      if (newlyArrived.length > 0) {
        const latest = newlyArrived.slice(0, 3);
        for (const item of latest) {
          if (state.prefs.desktopEnabled) {
            fireOsNotification(consoleId, consoleName, item, { iconPath, onNavigate: navigate });
          }
          if (state.prefs.toastsEnabled) {
            pushToast(item);
          }
        }
      }
    } catch {
      // Fail quietly when offline or between auth transitions.
    } finally {
      setLoading(false);
    }
  }, [consoleId, consoleName, iconPath, navigate, pushToast]);

  // Initial fetch, gentle 30s polling while visible, and instant refresh on tab focus.
  useEffect(() => {
    let active = true;
    const run = () => {
      if (active) void poll();
    };
    run();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") run();
    }, POLL_MS);
    const onVisibility = () => {
      if (document.visibilityState === "visible") run();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [poll]);

  // Listen for test or manual local toasts dispatched from Settings/Account or other components.
  useEffect(() => {
    return subscribeLocalToasts(consoleId, (item) => {
      pushToast(item);
    });
  }, [consoleId, pushToast]);

  // Clean up toast timers on unmount.
  useEffect(() => {
    const timers = toastTimers.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
      timers.clear();
    };
  }, []);

  // Close popover on Escape.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const readSet = useMemo(() => new Set(stored.readIds), [stored.readIds]);
  const unreadCount = useMemo(
    () => items.reduce((acc, item) => (readSet.has(item.id) ? acc : acc + 1), 0),
    [items, readSet],
  );
  const visibleItems = useMemo(
    () => (filter === "unread" ? items.filter((item) => !readSet.has(item.id)) : items),
    [filter, items, readSet],
  );

  async function enableDesktop() {
    const result = await requestPermission();
    if (result === "granted") {
      updateNotificationPrefs(consoleId, { desktopEnabled: true });
      sendTestLocalNotification(consoleId, consoleName, { iconPath, onNavigate: navigate });
    }
  }

  function handleItemClick(item: LocalNotification) {
    markNotificationRead(consoleId, item.id);
    setOpen(false);
    navigate(item.href);
  }

  return (
    <>
      <div className={styles.wrap}>
        <button
          type="button"
          className={`${styles.bellBtn} ${open ? styles.bellBtnOpen : ""}`}
          aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
          aria-expanded={open}
          aria-haspopup="dialog"
          title="Notifications"
          onClick={() => {
            const next = !open;
            setOpen(next);
            if (next) {
              setLoading(true);
              void poll();
            }
          }}
        >
          <BellIcon />
          {unreadCount > 0 ? (
            <span className={styles.bellBadge} aria-hidden="true">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          ) : null}
        </button>
      </div>

      {open ? (
        <>
          <div className={styles.backdrop} onClick={() => setOpen(false)} aria-hidden="true" />
          <section className={styles.popover} role="dialog" aria-label={`${consoleName} notifications`}>
            <div className={styles.popHead}>
              <div className={styles.popTitleWrap}>
                <h2 className={styles.popTitle}>Notifications</h2>
                {unreadCount > 0 ? <span className={styles.popUnreadPill}>{unreadCount} new</span> : null}
              </div>
              <div className={styles.popHeadActions}>
                <button
                  type="button"
                  className={styles.ghostBtn}
                  disabled={unreadCount === 0}
                  onClick={() => markAllNotificationsRead(consoleId, items.map((i) => i.id))}
                >
                  Mark all read
                </button>
                <button
                  type="button"
                  className={styles.ghostBtn}
                  aria-label="Close notifications"
                  onClick={() => setOpen(false)}
                >
                  ✕
                </button>
              </div>
            </div>

            <div className={styles.permBar}>
              <div className={styles.permText}>
                <span className={styles.permTitle}>Local desktop alerts</span>
                <span className={styles.permHint}>
                  {permission === "unsupported"
                    ? "In-app banners only in this browser"
                    : permission === "denied"
                      ? "Blocked in browser site settings"
                      : permission === "granted"
                        ? stored.prefs.desktopEnabled
                          ? "Active on this device"
                          : "Paused on this device"
                        : "Get OS popups when new activity arrives"}
                </span>
              </div>
              <div className={styles.permActions}>
                {permission === "default" ? (
                  <button type="button" className={styles.primaryMiniBtn} onClick={() => void enableDesktop()}>
                    Enable
                  </button>
                ) : permission === "granted" ? (
                  <>
                    <button
                      type="button"
                      className={styles.ghostBtn}
                      onClick={() =>
                        updateNotificationPrefs(consoleId, { desktopEnabled: !stored.prefs.desktopEnabled })
                      }
                    >
                      {stored.prefs.desktopEnabled ? "Mute" : "Resume"}
                    </button>
                    <button
                      type="button"
                      className={styles.ghostBtn}
                      onClick={() => sendTestLocalNotification(consoleId, consoleName, { iconPath, onNavigate: navigate })}
                    >
                      Test
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className={styles.ghostBtn}
                    onClick={() => sendTestLocalNotification(consoleId, consoleName, { iconPath, onNavigate: navigate })}
                  >
                    Test banner
                  </button>
                )}
              </div>
            </div>

            <div className={styles.tabs} role="tablist" aria-label="Filter notifications">
              <button
                type="button"
                role="tab"
                aria-selected={filter === "all"}
                className={filter === "all" ? styles.tabBtnActive : styles.tabBtn}
                onClick={() => setFilter("all")}
              >
                All ({items.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filter === "unread"}
                className={filter === "unread" ? styles.tabBtnActive : styles.tabBtn}
                onClick={() => setFilter("unread")}
              >
                Unread ({unreadCount})
              </button>
            </div>

            <div className={styles.list}>
              {visibleItems.length === 0 ? (
                <div className={styles.empty}>
                  <p className={styles.emptyTitle}>
                    {loading ? "Checking for updates…" : filter === "unread" ? "All caught up" : "No notifications yet"}
                  </p>
                  <p className={styles.emptyHint}>
                    {filter === "unread"
                      ? "Every alert and activity item in this console has been read."
                      : `New tasks, alerts, and operational events in ${consoleName} will appear here automatically.`}
                  </p>
                </div>
              ) : (
                visibleItems.map((item) => {
                  const unread = !readSet.has(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`${styles.row} ${unread ? styles.rowUnread : ""}`}
                      onClick={() => handleItemClick(item)}
                    >
                      <span className={`${styles.dot} ${severityClass(item.severity)}`} aria-hidden="true" />
                      <span className={styles.rowMain}>
                        <span className={styles.rowTitle}>{item.title}</span>
                        {item.body ? <span className={styles.rowBody}>{item.body}</span> : null}
                      </span>
                      <span className={styles.rowTime}>{formatRelativeTime(item.at)}</span>
                    </button>
                  );
                })
              )}
            </div>
          </section>
        </>
      ) : null}

      {toasts.length > 0 ? (
        <div className={styles.toastStack} aria-live="polite" aria-label="Recent notifications">
          {toasts.map((toast) => (
            <div key={toast.id} className={styles.toast} role="status">
              <span className={`${styles.dot} ${severityClass(toast.severity)}`} aria-hidden="true" />
              <button
                type="button"
                className={styles.toastAction}
                onClick={() => {
                  markNotificationRead(consoleId, toast.id);
                  dismissToast(toast.id);
                  navigate(toast.href);
                }}
              >
                <span className={styles.rowTitle}>{toast.title}</span>
                {toast.body ? <span className={styles.rowBody}>{toast.body}</span> : null}
              </button>
              <button
                type="button"
                className={styles.toastClose}
                aria-label="Dismiss notification"
                onClick={() => dismissToast(toast.id)}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}

/**
 * Reusable Settings / Account preferences card for controlling local notifications on this device.
 */
export function NotificationPreferencesCard({ consoleId, consoleName, iconPath = "/icon.svg" }: Props) {
  const router = useRouter();
  const stored = useStoredNotificationState(consoleId);
  const [permission, requestPermission] = useBrowserPermission();
  const [feedback, setFeedback] = useState<string | null>(null);

  async function toggleDesktop() {
    setFeedback(null);
    if (permission === "unsupported") {
      setFeedback("This browser does not support OS desktop notifications.");
      return;
    }
    if (permission === "denied") {
      setFeedback("Notifications are blocked in your browser site settings for this domain.");
      return;
    }
    if (permission === "default") {
      const next = await requestPermission();
      if (next === "granted") {
        updateNotificationPrefs(consoleId, { desktopEnabled: true });
        setFeedback("Desktop notifications enabled on this device.");
      } else {
        setFeedback("Browser permission was not granted.");
      }
      return;
    }
    const nextEnabled = !stored.prefs.desktopEnabled;
    updateNotificationPrefs(consoleId, { desktopEnabled: nextEnabled });
    setFeedback(nextEnabled ? "Desktop notifications resumed." : "Desktop notifications paused on this device.");
  }

  function handleTest() {
    const res = sendTestLocalNotification(consoleId, consoleName, {
      iconPath,
      onNavigate: (href) => {
        if (href.startsWith("/")) router.push(href);
      },
    });
    setFeedback(
      res.osSent
        ? "Sent both a native OS notification and an in-app banner."
        : "Sent an in-app banner (enable desktop notifications above for OS popups).",
    );
  }

  const desktopActive = permission === "granted" && stored.prefs.desktopEnabled;

  return (
    <section className={styles.prefCard} aria-labelledby={`${consoleId}-notif-prefs`}>
      <div className={styles.prefHead}>
        <div>
          <h2 id={`${consoleId}-notif-prefs`} className={styles.prefTitle}>
            Local notifications
          </h2>
          <p className={styles.prefSub}>
            Saved on this device for {consoleName}. Syncs read state across open tabs automatically.
          </p>
        </div>
      </div>

      <div className={styles.prefRows}>
        <div className={styles.prefRow}>
          <div className={styles.prefRowText}>
            <span className={styles.prefRowLabel}>Desktop &amp; OS alerts</span>
            <span className={styles.prefRowHint}>
              {permission === "denied"
                ? "Blocked in browser settings — allow notifications for this site to turn on."
                : permission === "unsupported"
                  ? "Not supported by this browser."
                  : "Show system notifications when new tasks, alerts, or requests arrive."}
            </span>
          </div>
          <button
            type="button"
            className={desktopActive ? styles.toggleBtnOn : styles.toggleBtn}
            onClick={() => void toggleDesktop()}
          >
            {permission === "default" ? "Allow" : desktopActive ? "On" : "Off"}
          </button>
        </div>

        <div className={styles.prefRow}>
          <div className={styles.prefRowText}>
            <span className={styles.prefRowLabel}>In-app banners</span>
            <span className={styles.prefRowHint}>
              Show frosted toast banners while you are actively working inside {consoleName}.
            </span>
          </div>
          <button
            type="button"
            className={stored.prefs.toastsEnabled ? styles.toggleBtnOn : styles.toggleBtn}
            onClick={() => {
              const next = !stored.prefs.toastsEnabled;
              updateNotificationPrefs(consoleId, { toastsEnabled: next });
              setFeedback(next ? "In-app banners enabled." : "In-app banners muted.");
            }}
          >
            {stored.prefs.toastsEnabled ? "On" : "Off"}
          </button>
        </div>
      </div>

      <div className={styles.prefFoot}>
        <button type="button" className={styles.ghostBtn} onClick={handleTest}>
          Send test notification
        </button>
        {feedback ? (
          <span className={styles.prefStatus} role="status">
            {feedback}
          </span>
        ) : null}
      </div>
    </section>
  );
}
