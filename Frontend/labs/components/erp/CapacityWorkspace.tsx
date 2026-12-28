"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import {
  LEAVE_KINDS,
  formatHours,
  formatShortDate,
  leaveKindLabel,
  shiftIsoDate,
  type CapacityResponse,
  type CapacityState,
  type LeaveKind,
  type LeaveStatus,
} from "@/lib/erp";
import ui from "@/components/console/console.module.css";
import { PageHeader } from "@/components/console/PageHeader";
import styles from "./Erp.module.css";

function cellClass(state: CapacityState, canManage: boolean): string {
  const base = `${styles.capCell} ${canManage ? styles.capCellInteractive : ""}`;
  if (state === "overloaded") return `${base} ${styles.capOverloaded}`;
  if (state === "balanced") return `${base} ${styles.capBalanced}`;
  if (state === "bench") return `${base} ${styles.capBench}`;
  return `${base} ${styles.capOff}`;
}

function leaveBadge(status: LeaveStatus): string {
  if (status === "approved") return styles.badgeSuccess;
  if (status === "declined") return styles.badgeDanger;
  return styles.badgeWarning;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function CapacityWorkspace({ initial }: { initial: CapacityResponse }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Allocation editor modal (Owner / Admin)
  const [allocModal, setAllocModal] = useState<{
    memberId: string;
    memberName: string;
    weekStart: string;
  } | null>(null);
  const [allocProjectId, setAllocProjectId] = useState(initial.projects[0]?.id ?? "");
  const [allocHours, setAllocHours] = useState("16");
  const [allocNote, setAllocNote] = useState("");

  // Leave request modal (all teammates)
  const [leaveModal, setLeaveModal] = useState(false);
  const [leaveKind, setLeaveKind] = useState<LeaveKind>("annual");
  const [leaveStart, setLeaveStart] = useState(todayIso());
  const [leaveEnd, setLeaveEnd] = useState(todayIso());
  const [leaveReason, setLeaveReason] = useState("");

  useEffect(() => {
    if (!allocModal && !leaveModal) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setAllocModal(null);
        setLeaveModal(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [allocModal, leaveModal]);

  function openCell(memberId: string, memberName: string, weekStart: string, defaultProjectId?: string, defaultHours?: number) {
    if (!initial.canManage) return;
    setError(null);
    setAllocModal({ memberId, memberName, weekStart });
    setAllocProjectId(defaultProjectId ?? initial.projects[0]?.id ?? "");
    setAllocHours(String(defaultHours ?? 16));
    setAllocNote("");
  }

  function shiftHorizon(days: number) {
    const next = shiftIsoDate(initial.startWeek, days);
    router.push(`/capacity?start=${encodeURIComponent(next)}`);
  }

  async function saveAllocation(e: FormEvent) {
    e.preventDefault();
    if (!allocModal) return;
    setError(null);
    const hrs = Number(allocHours);
    if (!allocProjectId) {
      setError("Pick a project.");
      return;
    }
    if (!Number.isFinite(hrs) || hrs < 0 || hrs > 80) {
      setError("Planned hours must be between 0 and 80 (use 0 to clear).");
      return;
    }
    setBusy(true);
    try {
      await api("/erp/allocations", {
        method: "POST",
        body: JSON.stringify({
          memberId: allocModal.memberId,
          projectId: allocProjectId,
          weekStart: allocModal.weekStart,
          plannedHours: hrs,
          note: allocNote.trim(),
        }),
      });
      setAllocModal(null);
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Could not save allocation.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function submitLeave(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api("/erp/leave", {
        method: "POST",
        body: JSON.stringify({
          kind: leaveKind,
          startDate: leaveStart,
          endDate: leaveEnd,
          reason: leaveReason.trim(),
        }),
      });
      setLeaveModal(false);
      setLeaveReason("");
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Could not submit leave request.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function decideLeave(id: string, outcome: "approved" | "declined") {
    setError(null);
    setBusy(true);
    try {
      await api(`/erp/leave/${id}/decide`, {
        method: "POST",
        body: JSON.stringify({ outcome }),
      });
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Could not update leave request.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function cancelLeave(id: string) {
    setError(null);
    setBusy(true);
    try {
      await api(`/erp/leave/${id}/remove`, { method: "POST" });
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Could not cancel leave request.");
      }
    } finally {
      setBusy(false);
    }
  }

  const s = initial.summary;

  return (
    <div className={ui.page}>
      <PageHeader
        title="Capacity & leave"
        subtitle={
          initial.canManage
            ? "8-week team allocation matrix with automatic burnout flags, bench visibility, and approved leave deductions."
            : "Your upcoming 8-week project allocations, logged hours, and leave requests."
        }
        actions={
          <>
            <Link href="/timesheets" className={ui.secondaryButton}>
              Timesheets
            </Link>
            <button
              type="button"
              className={ui.primaryButton}
              onClick={() => {
                setError(null);
                setLeaveModal(true);
              }}
            >
              + Request leave
            </button>
          </>
        }
      />

      <section className={ui.metrics} aria-label="Capacity summary">
        <div className={ui.metric}>
          <span className={ui.metricLabel}>This week utilization</span>
          <span className={ui.metricValue}>{s.avgUtilizationPct}%</span>
          <span className={ui.metricNote}>
            Across {s.teamCount} {s.teamCount === 1 ? "person" : "people"}
          </span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Overloaded slots</span>
          <span className={`${ui.metricValue} ${s.overloadedSlots ? ui.warning : ""}`}>
            {s.overloadedSlots}
          </span>
          <span className={ui.metricNote}>&gt; available capacity in 8 weeks</span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Bench / open slots</span>
          <span className={ui.metricValue}>{s.benchSlots}</span>
          <span className={ui.metricNote}>&lt; 50% booked across 8 weeks</span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Leave waiting</span>
          <span className={`${ui.metricValue} ${s.waitingLeave ? ui.warning : ""}`}>
            {s.waitingLeave}
          </span>
          <span className={ui.metricNote}>Deducts 8h/day once approved</span>
        </div>
      </section>

      <div className={styles.toolbar}>
        <div className={styles.toolbarLeft}>
          <div className={styles.weekNav}>
            <button type="button" className={styles.segBtn} onClick={() => shiftHorizon(-28)}>
              ← 4 weeks
            </button>
            <span className={styles.weekLabel}>From {formatShortDate(initial.startWeek)}</span>
            <button type="button" className={styles.segBtn} onClick={() => shiftHorizon(28)}>
              +4 weeks →
            </button>
          </div>
          <button type="button" className={ui.secondaryButton} onClick={() => router.push("/capacity")}>
            Current week
          </button>
        </div>

        <div className={styles.legendRow} aria-label="Cell legend">
          <span>
            <span className={styles.legendDot} style={{ background: "var(--color-success)" }} />
            Balanced (50–100%)
          </span>
          <span>
            <span className={styles.legendDot} style={{ background: "var(--color-danger)" }} />
            Overloaded (&gt;100%)
          </span>
          <span>
            <span className={styles.legendDot} style={{ background: "var(--color-warning)" }} />
            Bench (&lt;50%)
          </span>
          <span>
            <span className={styles.legendDot} style={{ background: "var(--color-text-muted)" }} />
            On leave
          </span>
        </div>
      </div>

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      {/* 8-week allocation grid */}
      <section className={ui.card} aria-labelledby="matrix-heading" style={{ padding: 14 }}>
        <div className={styles.sectionHead} style={{ padding: "4px 6px 12px" }}>
          <div>
            <h2 id="matrix-heading" className={ui.cardTitle}>
              8-week allocation matrix
            </h2>
            <p className={styles.sectionSub}>
              {initial.canManage
                ? "Click any cell to assign or clear planned weekly project hours."
                : "Planned weekly hours vs. actual logged hours."}
            </p>
          </div>
        </div>

        <div className={styles.capWrap}>
          <table className={styles.capTable}>
            <thead>
              <tr>
                <th scope="col">Teammate</th>
                {initial.weeks.map((wk, idx) => (
                  <th key={wk} scope="col">
                    {idx === 0 ? `This wk · ${formatShortDate(wk)}` : formatShortDate(wk)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {initial.rows.map((row) => (
                <tr key={row.memberId}>
                  <td className={styles.capMemberCell}>
                    <div className={styles.capMemberName}>
                      <span>{row.name}</span>
                      {row.isYou ? <span className={styles.badge}>you</span> : null}
                    </div>
                    <div className={styles.capMemberRole}>{row.role}</div>
                  </td>
                  {row.weeks.map((cell) => (
                    <td
                      key={cell.weekStart}
                      className={cellClass(cell.state, initial.canManage)}
                      onClick={() => openCell(row.memberId, row.name, cell.weekStart)}
                      title={
                        initial.canManage
                          ? `Edit ${row.name} — week of ${cell.weekStart}`
                          : `${cell.plannedHours}h planned / ${cell.availableHours}h available`
                      }
                    >
                      <div className={styles.capTop}>
                        <span className={styles.capPlanned}>{formatHours(cell.plannedHours)}</span>
                        <span className={styles.capAvail}>/ {formatHours(cell.availableHours)}</span>
                      </div>
                      {cell.items.length > 0 ? (
                        <div className={styles.capProjects}>
                          {cell.items.map((item) => (
                            <span
                              key={item.id}
                              className={styles.capChip}
                              onClick={(ev) => {
                                if (!initial.canManage) return;
                                ev.stopPropagation();
                                openCell(
                                  row.memberId,
                                  row.name,
                                  cell.weekStart,
                                  item.projectId,
                                  item.plannedHours,
                                );
                              }}
                            >
                              <span>{item.projectName}</span>
                              <strong>{item.plannedHours}h</strong>
                            </span>
                          ))}
                        </div>
                      ) : null}
                      <div className={styles.capMeta}>
                        <span>{cell.actualHours > 0 ? `Act ${formatHours(cell.actualHours)}` : "—"}</span>
                        {cell.leaveDays > 0 ? <strong>{cell.leaveDays}d off</strong> : null}
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Leave requests ledger */}
      <section className={`${ui.card} ${ui.tableCard}`} aria-labelledby="leave-heading">
        <div className={ui.cardHeader}>
          <h2 id="leave-heading" className={ui.cardTitle}>
            Leave &amp; time off ({initial.leaveRequests.length})
          </h2>
          <button type="button" className={ui.secondaryButton} onClick={() => setLeaveModal(true)}>
            + Request leave
          </button>
        </div>

        {initial.leaveRequests.length === 0 ? (
          <div className={styles.emptyBox}>
            No leave requests recorded yet. Approved leave automatically reduces weekly capacity by 8h per weekday.
          </div>
        ) : (
          <table className={ui.table}>
            <thead>
              <tr>
                <th scope="col">Teammate</th>
                <th scope="col">Type</th>
                <th scope="col">Dates</th>
                <th scope="col">Workdays</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {initial.leaveRequests.map((lv) => (
                <tr key={lv.id}>
                  <th scope="row" className={ui.rowTitle}>
                    {lv.memberName}
                    {lv.reason ? <div className={styles.mutedSmall}>{lv.reason}</div> : null}
                  </th>
                  <td data-label="Type">{leaveKindLabel(lv.kind)}</td>
                  <td data-label="Dates">
                    {formatShortDate(lv.startDate)} – {formatShortDate(lv.endDate)}
                  </td>
                  <td data-label="Workdays" className={styles.money}>
                    {lv.weekdays}d ({lv.weekdays * 8}h)
                  </td>
                  <td data-label="Status">
                    <span className={leaveBadge(lv.status)}>
                      {lv.status === "waiting" ? "Waiting" : lv.status === "approved" ? "Approved" : "Declined"}
                    </span>
                    {lv.decidedByName ? (
                      <div className={styles.mutedSmall}>by {lv.decidedByName}</div>
                    ) : null}
                  </td>
                  <td data-label="Actions">
                    <div className={styles.itemRight}>
                      {lv.canDecide && lv.status === "waiting" ? (
                        <>
                          <button
                            type="button"
                            className={ui.primaryButton}
                            disabled={busy}
                            onClick={() => void decideLeave(lv.id, "approved")}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className={ui.secondaryButton}
                            disabled={busy}
                            onClick={() => void decideLeave(lv.id, "declined")}
                          >
                            Decline
                          </button>
                        </>
                      ) : null}
                      {lv.canCancel ? (
                        <button
                          type="button"
                          className={styles.dangerBtn}
                          disabled={busy}
                          onClick={() => void cancelLeave(lv.id)}
                        >
                          Cancel
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Allocation Modal */}
      {allocModal ? (
        <div
          className={styles.backdrop}
          role="dialog"
          aria-modal="true"
          aria-label="Assign weekly hours"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAllocModal(null);
          }}
        >
          <div className={styles.modal}>
            <div className={styles.modalHead}>
              <h2 className={styles.modalTitle}>
                {allocModal.memberName} · week of {formatShortDate(allocModal.weekStart)}
              </h2>
              <button type="button" className={ui.secondaryButton} onClick={() => setAllocModal(null)}>
                Close
              </button>
            </div>
            <form className={styles.form} onSubmit={saveAllocation}>
              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="al-proj">
                    Project *
                  </label>
                  <select
                    id="al-proj"
                    className={styles.select}
                    value={allocProjectId}
                    onChange={(e) => setAllocProjectId(e.target.value)}
                    required
                  >
                    {initial.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="al-hrs">
                    Planned hours (0 to remove) *
                  </label>
                  <input
                    id="al-hrs"
                    type="number"
                    step="1"
                    min="0"
                    max="80"
                    className={styles.input}
                    value={allocHours}
                    onChange={(e) => setAllocHours(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="al-note">
                  Note (optional)
                </label>
                <input
                  id="al-note"
                  className={styles.input}
                  placeholder="Sprint focus or milestone target"
                  maxLength={300}
                  value={allocNote}
                  onChange={(e) => setAllocNote(e.target.value)}
                />
              </div>
              {error ? <p className={styles.error}>{error}</p> : null}
              <div className={styles.formActions}>
                <button type="button" className={ui.secondaryButton} onClick={() => setAllocModal(null)}>
                  Cancel
                </button>
                <button type="submit" className={ui.primaryButton} disabled={busy}>
                  {busy ? "Saving…" : "Save allocation"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Request Leave Modal */}
      {leaveModal ? (
        <div
          className={styles.backdrop}
          role="dialog"
          aria-modal="true"
          aria-label="Request leave"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLeaveModal(false);
          }}
        >
          <div className={styles.modal}>
            <div className={styles.modalHead}>
              <h2 className={styles.modalTitle}>Request time off</h2>
              <button type="button" className={ui.secondaryButton} onClick={() => setLeaveModal(false)}>
                Close
              </button>
            </div>
            <form className={styles.form} onSubmit={submitLeave}>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="lv-kind">
                  Leave type *
                </label>
                <select
                  id="lv-kind"
                  className={styles.select}
                  value={leaveKind}
                  onChange={(e) => setLeaveKind(e.target.value as LeaveKind)}
                >
                  {LEAVE_KINDS.map((k) => (
                    <option key={k.value} value={k.value}>
                      {k.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="lv-start">
                    Start date *
                  </label>
                  <input
                    id="lv-start"
                    type="date"
                    className={styles.input}
                    value={leaveStart}
                    onChange={(e) => {
                      setLeaveStart(e.target.value);
                      if (e.target.value > leaveEnd) setLeaveEnd(e.target.value);
                    }}
                    required
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="lv-end">
                    End date *
                  </label>
                  <input
                    id="lv-end"
                    type="date"
                    className={styles.input}
                    min={leaveStart}
                    value={leaveEnd}
                    onChange={(e) => setLeaveEnd(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="lv-reason">
                  Notes / coverage handoff
                </label>
                <textarea
                  id="lv-reason"
                  className={styles.textarea}
                  placeholder="Optional handoff notes for your team…"
                  maxLength={500}
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                />
              </div>
              {error ? <p className={styles.error}>{error}</p> : null}
              <div className={styles.formActions}>
                <button type="button" className={ui.secondaryButton} onClick={() => setLeaveModal(false)}>
                  Cancel
                </button>
                <button type="submit" className={ui.primaryButton} disabled={busy}>
                  {busy ? "Submitting…" : "Submit request"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
