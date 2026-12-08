// Turns backend timestamps into the wording the console uses.

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const dayMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Whole calendar days between `iso` and today (0 = today). */
export function daysAgo(iso: string, now = new Date()): number {
  return Math.round((startOfDay(now) - startOfDay(new Date(iso))) / DAY);
}

/** "Today, 10:22", "Yesterday, 16:12" or "19 Nov, 11:03". */
export function formatWhen(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const days = daysAgo(iso, now);
  const prefix = days === 0 ? "Today" : days === 1 ? "Yesterday" : dayMonth.format(d);
  return `${prefix}, ${time.format(d)}`;
}

/** "Just now", "40 minutes ago", "2 hours ago", "Yesterday", "3 days ago". */
export function formatAgo(iso: string | null | undefined, now = new Date()): string {
  if (!iso) return "Never";
  const ms = now.getTime() - new Date(iso).getTime();
  if (ms < MINUTE) return "Just now";
  if (ms < HOUR) {
    const m = Math.floor(ms / MINUTE);
    return `${m} minute${m === 1 ? "" : "s"} ago`;
  }
  if (ms < DAY) {
    const h = Math.floor(ms / HOUR);
    return `${h} hour${h === 1 ? "" : "s"} ago`;
  }
  const days = daysAgo(iso, now);
  if (days <= 1) return "Yesterday";
  return `${days} days ago`;
}

/** Short form for metric tiles: "40 min", "2 h", "3 d". */
export function formatAgoShort(iso: string | null | undefined, now = new Date()): string {
  if (!iso) return "None";
  const ms = now.getTime() - new Date(iso).getTime();
  if (ms < HOUR) return `${Math.max(1, Math.floor(ms / MINUTE))} min`;
  if (ms < DAY) return `${Math.floor(ms / HOUR)} h`;
  return `${Math.floor(ms / DAY)} d`;
}
