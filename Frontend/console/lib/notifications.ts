/**
 * Reusable local-notification engine for Legend Labs, SPSEMS Console, and all future consoles.
 *
 * Supports:
 * - Signed-in AND signed-out device delivery via a read-only device notification token
 * - Cross-console aggregation (delivers alerts from both Legend Labs and SPSEMS Console depending
 *   on the messaging channel, routing clicks directly to the right console & thread)
 * - Native phone & desktop notifications via ServiceWorkerRegistration.showNotification() + periodicsync
 * - Cross-tab deduplication so multiple open tabs never double-fire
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
  /** Source console slug ("labs", "console", etc.) when aggregated across consoles. */
  app?: string;
  /** Human-readable source console name ("Legend Labs", "SPSEMS Console"). */
  appName?: string;
  /** Absolute URL to the target console & screen (for cross-console navigation). */
  url?: string;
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

const MAX_STORED_IDS = 160;
const DEVICE_TOKEN_KEY = "legend_device_notif_token_v1";
const DEVICE_TOKEN_EVENT = "legend:device-notif-token:change";
const AUTH_POLL_STAMP_KEY = "legend_notif_auth_poll_ms";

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

let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;

/** Registers `/sw.js` once and syncs the persisted device token for background/signed-out delivery. */
export function ensureNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return Promise.resolve(null);
  }
  if (!swRegistrationPromise) {
    swRegistrationPromise = navigator.serviceWorker
      .register("/sw.js")
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        const token = getDeviceToken();
        if (token) {
          reg.active?.postMessage({ type: "SET_DEVICE_TOKEN", token });
        }
        // Register Periodic Background Sync on supporting mobile/desktop browsers (e.g. Android Chrome PWA).
        const periodic = (reg as ServiceWorkerRegistration & {
          periodicSync?: { register: (tag: string, opts: { minInterval: number }) => Promise<void> };
        }).periodicSync;
        if (periodic) {
          void periodic.register("legend-notif-sync", { minInterval: 60_000 }).catch(() => {});
        }
        return reg;
      })
      .catch(() => null);
  }
  return swRegistrationPromise;
}

export function getDeviceToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DEVICE_TOKEN_KEY);
    return raw && raw.length >= 20 ? raw : null;
  } catch {
    return null;
  }
}

export function saveDeviceToken(token: string | null | undefined): void {
  if (typeof window === "undefined" || !token || token.length < 20) return;
  try {
    window.localStorage.setItem(DEVICE_TOKEN_KEY, token);
    window.dispatchEvent(new Event(DEVICE_TOKEN_EVENT));
  } catch {
    // Ignore private-mode storage errors.
  }
  void ensureNotificationServiceWorker().then((reg) => {
    reg?.active?.postMessage({ type: "SET_DEVICE_TOKEN", token });
  });
}

export function clearDeviceToken(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(DEVICE_TOKEN_KEY);
    window.dispatchEvent(new Event(DEVICE_TOKEN_EVENT));
  } catch {
    // Ignore storage errors.
  }
  void ensureNotificationServiceWorker().then((reg) => {
    reg?.active?.postMessage({ type: "SET_DEVICE_TOKEN", token: "" });
  });
}

