"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import {
  formatHours,
  formatShortDate,
  formatWeekdayLabel,
  shiftIsoDate,
  type TimeApproval,
  type TimeEntryRow,
  type TimesheetsResponse,
} from "@/lib/erp";
import ui from "@/components/console/console.module.css";
import { PageHeader } from "@/components/console/PageHeader";
import styles from "./Erp.module.css";

function approvalBadge(a: TimeApproval): string {
  if (a === "approved") return styles.badgeSuccess;
  if (a === "declined") return styles.badgeDanger;
  return styles.badgeWarning;
}

function approvalLabel(a: TimeApproval): string {
  if (a === "approved") return "Approved";
  if (a === "declined") return "Declined";
  return "Waiting";
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function TimesheetsWorkspace({
  initial,
  scope,
}: {
  initial: TimesheetsResponse;
  scope: "mine" | "all";
}) {
  const router = useRouter();
  const [projectFilter, setProjectFilter] = useState("");
  const [memberFilter, setMemberFilter] = useState("");
  const [openModal, setOpenModal] = useState(false);
  const [editing, setEditing] = useState<TimeEntryRow | null>(null);
  const [decliningId, setDecliningId] = useState<string | null>(null);
  const [declineNote, setDeclineNote] = useState("");

  // Form state
  const [projectId, setProjectId] = useState(initial.projects[0]?.id ?? "");
  const [workDate, setWorkDate] = useState(todayIso());
  const [hours, setHours] = useState("2");
  const [billable, setBillable] = useState(true);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!openModal) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setOpenModal(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openModal]);

  const today = todayIso();

  const filtered = useMemo(() => {
    return initial.entries.filter((e) => {
      if (projectFilter && e.projectId !== projectFilter) return false;
      if (memberFilter && e.memberId !== memberFilter) return false;
      return true;
    });
  }, [initial.entries, projectFilter, memberFilter]);

  function openNewForDate(isoDate?: string) {
    setEditing(null);
    setProjectId(projectFilter || initial.projects[0]?.id || "");
    setWorkDate(isoDate ?? todayIso());
    setHours("2");
    setBillable(true);
    setNote("");
    setError(null);
    setOpenModal(true);
  }

  function openEdit(row: TimeEntryRow) {
    setEditing(row);
    setProjectId(row.projectId);
    setWorkDate(row.workDate);
    setHours(String(row.hours));
    setBillable(row.billable);
    setNote(row.note);
    setError(null);
    setOpenModal(true);
  }

  function navigateWeek(nextWeek: string, nextScope = scope) {
    const qs = new URLSearchParams();
    qs.set("week", nextWeek);
    if (initial.isLead) qs.set("scope", nextScope);
    router.push(`/timesheets?${qs.toString()}`);
  }

  async function saveEntry(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const numHours = Number(hours);
    if (!projectId) {
      setError("Pick a project first.");
      return;
    }
    if (!Number.isFinite(numHours) || numHours <= 0 || numHours > 24) {
      setError("Hours must be between 0.25 and 24.");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        projectId,
        workDate,
        hours: numHours,
        billable,
        note: note.trim(),
      };
      if (editing) {
        await api(`/erp/timesheets/${editing.id}`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
      } else {
        await api("/erp/timesheets", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      setOpenModal(false);
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Could not save time entry.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function decide(id: string, outcome: "approved" | "declined", reason?: string) {
    setError(null);
    setBusy(true);
    try {
      await api(`/erp/timesheets/${id}/decide`, {
        method: "POST",
        body: JSON.stringify({ outcome, note: reason?.trim() || null }),
      });
      setDecliningId(null);
      setDeclineNote("");
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Could not record decision.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function removeEntry(id: string) {
    setError(null);
    setBusy(true);
    try {
      await api(`/erp/timesheets/${id}/remove`, { method: "POST" });
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Could not delete entry.");
      }
    } finally {
      setBusy(false);
    }
  }

  const s = initial.summary;

  return (
    <div className={ui.page}>
      <PageHeader
        title="Timesheets"
        subtitle="Log billable and internal hours across projects, review weekly effort, and approve team submissions."
        actions={
          <>
            <Link href="/capacity" className={ui.secondaryButton}>
              Capacity &amp; leave
            </Link>
            <button
              type="button"
              className={ui.primaryButton}
              disabled={initial.projects.length === 0}
              onClick={() => openNewForDate()}
            >
              + Log time
            </button>
          </>
        }
      />

      <section className={ui.metrics} aria-label="Weekly time summary">
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Logged this week</span>
          <span className={ui.metricValue}>{formatHours(s.totalHours)}</span>
          <span className={ui.metricNote}>
            {formatShortDate(initial.weekStart)} – {formatShortDate(initial.weekEnd)}
          </span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Billable ratio</span>
          <span className={ui.metricValue}>{s.billablePct}%</span>
          <span className={ui.metricNote}>
            {formatHours(s.billableHours)} billable · {formatHours(s.nonBillableHours)} internal
          </span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Waiting review</span>
          <span className={`${ui.metricValue} ${s.pendingCount ? ui.warning : ""}`}>{s.pendingCount}</span>
          <span className={ui.metricNote}>In current week view</span>
        </div>
        {initial.isLead ? (
          <div className={ui.metric}>
            <span className={ui.metricLabel}>Approval queue</span>
            <span className={`${ui.metricValue} ${s.pendingApprovals ? ui.warning : ""}`}>
              {s.pendingApprovals}
            </span>
            <span className={ui.metricNote}>Across all weeks</span>
          </div>
        ) : (
          <div className={ui.metric}>
            <span className={ui.metricLabel}>Standard week</span>
            <span className={ui.metricValue}>{Math.round((s.totalHours / 40) * 100)}%</span>
            <span className={ui.metricNote}>Against 40h baseline</span>
          </div>
        )}
      </section>

      <div className={styles.toolbar}>
        <div className={styles.toolbarLeft}>
          <div className={styles.weekNav}>
            <button
              type="button"
              className={styles.segBtn}
              onClick={() => navigateWeek(shiftIsoDate(initial.weekStart, -7))}
            >
              ← Prev
            </button>
            <span className={styles.weekLabel}>
              {formatShortDate(initial.weekStart)} – {formatShortDate(initial.weekEnd)}
            </span>
            <button
              type="button"
              className={styles.segBtn}
              onClick={() => navigateWeek(shiftIsoDate(initial.weekStart, 7))}
            >
              Next →
            </button>
          </div>
          <button type="button" className={ui.secondaryButton} onClick={() => navigateWeek(todayIso())}>
            This week
          </button>
        </div>

        <div className={styles.toolbarRight}>
          {initial.isLead ? (
            <div className={styles.segToggle} role="group" aria-label="Scope">
              <button
                type="button"
                className={`${styles.segBtn} ${scope === "mine" ? styles.segActive : ""}`}
                onClick={() => navigateWeek(initial.weekStart, "mine")}
              >
                My time
              </button>
              <button
                type="button"
                className={`${styles.segBtn} ${scope === "all" ? styles.segActive : ""}`}
                onClick={() => navigateWeek(initial.weekStart, "all")}
              >
                Team
              </button>
            </div>
          ) : null}

          <select
            className={styles.inlineSelect}
            aria-label="Filter by project"
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
          >
            <option value="">All projects</option>
            {initial.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          {initial.isLead && scope === "all" && initial.members.length > 1 ? (
            <select
              className={styles.inlineSelect}
              aria-label="Filter by teammate"
              value={memberFilter}
              onChange={(e) => setMemberFilter(e.target.value)}
            >
              <option value="">All teammates</option>
              {initial.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          ) : null}
        </div>
      </div>

      {/* 7-day interactive weekly strip */}
      <section className={styles.dayStrip} aria-label="Daily hours">
        {initial.days.map((d) => {
          const hrs = s.dailyTotals[d] ?? 0;
          const pct = Math.min(100, Math.round((hrs / 8) * 100));
          return (
            <button
              key={d}
              type="button"
              className={`${styles.dayCell} ${d === today ? styles.dayCellToday : ""}`}
              onClick={() => openNewForDate(d)}
              title={`Log time for ${d}`}
            >
              <div className={styles.dayHead}>
                <span>{formatWeekdayLabel(d)}</span>
                <span>{d === today ? "Today" : "+"}</span>
              </div>
              <span className={styles.dayHours}>{formatHours(hrs)}</span>
              <div className={styles.dayBarTrack}>
                <div
                  className={`${styles.dayBarFill} ${hrs > 10 ? styles.dayBarOver : ""}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </button>
          );
        })}
      </section>

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      {/* Pending approval queue for leads / admins / owners */}
      {initial.isLead && initial.pendingQueue.length > 0 ? (
        <section className={ui.card} aria-labelledby="pending-approvals-heading">
          <div className={styles.sectionHead}>
            <div>
              <h2 id="pending-approvals-heading" className={ui.cardTitle}>
                Waiting for approval ({initial.pendingQueue.length})
              </h2>
              <p className={styles.sectionSub}>Approve billable and internal logs submitted by your team.</p>
            </div>
          </div>
          <div className={styles.itemList}>
            {initial.pendingQueue.map((row) => (
              <div key={row.id} className={styles.itemRow}>
                <div className={styles.itemLeft}>
                  <div className={styles.itemTitleRow}>
                    <strong>{row.memberName}</strong>
                    <span className={styles.money}>{formatHours(row.hours)}</span>
                    <span className={row.billable ? styles.badgeSuccess : styles.badge}>
                      {row.billable ? "Billable" : "Internal"}
                    </span>
                    <Link href={`/projects/${row.projectId}`} className={ui.textLink}>
                      {row.projectName}
                    </Link>
                  </div>
                  <span className={styles.mutedSmall}>
                    {formatShortDate(row.workDate)}
                    {row.taskTitle ? ` · Task: ${row.taskTitle}` : ""}
                    {row.milestoneTitle ? ` · Milestone: ${row.milestoneTitle}` : ""}
                    {row.note ? ` · ${row.note}` : ""}
                  </span>
                </div>
                <div className={styles.itemRight}>
                  {decliningId === row.id ? (
                    <>
                      <input
                        className={styles.inlineSelect}
                        placeholder="Reason (optional)"
                        value={declineNote}
                        onChange={(e) => setDeclineNote(e.target.value)}
                      />
                      <button
                        type="button"
                        className={styles.dangerBtn}
                        disabled={busy}
                        onClick={() => void decide(row.id, "declined", declineNote)}
                      >
                        Confirm decline
                      </button>
                      <button
                        type="button"
                        className={ui.secondaryButton}
                        onClick={() => {
                          setDecliningId(null);
                          setDeclineNote("");
                        }}
                      >
                        Cancel
                      </button>
                    </>
                  ) : row.canDecide ? (
                    <>
                      <button
                        type="button"
                        className={ui.primaryButton}
                        disabled={busy}
                        onClick={() => void decide(row.id, "approved")}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className={ui.secondaryButton}
                        disabled={busy}
                        onClick={() => setDecliningId(row.id)}
                      >
                        Decline
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Entries table */}
      <section className={`${ui.card} ${ui.tableCard}`} aria-labelledby="entries-heading">
        <div className={ui.cardHeader}>
          <h2 id="entries-heading" className={ui.cardTitle}>
            Time entries ({filtered.length})
          </h2>
        </div>

        {filtered.length === 0 ? (
          <div className={styles.emptyBox}>
            No hours logged in this week yet. Click any day above or <strong>+ Log time</strong> to record work.
          </div>
        ) : (
          <table className={ui.table}>
            <thead>
              <tr>
                <th scope="col">Date</th>
                {scope === "all" && initial.isLead ? <th scope="col">Teammate</th> : null}
                <th scope="col">Project &amp; work</th>
                <th scope="col">Hours</th>
                <th scope="col">Billing</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
                <tr key={row.id}>
                  <td data-label="Date">{formatShortDate(row.workDate)}</td>
                  {scope === "all" && initial.isLead ? (
                    <td data-label="Teammate">{row.memberName}</td>
                  ) : null}
                  <th scope="row" className={ui.rowTitle}>
                    <Link href={`/projects/${row.projectId}`}>{row.projectName}</Link>
                    <div className={styles.mutedSmall}>
                      {row.taskTitle ? `Task: ${row.taskTitle}` : ""}
                      {row.milestoneTitle ? `${row.taskTitle ? " · " : ""}Milestone: ${row.milestoneTitle}` : ""}
                      {row.note ? `${row.taskTitle || row.milestoneTitle ? " — " : ""}${row.note}` : ""}
                    </div>
                  </th>
                  <td data-label="Hours" className={styles.money}>
                    {formatHours(row.hours)}
                  </td>
                  <td data-label="Billing">
                    <span className={row.billable ? styles.badgeSuccess : styles.badge}>
                      {row.billable ? "Billable" : "Internal"}
                    </span>
                  </td>
                  <td data-label="Status">
                    <span className={approvalBadge(row.approval)}>{approvalLabel(row.approval)}</span>
                    {row.decisionNote ? <div className={styles.mutedSmall}>{row.decisionNote}</div> : null}
                  </td>
                  <td data-label="Actions">
                    <div className={styles.itemRight}>
                      {row.canEdit ? (
                        <>
                          <button
                            type="button"
                            className={ui.secondaryButton}
                            onClick={() => openEdit(row)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className={styles.dangerBtn}
                            disabled={busy}
                            onClick={() => void removeEntry(row.id)}
                          >
                            Delete
                          </button>
                        </>
                      ) : (
                        <span className={styles.mutedSmall}>Locked</span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {openModal ? (
        <div
          className={styles.backdrop}
          role="dialog"
          aria-modal="true"
          aria-label={editing ? "Edit time entry" : "Log time"}
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpenModal(false);
          }}
        >
          <div className={styles.modal}>
            <div className={styles.modalHead}>
              <h2 className={styles.modalTitle}>{editing ? "Edit time entry" : "Log time"}</h2>
              <button type="button" className={ui.secondaryButton} onClick={() => setOpenModal(false)}>
                Close
              </button>
            </div>
            <form className={styles.form} onSubmit={saveEntry}>
              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="ts-project">
                    Project *
                  </label>
                  <select
                    id="ts-project"
                    className={styles.select}
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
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
                  <label className={styles.label} htmlFor="ts-date">
                    Date *
                  </label>
                  <input
                    id="ts-date"
                    type="date"
                    className={styles.input}
                    value={workDate}
                    onChange={(e) => setWorkDate(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="ts-hours">
                    Hours (0.25 – 24) *
                  </label>
                  <input
                    id="ts-hours"
                    type="number"
                    step="0.25"
                    min="0.25"
                    max="24"
                    className={styles.input}
                    value={hours}
                    onChange={(e) => setHours(e.target.value)}
                    required
                  />
                </div>
                <div className={styles.field}>
                  <span className={styles.label}>Billing type</span>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 8, height: 38, fontSize: 13.5 }}>
                    <input
                      type="checkbox"
                      checked={billable}
                      onChange={(e) => setBillable(e.target.checked)}
                    />
                    Billable to client
                  </label>
                </div>
              </div>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="ts-note">
                  What did you work on?
                </label>
                <textarea
                  id="ts-note"
                  className={styles.textarea}
                  placeholder="API integration, bug fix, QA verification…"
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>

              {error ? <p className={styles.error}>{error}</p> : null}

              <div className={styles.formActions}>
                <button type="button" className={ui.secondaryButton} onClick={() => setOpenModal(false)}>
                  Cancel
                </button>
                <button type="submit" className={ui.primaryButton} disabled={busy}>
                  {busy ? "Saving…" : editing ? "Save changes" : "Log hours"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
