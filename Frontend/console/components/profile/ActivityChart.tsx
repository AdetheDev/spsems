"use client";

import { useState } from "react";
import styles from "./ActivityChart.module.css";

type Day = { day: string; count: number };

const dayLabel = (iso: string, long = false) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(long ? { weekday: "short" } : {}),
    timeZone: "UTC",
  });

/** Rounds up to 1, 2 or 5 times a power of ten, so the top tick is a clean number. */
function niceMax(n: number) {
  if (n <= 4) return Math.max(n, 1);
  const p = 10 ** Math.floor(Math.log10(n));
  return [1, 2, 5, 10].map((m) => m * p).find((v) => v >= n) ?? n;
}

/**
 * One column per day: how many things you did (sign-ins and changes). Hover or focus a day for
 * its count; the same numbers are in the table below.
 */
export function ActivityChart({ daily, unit = "action" }: { daily: Day[]; unit?: string }) {
  const [active, setActive] = useState<number | null>(null);
  const top = niceMax(Math.max(0, ...daily.map((d) => d.count)));
  const total = daily.reduce((n, d) => n + d.count, 0);
  const plural = (n: number) => `${n} ${unit}${n === 1 ? "" : "s"}`;
  const shown = active === null ? null : daily[active];

  return (
    <div className={styles.wrap}>
      <p className={styles.tooltip} aria-live="polite">
        {shown ? (
          <>
            <strong>{plural(shown.count)}</strong> on {dayLabel(shown.day, true)}
          </>
        ) : (
          <>
            <strong>{plural(total)}</strong> in the last {daily.length} days
          </>
        )}
      </p>
      <div className={styles.plot}>
        <div className={styles.axis} aria-hidden="true">
          <span>{top}</span>
          <span>0</span>
        </div>
        <div className={styles.columns} onMouseLeave={() => setActive(null)}>
          <span className={styles.grid} aria-hidden="true" />
          {daily.map((d, i) => (
            <button
              key={d.day}
              type="button"
              className={`${styles.slot} ${active === i ? styles.active : ""}`}
              aria-label={`${dayLabel(d.day, true)}: ${plural(d.count)}`}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
            >
              {d.count ? <span className={styles.bar} style={{ height: `${(d.count / top) * 100}%` }} /> : null}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.xAxis} aria-hidden="true">
        <span>{daily.length ? dayLabel(daily[0].day) : ""}</span>
        <span>Today</span>
      </div>
      <details className={styles.table}>
        <summary>Show as a table</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">{unit.charAt(0).toUpperCase() + unit.slice(1)}s</th>
            </tr>
          </thead>
          <tbody>
            {daily.map((d) => (
              <tr key={d.day}>
                <td>{dayLabel(d.day, true)}</td>
                <td>{d.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
