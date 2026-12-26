// Service Worker for Legend Labs & SPSEMS Console native phone/desktop local notifications.
// Supports signed-out background sync (periodicsync), Web Push payloads, and cross-console routing.

const CFG_CACHE = "legend-notif-cfg-v1";
const SEEN_CACHE = "legend-notif-seen-v1";
const TOKEN_URL = "/__notif_device_token__";
const SEEN_URL = "/__notif_seen_ids__";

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

async function readSeenIds() {
  const cache = await caches.open(SEEN_CACHE);
  const res = await cache.match(SEEN_URL);
  if (!res) return new Set();
  try {
    const arr = await res.json();
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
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
  } else if (data.type === "MARK_SEEN" && Array.isArray(data.ids)) {
    event.waitUntil(
      readSeenIds().then((seen) => {
        for (const id of data.ids) seen.add(id);
        return writeSeenIds(seen);
      }),
    );
  }
});

async function pollBackgroundFeed() {
  const token = await readDeviceToken();
  if (!token) return;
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
    const seen = await readSeenIds();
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
        data: { href: item.url || item.href || "/overview" },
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
    self.registration.showNotification(`${prefix}${payload.title}`, {
      body: payload.body || "",
      tag: payload.tag || `push:${Date.now()}`,
      icon: payload.icon || "/icon.svg",
      badge: "/icon.svg",
      data: { href: payload.url || payload.href || "/overview" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.href) || "/overview";
  const resolved = new URL(target, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.startsWith(new URL(resolved).origin) && "focus" in client) {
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
