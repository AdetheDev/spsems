"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { SUPPORT_PILL } from "@/components/ui/status";
import ui from "@/components/ui/ui.module.css";
import type { SupportStatus } from "@/lib/types";
import { MessagingWorkspace } from "./MessagingWorkspace";
import styles from "./MessagingWorkspace.module.css";

export type SchoolSupportRow = {
  id: string;
  subject: string;
  status: SupportStatus;
  opened: string;
  institution: string;
  institutionName: string;
  assignedTo: string | null;
};

/**
 * Unified messaging & school-support pipeline for SPSEMS Console:
 * - "School support": preserves university/school <-> application owner support threads (/support/[id])
 * - "Team & cross-team": retains team, cross-team & direct teammate communication
 */
export function ConsoleMessagesHub({
  supportRequests,
  defaultTab = "support",
}: {
  supportRequests: SchoolSupportRow[];
  defaultTab?: "support" | "team";
}) {
  const searchParams = useSearchParams();
  const paramTab = searchParams.get("tab");
  const hasChannel = Boolean(searchParams.get("channel"));
  const initial: "support" | "team" =
    paramTab === "support"
      ? "support"
      : paramTab === "team" || hasChannel
        ? "team"
        : defaultTab;

  const [tab, setTab] = useState<"support" | "team">(initial);
  useEffect(() => {
    const nextTab: "support" | "team" | null =
      paramTab === "support" ? "support" : paramTab === "team" || hasChannel ? "team" : null;
    if (!nextTab) return;
    const id = window.setTimeout(() => setTab(nextTab), 0);
    return () => window.clearTimeout(id);
  }, [paramTab, hasChannel]);
  const openCount = supportRequests.filter((r) => r.status !== "Solved").length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div
        role="tablist"
        aria-label="SPSEMS messaging pipelines"
        style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "support"}
          className={tab === "support" ? styles.tabOn : styles.tab}
          style={{ height: 34, padding: "0 14px", fontSize: 13 }}
          onClick={() => setTab("support")}
        >
          School support{openCount > 0 ? ` (${openCount} open)` : ""}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "team"}
          className={tab === "team" ? styles.tabOn : styles.tab}
          style={{ height: 34, padding: "0 14px", fontSize: 13 }}
          onClick={() => setTab("team")}
        >
          Team &amp; cross-team
        </button>
      </div>

      {tab === "support" ? (
        <section className={`${ui.card} ${ui.tableWrap}`} aria-label="School support requests">
          <div className={ui.cardHeader}>
            <h2 className={ui.cardTitle}>School &amp; application owner support</h2>
            <span className={ui.muted} style={{ fontSize: 12.5 }}>
              Messages from university project offices notify the application owner &amp; team immediately
            </span>
          </div>
          {supportRequests.length ? (
            <table className={ui.table}>
              <thead>
                <tr>
                  <th scope="col">Subject</th>
                  <th scope="col" style={{ width: 120 }}>
                    School
                  </th>
                  <th scope="col" style={{ width: 110 }}>
                    Status
                  </th>
                  <th scope="col" style={{ width: 170 }}>
                    Assigned to
                  </th>
                  <th scope="col" style={{ width: 140 }}>
                    Opened
                  </th>
                </tr>
              </thead>
              <tbody>
                {supportRequests.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">
                      <Link href={`/support/${r.id}`} className={ui.rowLink}>
                        {r.subject}
                      </Link>
                    </th>
                    <td title={r.institutionName}>{r.institution}</td>
                    <td>
                      <span className={SUPPORT_PILL[r.status]}>{r.status}</span>
                    </td>
                    <td className={r.assignedTo ? undefined : ui.muted}>{r.assignedTo ?? "Unassigned"}</td>
                    <td className={ui.muted}>{r.opened}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className={ui.empty}>No school support requests yet.</p>
          )}
        </section>
      ) : (
        <MessagingWorkspace mode="team" />
      )}
    </div>
  );
}
