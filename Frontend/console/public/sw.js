// Service Worker for Legend Labs & SPSEMS Console native phone/desktop local notifications.
// Supports signed-out background sync (periodicsync), Web Push payloads, and cross-console routing.

const CFG_CACHE = "legend-notif-cfg-v1";
const SEEN_CACHE = "legend-notif-seen-v1";
const TOKEN_URL = "/__notif_device_token__";
const MUTED_URL = "/__notif_muted__";
const SEEN_URL = "/__notif_seen_ids__";

const ALLOWED_ORIGINS = new Set([
  self.location.origin,
  "https://legend-labs.vercel.app",
  "https://spsems-console.vercel.app",
]);

function safeResolveTarget(target) {
  try {
    const parsed = new URL(target || "/overview", self.location.origin);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return new URL("/overview", self.location.origin).href;
    }
    const isLocal = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    if (!ALLOWED_ORIGINS.has(parsed.origin) && !isLocal) {
      return new URL("/overview", self.location.origin).href;
    }
    return parsed.href;
  } catch {
    return new URL("/overview", self.location.origin).href;
  }
}

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

async function storeDeviceToken(token) {
  const cache = await caches.open(CFG_CACHE);
  if (token) {
    await cache.put(TOKEN_URL, new Response(token, { headers: { "content-type": "text/plain" } }));
  } else {
    await cache.delete(TOKEN_URL);
  }
}

async function readDeviceToken() {
  const cache = await caches.open(CFG_CACHE);
  const res = await cache.match(TOKEN_URL);
  return res ? (await res.text()).trim() : "";
}

async function storeMuted(muted) {
  const cache = await caches.open(CFG_CACHE);
  await cache.put(MUTED_URL, new Response(muted ? "1" : "0", { headers: { "content-type": "text/plain" } }));
}

async function readMuted() {
  const cache = await caches.open(CFG_CACHE);
  const res = await cache.match(MUTED_URL);
  return res ? (await res.text()).trim() === "1" : false;
}

async function readSeenState() {
  const cache = await caches.open(SEEN_CACHE);
  const res = await cache.match(SEEN_URL);
  if (!res) return { initialized: false, set: new Set() };
  try {
    const arr = await res.json();
    return { initialized: true, set: new Set(Array.isArray(arr) ? arr : []) };
  } catch {
    return { initialized: false, set: new Set() };
  }
}

async function writeSeenIds(set) {
  const cache = await caches.open(SEEN_CACHE);
  const trimmed = Array.from(set).slice(-160);
  await cache.put(SEEN_URL, new Response(JSON.stringify(trimmed), { headers: { "content-type": "application/json" } }));
}

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || typeof data !== "object") return;
  if (data.type === "SET_DEVICE_TOKEN") {
    event.waitUntil(storeDeviceToken(typeof data.token === "string" ? data.token : ""));
  } else if (data.type === "SET_MUTED") {
    event.waitUntil(storeMuted(Boolean(data.muted)));
  } else if (data.type === "MARK_SEEN" && Array.isArray(data.ids)) {
    event.waitUntil(
      readSeenState().then(({ set }) => {
        for (const id of data.ids) set.add(id);
        return writeSeenIds(set);
      }),
    );
  }
});

async function pollBackgroundFeed() {
  const [token, muted] = await Promise.all([readDeviceToken(), readMuted()]);
  if (!token || muted) return;
  try {
    const res = await fetch("/api/notifications/device-feed", {
      headers: { "X-Device-Notification-Token": token },
      cache: "no-store",
    });
    if (res.status === 401) {
      await storeDeviceToken("");
      return;
    }
    if (!res.ok) return;
    const data = await res.json();
    const list = Array.isArray(data?.notifications) ? data.notifications : [];
    const { initialized, set: seen } = await readSeenState();

    // First-run / evicted cache: seed seen IDs silently so we never burst stale backlog popups.
    if (!initialized) {
      for (const item of list) {
        if (item && typeof item.id === "string") seen.add(item.id);
      }
      await writeSeenIds(seen);
      return;
    }

    const fresh = list.filter((item) => item && typeof item.id === "string" && !seen.has(item.id));
    if (fresh.length === 0) return;

    for (const item of fresh) seen.add(item.id);
    await writeSeenIds(seen);

    for (const item of fresh.slice(0, 3)) {
      const prefix = item.appName ? `[${item.appName}] ` : "";
      await self.registration.showNotification(`${prefix}${item.title}`, {
        body: item.body || item.appName || "New notification",
        tag: `device:${item.id}`,
        icon: "/icon.svg",
        badge: "/icon.svg",
        data: { href: safeResolveTarget(item.url || item.href || "/overview") },
      });
    }
  } catch {
    // Offline or unreachable — retry next sync cycle.
  }
}

self.addEventListener("periodicsync", (event) => {
  if (event.tag === "legend-notif-sync") {
    event.waitUntil(pollBackgroundFeed());
  }
});

self.addEventListener("push", (event) => {
  if (!event.data) return;
  let payload = null;
  try {
    payload = event.data.json();
  } catch {
    payload = { title: "Notification", body: event.data.text() };
  }
  if (!payload || !payload.title) return;
  const prefix = payload.appName ? `[${payload.appName}] ` : "";
  event.waitUntil(
    readMuted().then((muted) => {
      if (muted) return undefined;
      return self.registration.showNotification(`${prefix}${payload.title}`, {
        body: payload.body || "",
        tag: payload.tag || `push:${Date.now()}`,
        icon: "/icon.svg",
        badge: "/icon.svg",
        data: { href: safeResolveTarget(payload.url || payload.href || "/overview") },
      });
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.href) || "/overview";
  const resolved = safeResolveTarget(target);
  const resolvedOrigin = new URL(resolved).origin;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.startsWith(resolvedOrigin) && "focus" in client) {
          client.focus();
          if ("navigate" in client) {
            client.navigate(resolved).catch(() => {});
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(resolved);
      }
      return undefined;
    }),
  );
});
