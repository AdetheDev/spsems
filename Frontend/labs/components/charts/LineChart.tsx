"use client";

import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import styles from "./LineChart.module.css";

export type Series = { key: string; label: string; values: (number | null)[] };

const W = 600;
const H = 180;

const dayLabel = (iso: string, long = false) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(long ? { weekday: "short" } : {}),
    timeZone: "UTC",
  });

/** Rounds up to 1, 2 or 5 times a power of ten, so the top tick is a clean number. */
function niceMax(n: number) {
  if (n <= 4) return Math.max(Math.ceil(n), 1);
  const p = 10 ** Math.floor(Math.log10(n));
  return [1, 2, 5, 10].map((m) => m * p).find((v) => v >= n) ?? n;
}

/**
 * One line per series over the same days, each in its own colour (fixed order, so a series keeps
 * its colour). Hover, or focus and use the arrow keys, to read every value for a day; the same
 * numbers are in the table below.
 */
export function LineChart({
  days,
  series,
  unit = "",
  label,
}: {
  days: string[];
  series: Series[];
  unit?: string;
  label: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const plot = useRef<HTMLDivElement>(null);
  const tableId = useId();
  const top = niceMax(Math.max(0, ...series.flatMap((s) => s.values.map((v) => v ?? 0))));
  const x = (i: number) => (days.length <= 1 ? W / 2 : (i / (days.length - 1)) * W);
  const y = (v: number) => H - (v / top) * H;
  const fmt = (v: number | null) => (v === null ? "–" : `${v.toLocaleString("en-GB")}${unit}`);

  function path(values: (number | null)[]) {
    let d = "";
    let pen = false;
    values.forEach((v, i) => {
      if (v === null) {
        pen = false;
        return;
      }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  }

  function onMove(event: PointerEvent<HTMLDivElement>) {
    const box = plot.current?.getBoundingClientRect();
    if (!box || days.length === 0) return;
    const at = (event.clientX - box.left) / box.width;
    setActive(Math.max(0, Math.min(days.length - 1, Math.round(at * (days.length - 1)))));
  }

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    const last = days.length - 1;
    const step = { ArrowLeft: -1, ArrowRight: 1, Home: -last, End: last }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    setActive((i) => Math.max(0, Math.min(last, (i ?? last) + step)));
  }

  const totals = series.map((s) => s.values.reduce<number>((n, v) => n + (v ?? 0), 0));

  return (
    <figure className={styles.wrap} aria-label={label}>
      <ul className={styles.legend}>
        {series.map((s, i) => (
          <li key={s.key}>
            <span className={styles.swatch} style={{ background: `var(--series-${i + 1})` }} aria-hidden="true" />
            {s.label}
            <span className={styles.value}>{active === null ? (unit ? "" : totals[i].toLocaleString("en-GB")) : fmt(s.values[active])}</span>
          </li>
        ))}
      </ul>
      <p className={styles.readout} aria-live="polite">
        {active === null ? (unit ? `Last ${days.length} days` : `Totals over the last ${days.length} days`) : dayLabel(days[active], true)}
      </p>
      <div className={styles.plotRow}>
        <div className={styles.axis} aria-hidden="true">
          <span>{fmt(top)}</span>
          <span>{fmt(Math.round(top / 2))}</span>
          <span>0</span>
        </div>
        <div
          ref={plot}
          className={styles.plot}
          tabIndex={0}
          role="img"
          aria-label={`${label}. Use the arrow keys to read each day, or open the table below.`}
          aria-describedby={tableId}
          onPointerMove={onMove}
          onPointerLeave={() => setActive(null)}
          onFocus={() => setActive((i) => i ?? days.length - 1)}
          onBlur={() => setActive(null)}
          onKeyDown={onKey}
        >
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={styles.svg} aria-hidden="true">
            {[0, 0.5, 1].map((f) => (
              <line key={f} x1={0} x2={W} y1={H * f} y2={H * f} className={f === 1 ? styles.baseline : styles.grid} />
            ))}
            {active !== null ? <line x1={x(active)} x2={x(active)} y1={0} y2={H} className={styles.crosshair} /> : null}
            {series.map((s, i) => (
              <path key={s.key} d={path(s.values)} className={styles.line} style={{ stroke: `var(--series-${i + 1})` }} />
            ))}
          </svg>
          {active !== null
            ? series.map((s, i) =>
                s.values[active] === null ? null : (
                  <span
                    key={s.key}
                    className={styles.dot}
                    style={{
                      left: `${(x(active) / W) * 100}%`,
                      top: `${(y(s.values[active] as number) / H) * 100}%`,
                      background: `var(--series-${i + 1})`,
                    }}
                    aria-hidden="true"
                  />
                ),
              )
            : null}
        </div>
      </div>
      <div className={styles.xAxis} aria-hidden="true">
        <span>{days.length ? dayLabel(days[0]) : ""}</span>
        <span>Today</span>
      </div>
      <details className={styles.table} id={tableId}>
        <summary>Show as a table</summary>
        <div className={styles.tableScroll}>
          <table>
            <thead>
              <tr>
                <th scope="col">Day</th>
                {series.map((s) => (
                  <th key={s.key} scope="col">
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.map((d, i) => (
                <tr key={d}>
                  <th scope="row">{dayLabel(d, true)}</th>
                  {series.map((s) => (
                    <td key={s.key}>{fmt(s.values[i])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