export function subscribeDeviceToken(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === DEVICE_TOKEN_KEY || e.key === null) onChange();
  };
  window.addEventListener(DEVICE_TOKEN_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(DEVICE_TOKEN_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * Ensures the currently signed-in account has a persistent device notification token stored on
 * this phone/browser so alerts keep arriving even after sign-out.
 */
export async function ensureDeviceRegistered(deviceLabel = ""): Promise<string | null> {
  if (typeof window === "undefined") return null;
  const existing = getDeviceToken();
  try {
    const res = await fetch("/api/notifications/device", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify({
        existingToken: existing,
        deviceLabel: deviceLabel || navigator.userAgent.slice(0, 100),
      }),
    });
    if (!res.ok) return existing;
    const data = (await res.json()) as { deviceToken?: string };
    if (data?.deviceToken) {
      saveDeviceToken(data.deviceToken);
      return data.deviceToken;
    }
    return existing;
  } catch {
    return existing;
  }
}

/** Revokes this device's persistent notification token on the server and clears it locally. */
export async function unlinkThisDevice(): Promise<boolean> {
  const token = getDeviceToken();
  clearDeviceToken();
  if (!token) return true;
  try {
    await fetch("/api/notifications/device/unlink", {
      method: "POST",
      headers: { "content-type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ deviceToken: token }),
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Fetches cross-console notifications (Legend Labs + SPSEMS Console + future consoles) using the
 * persisted device token — works whether or not the user is currently logged in.
 */
export async function fetchDeviceFeed(): Promise<LocalNotification[] | null> {
  const token = getDeviceToken();
  if (!token) return null;
  try {
    const res = await fetch("/api/notifications/device-feed", {
      method: "GET",
      headers: { "X-Device-Notification-Token": token },
      cache: "no-store",
    });
    if (res.status === 401) {
      clearDeviceToken();
      return null;
    }
    if (!res.ok) return null;
    const data = (await res.json()) as { notifications?: LocalNotification[] };
    return Array.isArray(data?.notifications) ? data.notifications : [];
  } catch {
    return null;
  }
}

export function markAuthFeedPolled(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AUTH_POLL_STAMP_KEY, String(Date.now()));
  } catch {
    // Ignore.
  }
}

export function wasAuthFeedPolledRecently(withinMs = 15_000): boolean {
  if (typeof window === "undefined") return false;
  try {
    const stamp = Number(window.localStorage.getItem(AUTH_POLL_STAMP_KEY) || "0");
    return Date.now() - stamp < withinMs;
  } catch {
    return false;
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
  const next = writeNotificationState(consoleId, {
    ...current,
    prefs: { ...current.prefs, ...patch },
  });
  if (typeof patch.desktopEnabled === "boolean") {
    void ensureNotificationServiceWorker().then((reg) => {
      reg?.active?.postMessage({ type: "SET_MUTED", muted: !patch.desktopEnabled });
    });
  }
  return next;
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
 * - On every subsequent poll, returns newly arrived items and immediately marks them seen (in
 *   both localStorage and the Service Worker cache) so sibling tabs / SW sync never double-fire.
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
    void ensureNotificationServiceWorker().then((reg) => {
      reg?.active?.postMessage({ type: "MARK_SEEN", ids: incomingIds });
    });
    return { newlyArrived: [], state: seeded };
  }

  const seenSet = new Set(current.seenIds);
  const newlyArrived = incoming.filter((item) => !seenSet.has(item.id));
  if (newlyArrived.length === 0) {
    return { newlyArrived: [], state: current };
  }

  const newIds = newlyArrived.map((item) => item.id);
  const next = writeNotificationState(consoleId, {
    ...current,
    seenIds: [...current.seenIds, ...newIds],
  });
  void ensureNotificationServiceWorker().then((reg) => {
    reg?.active?.postMessage({ type: "MARK_SEEN", ids: newIds });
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

function isAllowedConsoleOrigin(origin: string): boolean {
  if (typeof window !== "undefined" && origin === window.location.origin) return true;
  const allowlist = new Set<string>([
    "https://legend-labs.vercel.app",
    "https://spsems-console.vercel.app",
  ]);
  const envLabs = process.env.NEXT_PUBLIC_LABS_URL;
  if (envLabs) {
    try {
      allowlist.add(new URL(envLabs).origin);
    } catch {
      // Ignore malformed env URL.
    }
  }
  if (allowlist.has(origin)) return true;
  try {
    const parsed = new URL(origin);
    return parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  } catch {
    return false;
  }
}

/** Navigates safely to either a same-console path or an allowlisted console's https/http URL. */
export function openNotificationTarget(
  item: Pick<LocalNotification, "href" | "url">,
  routerPush?: (href: string) => void,
): void {
  if (typeof window === "undefined") return;
  const target = item.url || item.href || "/overview";
  try {
    const parsed = new URL(target, window.location.origin);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return;
    if (!isAllowedConsoleOrigin(parsed.origin)) return;
    if (parsed.origin === window.location.origin && routerPush) {
      routerPush(`${parsed.pathname}${parsed.search}${parsed.hash}`);
      return;
    }
    window.location.assign(parsed.href);
  } catch {
    if (item.href.startsWith("/") && !item.href.startsWith("//") && routerPush) routerPush(item.href);
  }
}

export function fireOsNotification(
  consoleId: string,
  consoleName: string,
  item: LocalNotification,
  options: { iconPath?: string; onNavigate?: (href: string) => void } = {},
): boolean {
  if (getBrowserPermission() !== "granted") return false;
  const tag = `device:${item.id}`;
  const icon = options.iconPath ?? "/icon.svg";
  const sourceLabel = item.appName && item.appName !== consoleName ? `[${item.appName}] ` : "";
  const title = `${sourceLabel}${item.title}`;
  const body = item.body || item.appName || consoleName;
  const targetHref = item.url || item.href || "/overview";

  // Prefer ServiceWorkerRegistration.showNotification() so Android Chrome & mobile PWAs
  // receive native phone notifications (direct `new Notification()` throws on Android).
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    void ensureNotificationServiceWorker().then((reg) => {
      if (reg && "showNotification" in reg) {
        return reg
          .showNotification(title, {
            body,
            tag,
            icon,
            badge: icon,
            data: { href: targetHref },
          })
          .catch(() => {});
      }
      try {
        const n = new window.Notification(title, { body, tag, icon });
        n.onclick = () => {
          window.focus();
          n.close();
          openNotificationTarget(item, options.onNavigate);
        };
      } catch {
        // Unsupported direct Notification constructor on mobile browser.
      }
      return undefined;
    });
    return true;
  }

  try {
    const n = new window.Notification(title, { body, tag, icon });
    n.onclick = () => {
      window.focus();
      n.close();
      openNotificationTarget(item, options.onNavigate);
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
    body: "Local phone and desktop alerts are active on this device (even when signed out).",
    href: "/overview",
    appName: consoleName,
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
