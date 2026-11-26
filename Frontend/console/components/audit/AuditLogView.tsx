"use client";

import { useMemo, useState } from "react";
import { ChevronDownIcon, SearchIcon } from "@/components/Icons";
import type { AuditEntry } from "./sample-entries";
import styles from "./AuditLogView.module.css";

const RANGES = [
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
  { value: "all", label: "All time" },
];

const describe = (e: AuditEntry) => (e.subject ? `${e.action} ${e.subject}` : e.action);

function toCsv(entries: AuditEntry[]) {
  const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const rows = entries.map((e) => [e.when, e.who, describe(e), e.institution ?? "None"]);
  return [["When", "Who", "What", "Institution"], ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}

export function AuditLogView({ entries }: { entries: AuditEntry[] }) {
  const [query, setQuery] = useState("");
  const [who, setWho] = useState("everyone");
  const [range, setRange] = useState("30");

  const people = useMemo(() => [...new Set(entries.map((e) => e.who))], [entries]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter(
      (e) =>
        (who === "everyone" || e.who === who) &&
        (range === "all" || e.daysAgo <= Number(range)) &&
        (!q || [describe(e), e.who, e.institution ?? ""].some((s) => s.toLowerCase().includes(q))),
    );
  }, [entries, query, who, range]);

  function exportCsv() {
    // TODO: once the API exists, export from the server so it covers every page of results.
    const blob = new Blob([toCsv(visible)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `spsems-audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.title}>
          <div className={styles.titleRow}>
            <h1>Audit log</h1>
            <span className={styles.pill}>Sample data</span>
          </div>
          <p className={styles.subtitle}>
            Every change made in the console, newest first. Entries can&apos;t be edited or deleted.
          </p>
        </div>
        <button type="button" className={styles.button} onClick={exportCsv} disabled={!visible.length}>
          Export
        </button>
      </header>

      <div className={styles.filters} role="search">
        <label className={styles.search}>
          <SearchIcon />
          <span className={styles.srOnly}>Search the log</span>
          <input
            type="search"
            placeholder="Search the log"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>

        <label className={styles.select}>
          <span className={styles.srOnly}>Who</span>
          <select value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="everyone">Everyone</option>
            {people.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <ChevronDownIcon />
        </label>

        <label className={styles.select}>
          <span className={styles.srOnly}>Date range</span>
          <select value={range} onChange={(e) => setRange(e.target.value)}>
            {RANGES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          <ChevronDownIcon />
        </label>
      </div>

      <div className={styles.card}>
        <table className={styles.table}>
          <colgroup>
            <col className={styles.colWhen} />
            <col className={styles.colWho} />
            <col />
            <col className={styles.colInstitution} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Who</th>
              <th scope="col">What</th>
              <th scope="col">Institution</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((e) => (
              <tr key={e.id}>
                <td className={styles.muted} data-label="When">{e.when}</td>
                <td data-label="Who">{e.who}</td>
                <td data-label="What">
                  {e.action}
                  {e.subject ? (
                    <>
                      {" "}
                      <strong>{e.subject}</strong>
                    </>
                  ) : null}
                </td>
                <td className={e.institution ? undefined : styles.muted} data-label="Institution">{e.institution ?? "None"}</td>
              </tr>
            ))}
            {visible.length === 0 ? (
              <tr>
                <td colSpan={4} className={styles.empty}>
                  No entries match. Try a wider date range or a different search.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <p className={styles.count} aria-live="polite">
        Showing {visible.length} of {entries.length} {entries.length === 1 ? "entry" : "entries"}
      </p>
    </div>
  );
}
