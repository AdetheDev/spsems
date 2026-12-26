"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { api } from "@/lib/api/client";
import {
  type BrowserNotificationPermission,
  type LocalNotification,
  type NotificationSeverity,
  type StoredNotificationState,
  ensureDeviceRegistered,
  ensureNotificationServiceWorker,
  fireOsNotification,
  formatRelativeTime,
  getBrowserPermission,
  getDeviceToken,
  markAllNotificationsRead,
  markAuthFeedPolled,
  markNotificationRead,
  openNotificationTarget,
  readNotificationState,
  reconcileNotificationFeed,
  requestBrowserPermission,
  sendTestLocalNotification,
  subscribeDeviceToken,
  subscribeLocalToasts,
  subscribeNotificationState,
  unlinkThisDevice,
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

type SendCapabilities = {
  enabled: boolean;
  canEveryone: boolean;
  canMyTeam: boolean;
  myTeamCount?: number;
  recipients: { id: string; name: string; label: string }[];
  teams: { id: string; name: string; memberIds: string[] }[];
};

type Audience = "everyone" | "my_team" | "team" | "members";

const POLL_MS = 12_000;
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
 * Drop-in local notification bell, liquid-glass inbox popover, OS/mobile notification dispatcher,
 * Owner/Team-Lead broadcast modal, and in-app toast stack. Mount once inside any console's topbar.
 */
export function NotificationCenter({ consoleId, consoleName, iconPath = "/icon.svg" }: Props) {
  const router = useRouter();
  const stored = useStoredNotificationState(consoleId);
  const [permission, requestPermission] = useBrowserPermission();

  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [items, setItems] = useState<LocalNotification[]>([]);
  const [canSend, setCanSend] = useState<SendCapabilities | null>(null);
  const [loading, setLoading] = useState(false);
  const [toasts, setToasts] = useState<LocalNotification[]>([]);
  const toastTimers = useRef<Map<string, number>>(new Map());

  // Broadcast / targeted notification composer (Owner & Team Lead)
  const [sendOpen, setSendOpen] = useState(false);
  const [audience, setAudience] = useState<Audience>("everyone");
  const [selectedTeamId, setSelectedTeamId] = useState("");
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [sendSeverity, setSendSeverity] = useState<NotificationSeverity>("info");
  const [sendTitle, setSendTitle] = useState("");
  const [sendBody, setSendBody] = useState("");
  const [sendBusy, setSendBusy] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimers.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      toastTimers.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((item: LocalNotification) => {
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
  }, []);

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
      const res = await api<{ notifications: LocalNotification[]; canSend?: SendCapabilities }>("/notifications");
      markAuthFeedPolled();
      const list = Array.isArray(res?.notifications) ? res.notifications : [];
      setItems(list);
      if (res?.canSend) setCanSend(res.canSend);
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

  // Initial fetch, device token registration (persists across sign-out), SW registration, gentle polling, and focus refresh.
  useEffect(() => {
    void ensureNotificationServiceWorker();
    void ensureDeviceRegistered(consoleName);
    let active = true;
    const run = () => {
      if (active) void poll();
    };
    const kick = window.setTimeout(run, 0);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") run();
    }, POLL_MS);
    const onVisibility = () => {
      if (document.visibilityState === "visible") run();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      window.clearTimeout(kick);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [consoleName, poll]);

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

  // Close popover or composer on Escape.
  useEffect(() => {
    if (!open && !sendOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setSendOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, sendOpen]);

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
    openNotificationTarget(item, navigate);
  }

  function openSendModal() {
    if (!canSend?.enabled) return;
    setOpen(false);
    setAudience(canSend.canEveryone ? "everyone" : canSend.canMyTeam ? "my_team" : "members");
    setSelectedTeamId(canSend.teams[0]?.id ?? "");
    setSelectedMembers([]);
    setSendSeverity("info");
    setSendTitle("");
    setSendBody("");
    setSendError(null);
    setSendOpen(true);
  }

  function toggleRecipient(id: string) {
    setSelectedMembers((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function submitBroadcast(e: FormEvent) {
    e.preventDefault();
    if (!sendTitle.trim() || !sendBody.trim()) {
      setSendError("Enter both a title and a message.");
      return;
    }
    if (audience === "members" && selectedMembers.length === 0) {
      setSendError("Select at least one team member.");
      return;
    }
    setSendBusy(true);
    setSendError(null);
    try {
      const res = await api<{ recipientCount: number; audienceLabel: string }>("/notifications/send", {
        body: {
          audience,
          title: sendTitle.trim(),
          body: sendBody.trim(),
          severity: sendSeverity,
          teamId: audience === "team" ? selectedTeamId : null,
          recipientIds: audience === "members" ? selectedMembers : [],
        },
      });
      setSendOpen(false);
      pushToast({
        id: `sent:${Date.now()}`,
        kind: "system",
        severity: "success",
        title: `Notification sent to ${res.audienceLabel}`,
        body: `Delivered to ${res.recipientCount} onboarded member${res.recipientCount === 1 ? "" : "s"}.`,
        href: "/overview",
        at: new Date().toISOString(),
      });
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "Couldn't send notification.");
    } finally {
      setSendBusy(false);
    }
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
                {canSend?.enabled ? (
                  <button type="button" className={styles.primaryMiniBtn} onClick={openSendModal}>
                    + Send
                  </button>
                ) : null}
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
                <span className={styles.permTitle}>Phone &amp; desktop alerts</span>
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
                      : `New tasks, messages, alerts, and announcements in ${consoleName} will appear here automatically.`}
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
                        <span className={styles.rowTitle}>
                          {item.appName && item.appName !== consoleName ? `${item.appName} · ` : ""}
                          {item.title}
                        </span>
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

      {sendOpen && canSend?.enabled ? (
        <div
          className={styles.sendBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label="Send notification"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSendOpen(false);
          }}
        >
          <form className={styles.sendModal} onSubmit={submitBroadcast}>
            <div className={styles.sendHead}>
              <h3>Send notification</h3>
              <button type="button" className={styles.ghostBtn} onClick={() => setSendOpen(false)} aria-label="Close">
                ✕
              </button>
            </div>
            <div className={styles.sendBody}>
              <label className={styles.sendField}>
                <span>Audience</span>
                <select value={audience} onChange={(e) => setAudience(e.target.value as Audience)}>
                  {canSend.canEveryone ? <option value="everyone">Everyone onboarded on the system</option> : null}
                  {canSend.canMyTeam ? (
                    <option value="my_team">My team members ({canSend.myTeamCount ?? 0})</option>
                  ) : null}
                  {canSend.teams.length > 0 ? <option value="team">Specific project team</option> : null}
                  <option value="members">Specific team members</option>
                </select>
              </label>

              {audience === "team" && canSend.teams.length > 0 ? (
                <label className={styles.sendField}>
                  <span>Choose team</span>
                  <select value={selectedTeamId} onChange={(e) => setSelectedTeamId(e.target.value)}>
                    {canSend.teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.memberIds.length})
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              {audience === "members" ? (
                <div className={styles.sendField}>
                  <span>Choose recipients</span>
                  <div className={styles.recipientChips}>
                    {canSend.recipients.map((r) => {
                      const active = selectedMembers.includes(r.id);
                      return (
                        <button
                          key={r.id}
                          type="button"
                          aria-pressed={active}
                          className={active ? styles.recipChipOn : styles.recipChip}
                          onClick={() => toggleRecipient(r.id)}
                        >
                          {active ? "✓ " : ""}
                          {r.name} · {r.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <label className={styles.sendField}>
                <span>Priority</span>
                <select value={sendSeverity} onChange={(e) => setSendSeverity(e.target.value as NotificationSeverity)}>
                  <option value="info">Announcement (Info)</option>
                  <option value="success">Update (Success)</option>
                  <option value="warning">Important (Warning)</option>
                  <option value="error">Urgent alert</option>
                </select>
              </label>

              <label className={styles.sendField}>
                <span>Title</span>
                <input
                  type="text"
                  required
                  maxLength={160}
                  placeholder="e.g. Deploy freeze at 6 PM or Sprint check-in"
                  value={sendTitle}
                  onChange={(e) => setSendTitle(e.target.value)}
                  autoFocus
                />
              </label>

              <label className={styles.sendField}>
                <span>Message</span>
                <textarea
                  required
                  maxLength={1000}
                  placeholder="Write the message that will appear on their phone and desktop…"
                  value={sendBody}
                  onChange={(e) => setSendBody(e.target.value)}
                />
              </label>

              {sendError ? (
                <p className={styles.sendError} role="alert">
                  {sendError}
                </p>
              ) : null}
            </div>
            <div className={styles.sendFoot}>
              <button type="button" className={styles.ghostBtn} onClick={() => setSendOpen(false)}>
                Cancel
              </button>
              <button type="submit" className={styles.primaryMiniBtn} disabled={sendBusy}>
                {sendBusy ? "Sending…" : "Send notification"}
              </button>
            </div>
          </form>
        </div>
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
                  openNotificationTarget(toast, navigate);
                }}
              >
                <span className={styles.rowTitle}>
                  {toast.appName && toast.appName !== consoleName ? `${toast.appName} · ` : ""}
                  {toast.title}
                </span>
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
  const deviceRegistered = useSyncExternalStore(
    subscribeDeviceToken,
    () => Boolean(getDeviceToken()),
    () => false,
  );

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
        setFeedback("Phone & desktop notifications enabled on this device.");
      } else {
        setFeedback("Browser permission was not granted.");
      }
      return;
    }
    const nextEnabled = !stored.prefs.desktopEnabled;
    updateNotificationPrefs(consoleId, { desktopEnabled: nextEnabled });
    setFeedback(nextEnabled ? "Phone & desktop notifications resumed." : "Phone & desktop notifications paused on this device.");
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
        ? "Sent both a native phone/desktop notification and an in-app banner."
        : "Sent an in-app banner (enable alerts above for native OS popups).",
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
            <span className={styles.prefRowLabel}>Phone &amp; desktop OS alerts</span>
            <span className={styles.prefRowHint}>
              {permission === "denied"
                ? "Blocked in browser settings — allow notifications for this site to turn on."
                : permission === "unsupported"
                  ? "Not supported by this browser."
                  : "Show system notifications when new tasks, messages, support updates, or announcements arrive."}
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

        <div className={styles.prefRow}>
          <div className={styles.prefRowText}>
            <span className={styles.prefRowLabel}>Signed-out &amp; cross-console alerts</span>
            <span className={styles.prefRowHint}>
              {deviceRegistered
                ? "Registered on this device — receives Legend Labs & SPSEMS Console notifications even after sign-out."
                : "Not linked on this device — link to keep receiving alerts when signed out."}
            </span>
          </div>
          <button
            type="button"
            className={deviceRegistered ? styles.toggleBtnOn : styles.toggleBtn}
            onClick={async () => {
              if (deviceRegistered) {
                await unlinkThisDevice();
                setFeedback("Unlinked this device from signed-out notifications.");
              } else {
                const tok = await ensureDeviceRegistered(consoleName);
                setFeedback(
                  tok
                    ? "Registered this device for signed-out & cross-console notifications."
                    : "Couldn't register this device. Try again.",
                );
              }
            }}
          >
            {deviceRegistered ? "Linked" : "Link device"}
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
