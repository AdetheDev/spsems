/**
 * Reusable local-notification engine for Legend Labs, SPSEMS Console, and all future consoles.
 *
 * Every console passes its own `consoleId` (e.g. "spsems-console", "legend-labs", "my-console")
 * so read state, seen-ID deduplication, and device notification preferences stay cleanly isolated
 * per console while syncing live across open tabs of the same console.
 */

export type NotificationSeverity = "info" | "success" | "warning" | "error";
export type NotificationKind = "alert" | "deploy" | "support" | "task" | "access" | "message" | "system";

export type LocalNotification = {
  id: string;
  kind: NotificationKind;
  severity: NotificationSeverity;
  title: string;
  body: string;
  href: string;
  at: string;
};

export type NotificationPrefs = {
  desktopEnabled: boolean;
  toastsEnabled: boolean;
};

export type StoredNotificationState = {
  initialized: boolean;
  seenIds: string[];
  readIds: string[];
  prefs: NotificationPrefs;
};

export type BrowserNotificationPermission = "granted" | "denied" | "default" | "unsupported";

const MAX_STORED_IDS = 120;

const DEFAULT_PREFS: NotificationPrefs = {
  desktopEnabled: true,
  toastsEnabled: true,
};

const EMPTY_STATE: StoredNotificationState = {
  initialized: false,
  seenIds: [],
  readIds: [],
  prefs: DEFAULT_PREFS,
};

function storageKey(consoleId: string): string {
  return `${consoleId}:notifications:v1`;
}

function changeEventName(consoleId: string): string {
  return `${consoleId}:notifications:change`;
}

function toastEventName(consoleId: string): string {
  return `${consoleId}:notifications:toast`;
}

export function getBrowserPermission(): BrowserNotificationPermission {
  if (typeof window === "undefined" || typeof window.Notification === "undefined") {
    return "unsupported";
  }
  return window.Notification.permission;
}

export async function requestBrowserPermission(): Promise<BrowserNotificationPermission> {
  if (typeof window === "undefined" || typeof window.Notification === "undefined") {
    return "unsupported";
  }
  try {
    return await window.Notification.requestPermission();
  } catch {
    return window.Notification.permission;
  }
}

export function readNotificationState(consoleId: string): StoredNotificationState {
  if (typeof window === "undefined") return EMPTY_STATE;
  try {
    const raw = window.localStorage.getItem(storageKey(consoleId));
    if (!raw) return EMPTY_STATE;
    const parsed = JSON.parse(raw) as Partial<StoredNotificationState>;
    return {
      initialized: Boolean(parsed.initialized),
      seenIds: Array.isArray(parsed.seenIds) ? parsed.seenIds.filter((x): x is string => typeof x === "string") : [],
      readIds: Array.isArray(parsed.readIds) ? parsed.readIds.filter((x): x is string => typeof x === "string") : [],
      prefs: {
        desktopEnabled: parsed.prefs?.desktopEnabled ?? DEFAULT_PREFS.desktopEnabled,
        toastsEnabled: parsed.prefs?.toastsEnabled ?? DEFAULT_PREFS.toastsEnabled,
      },
    };
  } catch {
    return EMPTY_STATE;
  }
}

function writeNotificationState(consoleId: string, state: StoredNotificationState): StoredNotificationState {
  const trimmed: StoredNotificationState = {
    initialized: state.initialized,
    seenIds: state.seenIds.slice(-MAX_STORED_IDS),
    readIds: state.readIds.slice(-MAX_STORED_IDS),
    prefs: state.prefs,
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(storageKey(consoleId), JSON.stringify(trimmed));
      window.dispatchEvent(new CustomEvent(changeEventName(consoleId)));
    } catch {
      // Ignore private-mode storage quota errors.
    }
  }
  return trimmed;
}

export function updateNotificationPrefs(
  consoleId: string,
  patch: Partial<NotificationPrefs>,
): StoredNotificationState {
  const current = readNotificationState(consoleId);
  return writeNotificationState(consoleId, {
    ...current,
    prefs: { ...current.prefs, ...patch },
  });
}

export function markNotificationRead(consoleId: string, id: string): StoredNotificationState {
  const current = readNotificationState(consoleId);
  if (current.readIds.includes(id)) return current;
  return writeNotificationState(consoleId, {
    ...current,
    readIds: [...current.readIds, id],
  });
}

export function markAllNotificationsRead(consoleId: string, ids: string[]): StoredNotificationState {
  const current = readNotificationState(consoleId);
  const merged = Array.from(new Set([...current.readIds, ...ids]));
  return writeNotificationState(consoleId, {
    ...current,
    readIds: merged,
  });
}

