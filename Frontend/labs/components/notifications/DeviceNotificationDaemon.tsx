"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  type LocalNotification,
  ensureNotificationServiceWorker,
  fetchDeviceFeed,
  fireOsNotification,
  getDeviceToken,
  openNotificationTarget,
  reconcileNotificationFeed,
  wasAuthFeedPolledRecently,
} from "@/lib/notifications";
import styles from "./NotificationCenter.module.css";

type Props = {
  consoleId: string;
  consoleName: string;
  iconPath?: string;
};

const DAEMON_POLL_MS = 15_000;
const TOAST_TTL_MS = 7_000;
const MAX_TOASTS = 3;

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
 * Mounted in the root layout so a registered device continues receiving cross-console local
 * notifications (from Legend Labs, SPSEMS Console, and future consoles) even when logged out.
 */
export function DeviceNotificationDaemon({ consoleId, consoleName, iconPath = "/icon.svg" }: Props) {
  const router = useRouter();
  const [toasts, setToasts] = useState<LocalNotification[]>([]);
  const timers = useRef<Map<string, number>>(new Map());

  const dismiss = useCallback((id: string) => {
    const t = timers.current.get(id);
    if (t !== undefined) {
      window.clearTimeout(t);
      timers.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback((item: LocalNotification) => {
    setToasts((prev) => {
      const deduped = prev.filter((t) => t.id !== item.id);
      return [item, ...deduped].slice(0, MAX_TOASTS);
    });
    const existing = timers.current.get(item.id);
    if (existing !== undefined) window.clearTimeout(existing);
    const id = window.setTimeout(() => {
      timers.current.delete(item.id);
      setToasts((prev) => prev.filter((t) => t.id !== item.id));
    }, TOAST_TTL_MS);
    timers.current.set(item.id, id);
  }, []);

  const checkSignedOutFeed = useCallback(async () => {
    if (!getDeviceToken()) return;
    // Skip while an authenticated NotificationCenter is actively polling this browser.
    if (wasAuthFeedPolledRecently(14_000)) return;
    const list = await fetchDeviceFeed();
    if (!list) return;
    const { newlyArrived, state } = reconcileNotificationFeed(consoleId, list);
    if (newlyArrived.length === 0) return;

    for (const item of newlyArrived.slice(0, 3)) {
      if (state.prefs.desktopEnabled) {
        fireOsNotification(consoleId, consoleName, item, {
          iconPath,
          onNavigate: (href) => router.push(href),
        });
      }
      if (state.prefs.toastsEnabled) {
        pushToast(item);
      }
    }
  }, [consoleId, consoleName, iconPath, pushToast, router]);

  useEffect(() => {
    void ensureNotificationServiceWorker();
    const kick = window.setTimeout(() => void checkSignedOutFeed(), 1500);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void checkSignedOutFeed();
    }, DAEMON_POLL_MS);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void checkSignedOutFeed();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(kick);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [checkSignedOutFeed]);

  useEffect(() => {
    const map = timers.current;
    return () => {
      for (const id of map.values()) window.clearTimeout(id);
      map.clear();
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div className={styles.toastStack} aria-live="polite" aria-label="Device notifications">
      {toasts.map((toast) => (
        <div key={toast.id} className={styles.toast} role="status">
          <span className={`${styles.dot} ${severityClass(toast.severity)}`} aria-hidden="true" />
          <button
            type="button"
            className={styles.toastAction}
            onClick={() => {
              dismiss(toast.id);
              openNotificationTarget(toast, (href) => router.push(href));
            }}
          >
            <span className={styles.rowTitle}>
              {toast.appName ? `${toast.appName} · ` : ""}
              {toast.title}
            </span>
            {toast.body ? <span className={styles.rowBody}>{toast.body}</span> : null}
          </button>
          <button
            type="button"
            className={styles.toastClose}
            aria-label="Dismiss notification"
            onClick={() => dismiss(toast.id)}
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
