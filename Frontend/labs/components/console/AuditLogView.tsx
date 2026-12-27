"use client";

import { useMemo, useState } from "react";
import type { AuditEntry } from "@/lib/types";
import ui from "./console.module.css";
import { FilterSelect } from "./FilterSelect";
import { PageHeader } from "./PageHeader";
import { SearchBox } from "./SearchBox";
import styles from "./AuditLogView.module.css";

const PERIODS = [
  { value: "1", label: "Today" },
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "all", label: "All time" },
];

function toCsv(entries: AuditEntry[]) {
  const cell = (s: string) => {
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  return ["When,Who,What", ...entries.map((e) => [e.when, e.who, e.what].map(cell).join(","))].join(
    "\r\n",
  );
}

export function AuditLogView({ entries }: { entries: AuditEntry[] }) {
  const [query, setQuery] = useState("");
  const [who, setWho] = useState("everyone");
  const [period, setPeriod] = useState("7");

  const people = useMemo(() => [...new Set(entries.map((e) => e.who))].sort(), [entries]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const maxDays = period === "all" ? Infinity : Number(period);
    return entries.filter(
      (e) =>
        e.daysAgo < maxDays &&
        (who === "everyone" || e.who === who) &&
        (!q || `${e.when} ${e.who} ${e.what}`.toLowerCase().includes(q)),
    );
  }, [entries, query, who, period]);

  function exportCsv() {
    const blob = new Blob([toCsv(visible)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "audit-log.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className={ui.page}>
      <PageHeader
        title="Audit log"
        subtitle="Every sign-in and change on the console, newest first. Entries can't be edited or deleted."
        actions={
          <button type="button" className={ui.secondaryButton} onClick={exportCsv}>
            Export
          </button>
        }
      />

      <div className={styles.filters}>
        <SearchBox label="Search the log" value={query} onChange={setQuery} />
        <FilterSelect
          label="Who"
          value={who}
          onChange={setWho}
          options={[{ value: "everyone", label: "Everyone" }, ...people.map((p) => ({ value: p, label: p }))]}
        />
        <FilterSelect label="Period" value={period} onChange={setPeriod} options={PERIODS} />
      </div>

      <div className={`${ui.card} ${ui.tableCard}`}>
        <table className={ui.table}>
          <thead>
            <tr>
              <th scope="col" style={{ width: 186 }}>
                When
              </th>
              <th scope="col" style={{ width: 192 }}>
                Who
              </th>
              <th scope="col">What</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((e) => (
              <tr key={e.id}>
                <td className={ui.muted} data-label="When">{e.when}</td>
                <td data-label="Who">{e.who}</td>
                <td data-label="What" data-wide>{e.what}</td>
              </tr>
            ))}
            {visible.length === 0 ? (
              <tr>
                <td colSpan={3} className={`${ui.muted} ${styles.empty}`}>
                  No entries match these filters.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <p className={styles.count} role="status">
        Showing {visible.length} of {entries.length} {entries.length === 1 ? "entry" : "entries"}
      </p>
    </div>
  );
}