/**
 * Reconciles freshly fetched notifications against persisted `seenIds`:
 * - On the very first load on a device, seeds `seenIds` so existing backlog items appear in the
 *   inbox badge without firing a burst of OS popups.
 * - On every subsequent poll, returns newly arrived items and immediately marks them seen so
 *   sibling browser tabs won't double-notify.
 */
export function reconcileNotificationFeed(
  consoleId: string,
  incoming: LocalNotification[],
): { newlyArrived: LocalNotification[]; state: StoredNotificationState } {
  const current = readNotificationState(consoleId);
  const incomingIds = incoming.map((item) => item.id);

  if (!current.initialized) {
    const seeded = writeNotificationState(consoleId, {
      ...current,
      initialized: true,
      seenIds: Array.from(new Set([...current.seenIds, ...incomingIds])),
    });
    return { newlyArrived: [], state: seeded };
  }

  const seenSet = new Set(current.seenIds);
  const newlyArrived = incoming.filter((item) => !seenSet.has(item.id));
  if (newlyArrived.length === 0) {
    return { newlyArrived: [], state: current };
  }

  const next = writeNotificationState(consoleId, {
    ...current,
    seenIds: [...current.seenIds, ...newlyArrived.map((item) => item.id)],
  });
  return { newlyArrived, state: next };
}

export function subscribeNotificationState(consoleId: string, onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const eventName = changeEventName(consoleId);
  const key = storageKey(consoleId);
  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) onChange();
  };
  window.addEventListener(eventName, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(eventName, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;

/** Registers `/sw.js` once so mobile phones (Android Chrome & iOS PWAs) can display native OS notifications. */
export function ensureNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return Promise.resolve(null);
  }
  if (!swRegistrationPromise) {
    swRegistrationPromise = navigator.serviceWorker
      .register("/sw.js")
      .then(() => navigator.serviceWorker.ready)
      .catch(() => null);
  }
  return swRegistrationPromise;
}

export function fireOsNotification(
  consoleId: string,
  consoleName: string,
  item: LocalNotification,
  options: { iconPath?: string; onNavigate?: (href: string) => void } = {},
): boolean {
  if (getBrowserPermission() !== "granted") return false;
  const tag = `${consoleId}:${item.id}`;
  const icon = options.iconPath ?? "/icon.svg";
  const body = item.body || consoleName;

  // Prefer ServiceWorkerRegistration.showNotification() so Android Chrome & mobile PWAs
  // receive native phone notifications (direct `new Notification()` throws on Android).
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    void ensureNotificationServiceWorker().then((reg) => {
      if (reg && "showNotification" in reg) {
        return reg
          .showNotification(item.title, {
            body,
            tag,
            icon,
            badge: icon,
            data: { href: item.href || "/overview" },
          })
          .catch(() => {});
      }
      try {
        const n = new window.Notification(item.title, { body, tag, icon });
        n.onclick = () => {
          window.focus();
          n.close();
          if (item.href && options.onNavigate) options.onNavigate(item.href);
        };
      } catch {
        // Unsupported direct Notification constructor on mobile browser.
      }
      return undefined;
    });
    return true;
  }

  try {
    const n = new window.Notification(item.title, { body, tag, icon });
    n.onclick = () => {
      window.focus();
      n.close();
      if (item.href && options.onNavigate) {
        options.onNavigate(item.href);
      }
    };
    return true;
  } catch {
    return false;
  }
}

export function dispatchLocalToast(consoleId: string, item: LocalNotification): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<LocalNotification>(toastEventName(consoleId), { detail: item }));
}

export function subscribeLocalToasts(
  consoleId: string,
  onToast: (item: LocalNotification) => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  const eventName = toastEventName(consoleId);
  const handler = (event: Event) => {
    const custom = event as CustomEvent<LocalNotification>;
    if (custom.detail) onToast(custom.detail);
  };
  window.addEventListener(eventName, handler);
  return () => window.removeEventListener(eventName, handler);
}

export function sendTestLocalNotification(
  consoleId: string,
  consoleName: string,
  options: { iconPath?: string; onNavigate?: (href: string) => void } = {},
): { osSent: boolean; toastSent: boolean } {
  const item: LocalNotification = {
    id: `test:${Date.now()}`,
    kind: "system",
    severity: "success",
    title: `${consoleName} notifications are active`,
    body: "Local desktop and in-app alerts are configured on this device.",
    href: "/overview",
    at: new Date().toISOString(),
  };
  const state = readNotificationState(consoleId);
  const osSent = state.prefs.desktopEnabled
    ? fireOsNotification(consoleId, consoleName, item, options)
    : false;
  dispatchLocalToast(consoleId, item);
  return { osSent, toastSent: true };
}

export function formatRelativeTime(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 14) return `${days}d ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
