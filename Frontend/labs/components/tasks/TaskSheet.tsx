"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import styles from "./TaskSheet.module.css";

export type Status = "not_started" | "in_progress" | "done";
export type Priority = "low" | "normal" | "high" | "urgent";
export type Approval = "pending" | "approved" | "declined";
export type RefKind = "support" | "institution" | "project" | "milestone";

export type TaskRow = {
  id: string;
  /** Who it's assigned to. Only leads are told. */
  assigneeId?: string | null;
  assigneeName?: string;
  isMine: boolean;
  title: string;
  description: string;
  startDate: string;
  finishDate: string | null;
  status: Status;
  priority: Priority;
  approval: Approval;
  decidedByName: string | null;
  decidedAt: string | null;
  decisionNote?: string | null;
  projectId?: string | null;
  refKind?: RefKind | null;
  refId?: string | null;
  refLabel?: string | null;
  /** May I change this row? (It's mine, I added it, or I lead this person.) */
  canEdit: boolean;
  /** May I approve or decline it? (I'm this person's lead, or the owner.) */
  canDecide: boolean;
};

export type TeamPerson = {
  id: string;
  name: string;
  isLead: boolean;
  leadId: string | null;
  /** Me, or someone on a team I lead. */
  onMyTeam: boolean;
  /** Can I give this person tasks? */
  assignable: boolean;
};

export type ProjectOption = { id: string; name: string };

export type TaskSheetData = {
  tasks: TaskRow[];
  team: TeamPerson[];
  projects?: ProjectOption[];
  me: string;
  isLead: boolean;
  /** The console places people under leads here. Labs has teams on each project instead. */
  placements: boolean;
  /** The owner (or, with no owner on the team, any lead) puts people under leads. */
  canArrange: boolean;
  /** Tasks waiting for a lead to approve them. */
  waiting: number;
};

const APPROVAL_LABEL: Record<Approval, string> = {
  pending: "Waiting",
  approved: "Approved",
  declined: "Declined",
};

const STATUSES: { value: Status; label: string }[] = [
  { value: "not_started", label: "Not started" },
  { value: "in_progress", label: "In progress" },
  { value: "done", label: "Done" },
];

const PRIORITIES: { value: Priority; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "normal", label: "Normal" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

const PRIORITY_LABEL: Record<Priority, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
};

type Draft = {
  assigneeId?: string | null;
  title: string;
  description: string;
  startDate: string;
  finishDate: string | null;
  status: Status;
  priority: Priority;
  projectId: string | null;
  refKind?: RefKind | null;
  refId?: string | null;
  refLabel?: string | null;
};

type QuickView = "all" | "mine" | "overdue" | "soon" | "waiting";
type ViewMode = "sheet" | "board";

const todayIso = () => new Date().toISOString().slice(0, 10);

function daysDiffFromToday(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  const target = Date.UTC(y, (m || 1) - 1, d || 1);
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((target - todayUtc) / 86_400_000);
}

function deadlineMeta(task: Pick<TaskRow, "finishDate" | "status">): {
  kind: "overdue" | "today" | "soon" | null;
  label: string;
} {
  if (!task.finishDate || task.status === "done") return { kind: null, label: "" };
  const diff = daysDiffFromToday(task.finishDate);
  if (diff < 0) return { kind: "overdue", label: `Overdue · ${Math.abs(diff)}d` };
  if (diff === 0) return { kind: "today", label: "Due today" };
  if (diff <= 7) return { kind: "soon", label: `Due in ${diff}d` };
  return { kind: null, label: "" };
}

function refHref(task: Pick<TaskRow, "projectId" | "refKind" | "refId">): string | null {
  if (task.refKind === "support" && task.refId) return `/support/${encodeURIComponent(task.refId)}`;
  if (task.refKind === "institution" && task.refId) return `/institutions/${encodeURIComponent(task.refId)}`;
  if (task.projectId) return `/projects/${encodeURIComponent(task.projectId)}`;
  return null;
}

function toBody(d: Draft) {
  return {
    title: d.title,
    description: d.description,
    startDate: d.startDate,
    finishDate: d.finishDate || null,
    status: d.status,
    priority: d.priority,
    assigneeId: d.assigneeId,
    projectId: d.projectId || null,
    refKind: d.refKind || null,
    refId: d.refId || null,
    refLabel: d.refLabel || null,
  };
}

function useSave(onStatus?: (state: "saving" | "saved") => void) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = useCallback(
    async (call: () => Promise<unknown>) => {
      setBusy(true);
      setError(null);
      onStatus?.("saving");
      try {
        await call();
        router.refresh();
        onStatus?.("saved");
        return true;
      } catch (err) {
        if (!redirectForAuthError(err)) setError(err instanceof Error ? err.message : "That didn't save. Try again.");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [onStatus, router],
  );
  return { save, busy, error };
}

function ApprovalCell({
  task,
  busy,
  onDecide,
}: {
  task: TaskRow;
  busy: boolean;
  onDecide: (outcome: "approved" | "declined", note?: string) => Promise<boolean>;
}) {
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState("");

  return (
    <div>
      <span className={`${styles.approval} ${styles[`approval_${task.approval}`]}`}>
        {APPROVAL_LABEL[task.approval]}
      </span>
      {task.decidedByName && task.approval !== "pending" ? (
        <span className={styles.decidedBy}>by {task.decidedByName}</span>
      ) : null}
      {task.decisionNote ? <p className={styles.decisionNote}>{task.decisionNote}</p> : null}
      {task.canDecide && task.approval !== "approved" ? (
        declining ? (
          <div className={styles.declineBox}>
            <input
              type="text"
              className={styles.declineInput}
              placeholder="Reason for declining (optional)"
              maxLength={400}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              autoFocus
            />
            <div className={styles.decide}>
              <button
                type="button"
                className={styles.decline}
                disabled={busy}
                onClick={async () => {
                  if (await onDecide("declined", note.trim() || undefined)) {
                    setDeclining(false);
                    setNote("");
                  }
                }}
              >
                Confirm decline
              </button>
              <button
                type="button"
                className={styles.ghostBtn}
                disabled={busy}
                onClick={() => {
                  setDeclining(false);
                  setNote("");
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <span className={styles.decide}>
            <button type="button" className={styles.approve} disabled={busy} onClick={() => void onDecide("approved")}>
              Approve
            </button>
            {task.approval === "pending" ? (
              <button type="button" className={styles.decline} disabled={busy} onClick={() => setDeclining(true)}>
                Decline
              </button>
            ) : null}
          </span>
        )
      ) : null}
    </div>
  );
}

function moveVerticalCell(row: number, col: string, delta: number) {
  const target = document.querySelector<HTMLElement>(
    `[data-sheet-row="${row + delta}"][data-sheet-col="${col}"]`,
  );
  if (target) target.focus();
}

function Row({
  task,
  n,
  data,
  projectNames,
  colLetters,
  onFocusCell,
  onEditDrawer,
  onLogTime,
  onStatusChange,
}: {
  task: TaskRow;
  n: number;
  data: TaskSheetData;
  projectNames: Map<string, string>;
  colLetters: Record<string, string>;
  onFocusCell: (ref: string, value: string) => void;
  onEditDrawer: (task: TaskRow) => void;
  onLogTime?: (task: TaskRow) => void;
  onStatusChange: (state: "saving" | "saved") => void;
}) {
  const editable = task.canEdit;
  const assignable = data.team.filter((m) => m.assignable);
  const onTeam = data.team.some((m) => m.id === task.assigneeId);
  const canReassign = data.isLead && editable && (!onTeam || assignable.some((m) => m.id === task.assigneeId));
  const hasProjects = (data.projects?.length ?? 0) > 0;

  // Store only active local edits so blur-saves never remount the row or drop cursor focus.
  const [edits, setEdits] = useState<Partial<Draft>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { save, busy, error } = useSave(onStatusChange);

  const serverDraft: Draft = {
    assigneeId: task.assigneeId,
    title: task.title,
    description: task.description,
    startDate: task.startDate,
    finishDate: task.finishDate,
    status: task.status,
    priority: task.priority ?? "normal",
    projectId: task.projectId ?? null,
    refKind: task.refKind ?? null,
    refId: task.refId ?? null,
    refLabel: task.refLabel ?? null,
  };
  const draft: Draft = { ...serverDraft, ...edits };
  const dirty = Object.keys(edits).length > 0;

  async function commit(nextDraft = draft) {
    if (!nextDraft.title.trim() || !nextDraft.startDate) return;
    const same =
      nextDraft.title === serverDraft.title &&
      nextDraft.description === serverDraft.description &&
      nextDraft.startDate === serverDraft.startDate &&
      nextDraft.finishDate === serverDraft.finishDate &&
      nextDraft.status === serverDraft.status &&
      nextDraft.priority === serverDraft.priority &&
      nextDraft.assigneeId === serverDraft.assigneeId &&
      nextDraft.projectId === serverDraft.projectId;
    if (same) {
      setEdits({});
      return;
    }
    if (await save(() => api(`/tasks/${task.id}`, { body: toBody(nextDraft) }))) {
      setEdits({});
    }
  }

  function set<K extends keyof Draft>(key: K, value: Draft[K], immediate = false) {
    const nextEdits = { ...edits, [key]: value };
    setEdits(nextEdits);
    if (immediate) {
      void commit({ ...serverDraft, ...nextEdits });
    }
  }

  const label = (what: string) => `${what}, row ${n}`;
  const due = deadlineMeta(draft);
  const href = refHref(task);
  const chipLabel =
    task.refLabel || (task.projectId ? projectNames.get(task.projectId) ?? task.projectId : null);

  return (
    <tr className={`${dirty ? styles.dirty : ""} ${draft.status === "done" ? styles.done : ""}`} aria-busy={busy}>
      <th scope="row">
        <div className={styles.numCell}>
          <span className={styles.num}>{n}</span>
          {editable ? (
            <button
              type="button"
              className={draft.status === "done" ? styles.checkBtnDone : styles.checkBtn}
              aria-label={draft.status === "done" ? `Reopen ${task.title}` : `Mark ${task.title} done`}
              title={draft.status === "done" ? "Reopen" : "Mark done"}
              disabled={busy}
              onClick={() => set("status", draft.status === "done" ? "in_progress" : "done", true)}
            >
              ✓
            </button>
          ) : null}
        </div>
      </th>
      {data.isLead ? (
        <td>
          {canReassign ? (
            <select
              className={styles.cell}
              aria-label={label("Assigned to")}
              data-sheet-row={n}
              data-sheet-col="assignee"
              value={draft.assigneeId ?? ""}
              onFocus={() => onFocusCell(`${colLetters.assignee}${n}`, task.assigneeName ?? "")}
              onChange={(e) => set("assigneeId", e.target.value, true)}
            >
              {!onTeam ? <option value={draft.assigneeId ?? ""}>{task.assigneeName} (left)</option> : null}
              {assignable.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          ) : (
            <span className={styles.static}>{task.assigneeName}</span>
          )}
        </td>
      ) : null}
      <td>
        <input
          className={styles.cell}
          aria-label={label("Task")}
          data-sheet-row={n}
          data-sheet-col="title"
          value={draft.title}
          maxLength={200}
          readOnly={!editable}
          onFocus={() => onFocusCell(`${colLetters.title}${n}`, draft.title)}
          onChange={(e) => {
            set("title", e.target.value);
            onFocusCell(`${colLetters.title}${n}`, e.target.value);
          }}
          onBlur={() => void commit()}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void commit();
              moveVerticalCell(n, "title", 1);
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              moveVerticalCell(n, "title", 1);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              moveVerticalCell(n, "title", -1);
            }
          }}
        />
        {task.isMine && !data.isLead || (chipLabel && href) ? (
          <div className={styles.titleMeta}>
            {task.isMine && !data.isLead ? <span className={styles.mine}>Yours</span> : null}
            {chipLabel && href ? (
              <Link href={href} className={styles.refChip} title={chipLabel}>
                {chipLabel}
              </Link>
            ) : null}
          </div>
        ) : null}
      </td>
      <td>
        <select
          className={`${styles.cell} ${styles[`pri_${draft.priority}`]}`}
          aria-label={label("Priority")}
          data-sheet-row={n}
          data-sheet-col="priority"
          value={draft.priority}
          disabled={!editable}
          onFocus={() => onFocusCell(`${colLetters.priority}${n}`, PRIORITY_LABEL[draft.priority])}
          onChange={(e) => set("priority", e.target.value as Priority, true)}
        >
          {PRIORITIES.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      </td>
      {hasProjects ? (
        <td>
          <select
            className={styles.cell}
            aria-label={label("Project")}
            data-sheet-row={n}
            data-sheet-col="project"
            value={draft.projectId ?? ""}
            disabled={!editable}
            onFocus={() =>
              onFocusCell(
                `${colLetters.project}${n}`,
                draft.projectId ? projectNames.get(draft.projectId) ?? draft.projectId : "General",
              )
            }
            onChange={(e) => set("projectId", e.target.value || null, true)}
          >
            <option value="">General</option>
            {(data.projects ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </td>
      ) : null}
      <td style={{ padding: "4px 6px" }}>
        <ApprovalCell
          task={task}
          busy={busy}
          onDecide={(outcome, note) => save(() => api(`/tasks/${task.id}/decision`, { body: { outcome, note } }))}
        />
      </td>
      <td>
        <textarea
          className={`${styles.cell} ${styles.text}`}
          aria-label={label("Description")}
          data-sheet-row={n}
          data-sheet-col="description"
          value={draft.description}
          maxLength={2000}
          rows={1}
          readOnly={!editable}
          onFocus={() => onFocusCell(`${colLetters.description}${n}`, draft.description)}
          onChange={(e) => {
            set("description", e.target.value);
            onFocusCell(`${colLetters.description}${n}`, e.target.value);
          }}
          onBlur={() => void commit()}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void commit();
              moveVerticalCell(n, "description", 1);
            }
          }}
        />
      </td>
      <td>
        <input
          type="date"
          className={styles.cell}
          aria-label={label("Start date")}
          data-sheet-row={n}
          data-sheet-col="start"
          value={draft.startDate}
          readOnly={!editable}
          onFocus={() => onFocusCell(`${colLetters.start}${n}`, draft.startDate)}
          onChange={(e) => set("startDate", e.target.value)}
          onBlur={() => void commit()}
        />
      </td>
      <td className={due.kind === "overdue" ? styles.cellOverdue : ""}>
        <input
          type="date"
          className={styles.cell}
          aria-label={label("Finish date")}
          data-sheet-row={n}
          data-sheet-col="finish"
          value={draft.finishDate ?? ""}
          min={draft.startDate}
          readOnly={!editable}
          onFocus={() => onFocusCell(`${colLetters.finish}${n}`, draft.finishDate ?? "No deadline")}
          onChange={(e) => set("finishDate", e.target.value || null)}
          onBlur={() => void commit()}
        />
        {due.kind ? (
          <span
            className={`${styles.dueBadge} ${
              due.kind === "overdue" ? styles.dueOverdue : due.kind === "today" ? styles.dueToday : styles.dueSoon
            }`}
          >
            {due.label}
          </span>
        ) : null}
      </td>
      <td
        className={
          draft.status === "done"
            ? styles.cellDone
            : draft.status === "in_progress"
              ? styles.cellInProgress
              : ""
        }
      >
        <select
          className={`${styles.cell} ${styles[draft.status]}`}
          aria-label={label("Status")}
          data-sheet-row={n}
          data-sheet-col="status"
          value={draft.status}
          disabled={!editable}
          onFocus={() =>
            onFocusCell(
              `${colLetters.status}${n}`,
              STATUSES.find((s) => s.value === draft.status)?.label ?? draft.status,
            )
          }
          onChange={(e) => set("status", e.target.value as Status, true)}
        >
          {STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </td>
      <td className={styles.actions}>
        {editable ? (
          confirmDelete ? (
            <span className={styles.confirmDelete}>
              <button
                type="button"
                className={styles.decline}
                disabled={busy}
                onClick={() => void save(() => api(`/tasks/${task.id}/remove`, { method: "POST" }))}
              >
                Delete
              </button>
              <button type="button" className={styles.ghostBtn} onClick={() => setConfirmDelete(false)}>
                No
              </button>
            </span>
          ) : (
            <span className={styles.rowBtns}>
              {onLogTime && (task.projectId || (data.projects && data.projects.length > 0)) ? (
                <button
                  type="button"
                  className={styles.iconMiniBtn}
                  aria-label={label("Log time")}
                  title="Log time"
                  onClick={() => onLogTime(task)}
                >
                  ⏱
                </button>
              ) : null}
              <button
                type="button"
                className={styles.iconMiniBtn}
                aria-label={label("Open details")}
                title="Edit details"
                onClick={() => onEditDrawer(task)}
              >
                ✎
              </button>
              <button
                type="button"
                className={styles.remove}
                aria-label={label("Delete task")}
                title="Delete"
                disabled={busy}
                onClick={() => setConfirmDelete(true)}
              >
                ×
              </button>
            </span>
          )
        ) : onLogTime && (task.projectId || (data.projects && data.projects.length > 0)) ? (
          <span className={styles.rowBtns}>
            <button
              type="button"
              className={styles.iconMiniBtn}
              aria-label={label("Log time")}
              title="Log time"
              onClick={() => onLogTime(task)}
            >
              ⏱
            </button>
          </span>
        ) : null}
        {error ? (
          <span className={styles.error} role="alert">
            {error}
          </span>
        ) : null}
      </td>
    </tr>
  );
}

function TaskCard({
  task,
  data,
  projectNames,
  onEditDrawer,
  onLogTime,
  onStatusChange,
}: {
  task: TaskRow;
  data: TaskSheetData;
  projectNames: Map<string, string>;
  onEditDrawer: (task: TaskRow) => void;
  onLogTime?: (task: TaskRow) => void;
  onStatusChange: (state: "saving" | "saved") => void;
}) {
  const { save, busy, error } = useSave(onStatusChange);
  const due = deadlineMeta(task);
  const href = refHref(task);
  const chipLabel =
    task.refLabel || (task.projectId ? projectNames.get(task.projectId) ?? task.projectId : null);

  function quickMove(nextStatus: Status) {
    void save(() =>
      api(`/tasks/${task.id}`, {
        body: toBody({
          assigneeId: task.assigneeId,
          title: task.title,
          description: task.description,
          startDate: task.startDate,
          finishDate: task.finishDate,
          status: nextStatus,
          priority: task.priority ?? "normal",
          projectId: task.projectId ?? null,
          refKind: task.refKind ?? null,
          refId: task.refId ?? null,
          refLabel: task.refLabel ?? null,
        }),
      }),
    );
  }

  return (
    <article className={`${styles.taskCard} ${task.status === "done" ? styles.done : ""}`}>
      <div className={styles.taskCardTop}>
        <div className={styles.taskCardHead}>
          {task.canEdit ? (
            <button
              type="button"
              className={task.status === "done" ? styles.checkBtnDone : styles.checkBtn}
              aria-label={task.status === "done" ? `Reopen ${task.title}` : `Mark ${task.title} done`}
              disabled={busy}
              onClick={() => quickMove(task.status === "done" ? "in_progress" : "done")}
            >
              ✓
            </button>
          ) : null}
          <div>
            <h3 className={styles.taskCardTitle}>{task.title}</h3>
            {task.description ? <p className={styles.taskCardDesc}>{task.description}</p> : null}
          </div>
        </div>
        <span className={styles.rowBtns}>
          {onLogTime && (task.projectId || (data.projects && data.projects.length > 0)) ? (
            <button
              type="button"
              className={styles.iconMiniBtn}
              aria-label={`Log time on ${task.title}`}
              title="Log time"
              onClick={() => onLogTime(task)}
            >
              ⏱
            </button>
          ) : null}
          {task.canEdit ? (
            <button
              type="button"
              className={styles.iconMiniBtn}
              aria-label={`Edit ${task.title}`}
              onClick={() => onEditDrawer(task)}
            >
              ✎
            </button>
          ) : null}
        </span>
      </div>

      <div className={styles.taskCardMeta}>
        <span className={`${styles.priBadge} ${styles[`priBadge_${task.priority ?? "normal"}`]}`}>
          {PRIORITY_LABEL[task.priority ?? "normal"]}
        </span>
        {data.isLead && task.assigneeName ? <span className={styles.mine}>{task.assigneeName}</span> : null}
        {!data.isLead && task.isMine ? <span className={styles.mine}>Yours</span> : null}
        {chipLabel && href ? (
          <Link href={href} className={styles.refChip}>
            {chipLabel}
          </Link>
        ) : null}
        {due.kind ? (
          <span
            className={`${styles.dueBadge} ${
              due.kind === "overdue" ? styles.dueOverdue : due.kind === "today" ? styles.dueToday : styles.dueSoon
            }`}
            style={{ margin: 0 }}
          >
            {due.label}
          </span>
        ) : null}
      </div>

      <ApprovalCell
        task={task}
        busy={busy}
        onDecide={(outcome, note) => save(() => api(`/tasks/${task.id}/decision`, { body: { outcome, note } }))}
      />

      <div className={styles.taskCardFoot}>
        <span className={styles.taskCardDates}>
          {task.startDate}
          {task.finishDate ? ` → ${task.finishDate}` : ""}
        </span>
        {task.canEdit ? (
          <div className={styles.rowBtns}>
            {task.status === "not_started" ? (
              <button type="button" className={styles.ghostBtn} disabled={busy} onClick={() => quickMove("in_progress")}>
                Start
              </button>
            ) : null}
            {task.status !== "done" ? (
              <button type="button" className={styles.approve} disabled={busy} onClick={() => quickMove("done")}>
                Mark done
              </button>
            ) : (
              <button type="button" className={styles.ghostBtn} disabled={busy} onClick={() => quickMove("in_progress")}>
                Reopen
              </button>
            )}
          </div>
        ) : null}
      </div>
      {error ? (
        <span className={styles.error} role="alert">
          {error}
        </span>
      ) : null}
    </article>
  );
}

function NewRow({
  data,
  n,
  defaultProjectId,
  onStatusChange,
}: {
  data: TaskSheetData;
  n: number;
  defaultProjectId: string | null;
  onStatusChange: (state: "saving" | "saved") => void;
}) {
  const hasProjects = (data.projects?.length ?? 0) > 0;
  const blank: Draft = {
    assigneeId: data.me,
    title: "",
    description: "",
    startDate: todayIso(),
    finishDate: null,
    status: "not_started",
    priority: "normal",
    projectId: defaultProjectId,
  };
  const [draft, setDraft] = useState<Draft>(blank);
  const { save, busy, error } = useSave(onStatusChange);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft.title.trim()) return;
    if (await save(() => api("/tasks", { body: toBody(draft) }))) {
      setDraft({ ...blank, assigneeId: draft.assigneeId, projectId: draft.projectId });
    }
  }

  return (
    <tr className={styles.newRow}>
      <th scope="row" className={styles.num}>
        {n}
      </th>
      {data.isLead ? (
        <td>
          <select
            className={styles.cell}
            aria-label="Assign the new task to"
            value={draft.assigneeId ?? data.me}
            onChange={(e) => setDraft({ ...draft, assigneeId: e.target.value })}
            form="new-task"
          >
            {data.team
              .filter((m) => m.assignable)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </select>
        </td>
      ) : null}
      <td>
        <form id="new-task" onSubmit={submit} />
        <input
          className={styles.cell}
          form="new-task"
          aria-label="New task"
          placeholder="Quick-add a task…"
          maxLength={200}
          value={draft.title}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
        />
      </td>
      <td>
        <select
          className={`${styles.cell} ${styles[`pri_${draft.priority}`]}`}
          form="new-task"
          aria-label="Priority of the new task"
          value={draft.priority}
          onChange={(e) => setDraft({ ...draft, priority: e.target.value as Priority })}
        >
          {PRIORITIES.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      </td>
      {hasProjects ? (
        <td>
          <select
            className={styles.cell}
            form="new-task"
            aria-label="Project for the new task"
            value={draft.projectId ?? ""}
            onChange={(e) => setDraft({ ...draft, projectId: e.target.value || null })}
          >
            <option value="">General</option>
            {(data.projects ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </td>
      ) : null}
      <td>
        <span className={styles.decidedBy}>{data.isLead ? "Auto-approved" : "Lead approves"}</span>
      </td>
      <td>
        <textarea
          className={`${styles.cell} ${styles.text}`}
          form="new-task"
          aria-label="Description of the new task"
          placeholder="Description"
          rows={1}
          maxLength={2000}
          value={draft.description}
          onChange={(e) => setDraft({ ...draft, description: e.target.value })}
        />
      </td>
      <td>
        <input
          type="date"
          className={styles.cell}
          form="new-task"
          aria-label="Start date of the new task"
          required
          value={draft.startDate}
          onChange={(e) => setDraft({ ...draft, startDate: e.target.value })}
        />
      </td>
      <td>
        <input
          type="date"
          className={styles.cell}
          form="new-task"
          aria-label="Finish date of the new task"
          min={draft.startDate}
          value={draft.finishDate ?? ""}
          onChange={(e) => setDraft({ ...draft, finishDate: e.target.value || null })}
        />
      </td>
      <td>
        <select
          className={styles.cell}
          form="new-task"
          aria-label="Status of the new task"
          value={draft.status}
          onChange={(e) => setDraft({ ...draft, status: e.target.value as Status })}
        >
          {STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </td>
      <td className={styles.actions}>
        <button type="submit" form="new-task" className={styles.add} disabled={busy || !draft.title.trim()}>
          {busy ? "…" : "Add"}
        </button>
        {error ? (
          <span className={styles.error} role="alert">
            {error}
          </span>
        ) : null}
      </td>
    </tr>
  );
}

function TaskDrawer({
  data,
  editing,
  initialDraft,
  onClose,
  onStatusChange,
}: {
  data: TaskSheetData;
  editing: TaskRow | null;
  initialDraft: Draft;
  onClose: () => void;
  onStatusChange: (state: "saving" | "saved") => void;
}) {
  const [draft, setDraft] = useState<Draft>(initialDraft);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { save, busy, error } = useSave(onStatusChange);
  const hasProjects = (data.projects?.length ?? 0) > 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!draft.title.trim() || !draft.startDate) return;
    const ok = editing
      ? await save(() => api(`/tasks/${editing.id}`, { body: toBody(draft) }))
      : await save(() => api("/tasks", { body: toBody(draft) }));
    if (ok) onClose();
  }

  return (
    <div
      className={styles.drawerBackdrop}
      role="dialog"
      aria-modal="true"
      aria-label={editing ? "Edit task" : "New task"}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form className={styles.drawer} onSubmit={submit}>
        <div className={styles.drawerHead}>
          <h2 className={styles.drawerTitle}>{editing ? "Edit task" : "New task"}</h2>
          <button type="button" className={styles.ghostBtn} onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className={styles.drawerBody}>
          {draft.refLabel ? (
            <div className={styles.titleMeta} style={{ padding: 0, margin: 0 }}>
              <span className={styles.refChip}>Linked: {draft.refLabel}</span>
            </div>
          ) : null}

          <label className={styles.field}>
            <span>Task title</span>
            <input
              type="text"
              required
              maxLength={200}
              placeholder="What needs to get done?"
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              autoFocus
            />
          </label>

          <div className={styles.fieldGrid}>
            <label className={styles.field}>
              <span>Priority</span>
              <select
                value={draft.priority}
                onChange={(e) => setDraft({ ...draft, priority: e.target.value as Priority })}
              >
                {PRIORITIES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.field}>
              <span>Status</span>
              <select
                value={draft.status}
                onChange={(e) => setDraft({ ...draft, status: e.target.value as Status })}
              >
                {STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {data.isLead ? (
            <label className={styles.field}>
              <span>Assigned to</span>
              <select
                value={draft.assigneeId ?? data.me}
                onChange={(e) => setDraft({ ...draft, assigneeId: e.target.value })}
              >
                {data.team
                  .filter((m) => m.assignable)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
              </select>
            </label>
          ) : null}

          {hasProjects ? (
            <label className={styles.field}>
              <span>Project</span>
              <select
                value={draft.projectId ?? ""}
                onChange={(e) => setDraft({ ...draft, projectId: e.target.value || null })}
              >
                <option value="">General (no project)</option>
                {(data.projects ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <div className={styles.fieldGrid}>
            <label className={styles.field}>
              <span>Start date</span>
              <input
                type="date"
                required
                value={draft.startDate}
                onChange={(e) => setDraft({ ...draft, startDate: e.target.value })}
              />
            </label>

            <label className={styles.field}>
              <span>Finish date</span>
              <input
                type="date"
                min={draft.startDate}
                value={draft.finishDate ?? ""}
                onChange={(e) => setDraft({ ...draft, finishDate: e.target.value || null })}
              />
            </label>
          </div>

          <label className={styles.field}>
            <span>Description</span>
            <textarea
              maxLength={2000}
              placeholder="Add context, links, or acceptance criteria…"
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
            />
          </label>

          {editing?.decisionNote ? (
            <p className={styles.decisionNote}>Review note: {editing.decisionNote}</p>
          ) : null}

          {error ? (
            <span className={styles.error} role="alert">
              {error}
            </span>
          ) : null}
        </div>

        <div className={styles.drawerFoot}>
          <div>
            {editing && editing.canEdit ? (
              confirmDelete ? (
                <span className={styles.confirmDelete}>
                  <button
                    type="button"
                    className={styles.decline}
                    disabled={busy}
                    onClick={async () => {
                      if (await save(() => api(`/tasks/${editing.id}/remove`, { method: "POST" }))) onClose();
                    }}
                  >
                    Confirm delete
                  </button>
                  <button type="button" className={styles.ghostBtn} onClick={() => setConfirmDelete(false)}>
                    Cancel
                  </button>
                </span>
              ) : (
                <button type="button" className={styles.decline} onClick={() => setConfirmDelete(true)}>
                  Delete
                </button>
              )
            ) : (
              <span className={styles.decidedBy}>
                {data.isLead ? "Approved when added" : "Waits for your lead's approval"}
              </span>
            )}
          </div>
          <div className={styles.drawerFootBtns}>
            <button type="button" className={styles.ghostBtn} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={styles.add} disabled={busy || !draft.title.trim()}>
              {busy ? "Saving…" : editing ? "Save changes" : "Add task"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

/**
 * Unified task workspace across Legend Labs, SPSEMS Console, and future consoles:
 * - Quick-add & edit slide-over drawer (+ keyboard shortcut `N` and URL deep-link prefill)
 * - Sheet view (inline editing with zero focus loss + save indicator), Kanban Board view, and Mobile Cards
 * - Priority, Overdue/Due-soon badges, Decline with reason, Bulk Approve, Project/Ticket links & CSV export
 */
export function TaskSheet({ data }: { data: TaskSheetData }) {
  const searchParams = useSearchParams();
  const initialProject = searchParams.get("project") ?? "";
  const initialOpenNew = searchParams.get("new") === "1";
  const initialRefKind = searchParams.get("refKind") as RefKind | null;
  const initialRefId = searchParams.get("refId");
  const initialRefLabel = searchParams.get("refLabel");
  const initialTitle = searchParams.get("title") ?? "";

  const [quickView, setQuickView] = useState<QuickView>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("sheet");
  const [member, setMember] = useState("");
  const [project, setProject] = useState(initialProject);
  const [priority, setPriority] = useState("");
  const [status, setStatus] = useState("");
  const [approval, setApproval] = useState("");
  const [query, setQuery] = useState("");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const saveTimer = useRef<number | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(initialOpenNew);
  const [editingTask, setEditingTask] = useState<TaskRow | null>(null);
  const [timeTask, setTimeTask] = useState<TaskRow | null>(null);
  const [activeCell, setActiveCell] = useState<{ ref: string; value: string } | null>(null);
  const [drawerDraft, setDrawerDraft] = useState<Draft>(() => ({
    assigneeId: data.me,
    title: initialTitle,
    description: "",
    startDate: todayIso(),
    finishDate: null,
    status: "not_started",
    priority: "normal",
    projectId: initialProject || null,
    refKind: initialRefKind,
    refId: initialRefId,
    refLabel: initialRefLabel,
  }));

  const handleStatusChange = useCallback((state: "saving" | "saved") => {
    setSaveState(state);
    if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    if (state === "saved") {
      saveTimer.current = window.setTimeout(() => setSaveState("idle"), 2200);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    };
  }, []);

  // Re-sync URL deep links (?new=1, ?project=...) when triggered while already on /tasks (e.g. mobile + button).
  useEffect(() => {
    const id = window.setTimeout(() => {
      if (initialProject) setProject(initialProject);
      if (initialOpenNew) {
        setEditingTask(null);
        setDrawerDraft({
          assigneeId: data.me,
          title: initialTitle,
          description: "",
          startDate: todayIso(),
          finishDate: null,
          status: "not_started",
          priority: "normal",
          projectId: initialProject || null,
          refKind: initialRefKind,
          refId: initialRefId,
          refLabel: initialRefLabel,
        });
        setDrawerOpen(true);
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, [data.me, initialOpenNew, initialProject, initialRefId, initialRefKind, initialRefLabel, initialTitle]);

  const openNewDrawer = useCallback(() => {
    setEditingTask(null);
    setDrawerDraft({
      assigneeId: data.me,
      title: "",
      description: "",
      startDate: todayIso(),
      finishDate: null,
      status: "not_started",
      priority: "normal",
      projectId: project || null,
      refKind: null,
      refId: null,
      refLabel: null,
    });
    setDrawerOpen(true);
  }, [data.me, project]);

  const openEditDrawer = useCallback((task: TaskRow) => {
    setEditingTask(task);
    setDrawerDraft({
      assigneeId: task.assigneeId ?? data.me,
      title: task.title,
      description: task.description,
      startDate: task.startDate,
      finishDate: task.finishDate,
      status: task.status,
      priority: task.priority ?? "normal",
      projectId: task.projectId ?? null,
      refKind: task.refKind ?? null,
      refId: task.refId ?? null,
      refLabel: task.refLabel ?? null,
    });
    setDrawerOpen(true);
  }, [data.me]);

  // Press `N` outside inputs to open the New Task drawer quickly.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (drawerOpen || e.metaKey || e.ctrlKey || e.altKey || e.key.toLowerCase() !== "n") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      e.preventDefault();
      openNewDrawer();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen, openNewDrawer]);

  const { save: bulkSave, busy: bulkBusy, error: bulkError } = useSave(handleStatusChange);

  const projectNames = useMemo(
    () => new Map((data.projects ?? []).map((p) => [p.id, p.name])),
    [data.projects],
  );
  const hasProjects = (data.projects?.length ?? 0) > 0;

  const counts = useMemo(() => {
    let mine = 0;
    let overdue = 0;
    let soon = 0;
    let waiting = 0;
    for (const t of data.tasks) {
      if (t.isMine && t.status !== "done") mine++;
      const d = deadlineMeta(t);
      if (d.kind === "overdue") overdue++;
      if (d.kind === "today" || d.kind === "soon") soon++;
      if (t.approval === "pending") waiting++;
    }
    return { all: data.tasks.length, mine, overdue, soon, waiting };
  }, [data.tasks]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const myTeam = new Set(data.team.filter((m) => m.onMyTeam).map((m) => m.id));
    const isFor = (t: TaskRow) =>
      member === data.me ? t.isMine : member === "team" ? myTeam.has(t.assigneeId ?? "") : t.assigneeId === member;
    return data.tasks.filter((t) => {
      if (quickView === "mine" && (!t.isMine || t.status === "done")) return false;
      if (quickView === "overdue" && deadlineMeta(t).kind !== "overdue") return false;
      if (quickView === "soon") {
        const k = deadlineMeta(t).kind;
        if (k !== "today" && k !== "soon") return false;
      }
      if (quickView === "waiting" && t.approval !== "pending") return false;
      if (member && !isFor(t)) return false;
      if (project && t.projectId !== project) return false;
      if (priority && (t.priority ?? "normal") !== priority) return false;
      if (status && t.status !== status) return false;
      if (approval && t.approval !== approval) return false;
      if (
        q &&
        !t.title.toLowerCase().includes(q) &&
        !t.description.toLowerCase().includes(q) &&
        !(t.refLabel ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [data.tasks, data.team, data.me, quickView, member, project, priority, status, approval, query]);

  const download = `/api/tasks/download?${new URLSearchParams({
    ...(member ? { member } : {}),
    ...(project ? { project } : {}),
    ...(priority ? { priority } : {}),
    ...(status ? { status } : {}),
    ...(approval ? { approval } : {}),
    ...(query.trim() ? { q: query.trim() } : {}),
  })}`;
  const doneCount = rows.filter((t) => t.status === "done").length;
  const completionPct = rows.length > 0 ? Math.round((doneCount / rows.length) * 100) : 0;

  const colDefs = useMemo(() => {
    const keys: { key: string; label: string; width?: number }[] = [];
    if (data.isLead) keys.push({ key: "assignee", label: "Assigned to", width: 136 });
    keys.push({ key: "title", label: "Task", width: 220 });
    keys.push({ key: "priority", label: "Priority", width: 92 });
    if (hasProjects) keys.push({ key: "project", label: "Project", width: 132 });
    keys.push({ key: "approval", label: "Approval", width: 154 });
    keys.push({ key: "description", label: "Description" });
    keys.push({ key: "start", label: "Start", width: 120 });
    keys.push({ key: "finish", label: "Finish", width: 126 });
    keys.push({ key: "status", label: "Status", width: 118 });
    keys.push({ key: "actions", label: "Actions", width: 92 });
    return keys.map((c, idx) => ({ ...c, letter: String.fromCharCode(65 + idx) }));
  }, [data.isLead, hasProjects]);

  const colLetters = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of colDefs) map[c.key] = c.letter;
    return map;
  }, [colDefs]);

  const handleFocusCell = useCallback((ref: string, value: string) => {
    setActiveCell({ ref, value });
  }, []);

  return (
    <div className={styles.wrap}>
      {data.placements ? <TeamsPanel data={data} /> : null}

      <div className={styles.topRow}>
        <div className={styles.quickPills} role="tablist" aria-label="Quick task views">
          <button
            type="button"
            role="tab"
            aria-selected={quickView === "all"}
            className={quickView === "all" ? styles.pillActive : styles.pill}
            onClick={() => setQuickView("all")}
          >
            All <span className={styles.pillCount}>{counts.all}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={quickView === "mine"}
            className={quickView === "mine" ? styles.pillActive : styles.pill}
            onClick={() => setQuickView("mine")}
          >
            My open <span className={styles.pillCount}>{counts.mine}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={quickView === "overdue"}
            className={`${quickView === "overdue" ? styles.pillActive : styles.pill} ${counts.overdue > 0 ? styles.pillDanger : ""}`}
            onClick={() => setQuickView("overdue")}
          >
            Overdue <span className={styles.pillCount}>{counts.overdue}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={quickView === "soon"}
            className={quickView === "soon" ? styles.pillActive : styles.pill}
            onClick={() => setQuickView("soon")}
          >
            Due soon <span className={styles.pillCount}>{counts.soon}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={quickView === "waiting"}
            className={`${quickView === "waiting" ? styles.pillActive : styles.pill} ${counts.waiting > 0 ? styles.pillWarning : ""}`}
            onClick={() => setQuickView("waiting")}
          >
            Waiting <span className={styles.pillCount}>{counts.waiting}</span>
          </button>
        </div>

        <div className={styles.topActions}>
          <div className={styles.viewSwitch} role="group" aria-label="View layout">
            <button
              type="button"
              className={viewMode === "sheet" ? styles.viewBtnActive : styles.viewBtn}
              onClick={() => setViewMode("sheet")}
            >
              Sheet
            </button>
            <button
              type="button"
              className={viewMode === "board" ? styles.viewBtnActive : styles.viewBtn}
              onClick={() => setViewMode("board")}
            >
              Board
            </button>
          </div>
          <button type="button" className={styles.newTaskBtn} onClick={openNewDrawer}>
            <span>+ New task</span>
            <span className={styles.kbd}>N</span>
          </button>
        </div>
      </div>

      {data.isLead && data.waiting > 0 ? (
        <div className={styles.waiting} role="status">
          <span>
            {data.waiting} task{data.waiting === 1 ? " is" : "s are"} waiting for your approval.
          </span>
          <div className={styles.waitingActions}>
            {quickView !== "waiting" ? (
              <button type="button" className={styles.ghostBtn} onClick={() => setQuickView("waiting")}>
                Show waiting
              </button>
            ) : null}
            <button
              type="button"
              className={styles.approve}
              disabled={bulkBusy}
              onClick={() => void bulkSave(() => api("/tasks/approve-all", { method: "POST" }))}
            >
              {bulkBusy ? "Approving…" : `Approve all (${data.waiting})`}
            </button>
          </div>
          {bulkError ? (
            <span className={styles.error} role="alert">
              {bulkError}
            </span>
          ) : null}
        </div>
      ) : null}

      <div className={styles.toolbar}>
        <label className={styles.filter}>
          <span>{data.isLead ? "Assigned to" : "Show"}</span>
          {data.isLead ? (
            <select value={member} onChange={(e) => setMember(e.target.value)}>
              <option value="">Everyone</option>
              <option value="team">My team</option>
              {data.team.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id === data.me ? `${m.name} (you)` : m.name}
                </option>
              ))}
            </select>
          ) : (
            <select value={member} onChange={(e) => setMember(e.target.value)}>
              <option value="">All tasks</option>
              <option value={data.me}>My tasks</option>
            </select>
          )}
        </label>

        {hasProjects ? (
          <label className={styles.filter}>
            <span>Project</span>
            <select value={project} onChange={(e) => setProject(e.target.value)}>
              <option value="">All projects</option>
              {(data.projects ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <label className={styles.filter}>
          <span>Priority</span>
          <select value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="">Any</option>
            {PRIORITIES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.filter}>
          <span>Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Any</option>
            {STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.filter}>
          <span>Approval</span>
          <select value={approval} onChange={(e) => setApproval(e.target.value)}>
            <option value="">Any</option>
            {(Object.keys(APPROVAL_LABEL) as Approval[]).map((a) => (
              <option key={a} value={a}>
                {APPROVAL_LABEL[a]}
              </option>
            ))}
          </select>
        </label>

        <label className={`${styles.filter} ${styles.filterSearch}`}>
          <span>Search</span>
          <input type="search" value={query} placeholder="Task, note, or link…" onChange={(e) => setQuery(e.target.value)} />
        </label>

        <a href={download} className={styles.download} download>
          Download CSV
        </a>
      </div>

      <div className={styles.metaRow}>
        <p className={styles.count} aria-live="polite">
          {rows.length} task{rows.length === 1 ? "" : "s"}, {doneCount} done
        </p>
        {saveState !== "idle" ? (
          <span
            className={`${styles.saveStatus} ${saveState === "saving" ? styles.saveStatusBusy : ""}`}
            role="status"
          >
            {saveState === "saving" ? "Saving…" : "Saved"}
          </span>
        ) : null}
      </div>

      {viewMode === "board" ? (
        <div className={styles.board}>
          {STATUSES.map((col) => {
            const colItems = rows.filter((t) => t.status === col.value);
            return (
              <section key={col.value} className={styles.boardCol} aria-label={col.label}>
                <div className={styles.boardColHead}>
                  <h2 className={styles.boardColTitle}>{col.label}</h2>
                  <span className={styles.boardColCount}>{colItems.length}</span>
                </div>
                <div className={styles.cardList}>
                  {colItems.map((t) => (
                    <TaskCard
                      key={t.id}
                      task={t}
                      data={data}
                      projectNames={projectNames}
                      onEditDrawer={openEditDrawer}
                      onLogTime={hasProjects ? setTimeTask : undefined}
                      onStatusChange={handleStatusChange}
                    />
                  ))}
                  {colItems.length === 0 ? <p className={styles.teamsNote}>No tasks here.</p> : null}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <>
          <div className={`${styles.workbook} ${styles.desktopSheet}`}>
            {/* Excel Formula Bar */}
            <div className={styles.formulaBar} aria-label="Formula bar">
              <span className={styles.nameBox}>{activeCell?.ref ?? "A1"}</span>
              <span className={styles.fxBadge} aria-hidden="true">
                fx
              </span>
              <div className={styles.formulaInput} title={activeCell?.value ?? ""}>
                {activeCell
                  ? activeCell.value || "(empty cell)"
                  : `=COUNTA(Tasks) -> ${rows.length} rows · ${doneCount} done (${completionPct}%) · ${counts.overdue} overdue`}
              </div>
            </div>

            <div className={styles.scroll}>
              <table className={styles.sheet}>
                <colgroup>
                  <col style={{ width: 58 }} />
                  {colDefs.map((c) => (
                    <col key={c.key} style={c.width ? { width: c.width } : undefined} />
                  ))}
                </colgroup>
                <thead>
                  <tr className={styles.colLetterRow}>
                    <th scope="col" className={styles.cornerCell} aria-label="Row number">
                      #
                    </th>
                    {colDefs.map((c) => (
                      <th key={c.key} scope="col">
                        {c.letter}
                      </th>
                    ))}
                  </tr>
                  <tr className={styles.colHeaderRow}>
                    <th scope="col" className={`${styles.cornerCell} ${styles.num}`}>
                      Done
                    </th>
                    {colDefs.map((c) => (
                      <th key={c.key} scope="col">
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((t, i) => (
                    <Row
                      key={t.id}
                      task={t}
                      n={i + 1}
                      data={data}
                      projectNames={projectNames}
                      colLetters={colLetters}
                      onFocusCell={handleFocusCell}
                      onEditDrawer={openEditDrawer}
                      onLogTime={hasProjects ? setTimeTask : undefined}
                      onStatusChange={handleStatusChange}
                    />
                  ))}
                  <NewRow
                    data={data}
                    n={rows.length + 1}
                    defaultProjectId={project || null}
                    onStatusChange={handleStatusChange}
                  />
                </tbody>
              </table>
            </div>

            {/* Bottom Excel Worksheet Tabs + Status Bar */}
            <div className={styles.sheetFooter}>
              <div className={styles.sheetTabs} role="tablist" aria-label="Worksheet tabs">
                {(
                  [
                    { id: "all", label: "All Tasks", n: counts.all },
                    { id: "mine", label: "My Open", n: counts.mine },
                    { id: "overdue", label: "Overdue", n: counts.overdue },
                    { id: "soon", label: "Due Soon", n: counts.soon },
                    { id: "waiting", label: "Waiting", n: counts.waiting },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={quickView === tab.id}
                    className={quickView === tab.id ? styles.sheetTabActive : styles.sheetTab}
                    onClick={() => setQuickView(tab.id)}
                  >
                    <span>{tab.label}</span>
                    <span className={styles.pillCount}>{tab.n}</span>
                  </button>
                ))}
              </div>
              <div className={styles.statusBar} aria-live="polite">
                <span>
                  ROWS: <strong>{rows.length}</strong>
                </span>
                <span>
                  DONE: <strong>{doneCount}</strong> ({completionPct}%)
                </span>
                <span>
                  OVERDUE: <strong>{counts.overdue}</strong>
                </span>
              </div>
            </div>
          </div>

          {/* Responsive stacked cards on phone (<768px) — zero horizontal scrolling */}
          <div className={styles.mobileOnlyCards}>
            {rows.length === 0 ? (
              <p className={styles.teamsNote}>No matching tasks. Tap + New task above to add one.</p>
            ) : (
              rows.map((t) => (
                <TaskCard
                  key={t.id}
                  task={t}
                  data={data}
                  projectNames={projectNames}
                  onEditDrawer={openEditDrawer}
                  onLogTime={hasProjects ? setTimeTask : undefined}
                  onStatusChange={handleStatusChange}
                />
              ))
            )}
          </div>
        </>
      )}

      {drawerOpen ? (
        <TaskDrawer
          key={editingTask?.id ?? `new-${drawerDraft.refId ?? drawerDraft.projectId ?? ""}`}
          data={data}
          editing={editingTask}
          initialDraft={drawerDraft}
          onClose={() => setDrawerOpen(false)}
          onStatusChange={handleStatusChange}
        />
      ) : null}

      {timeTask ? (
        <QuickTimeModal
          task={timeTask}
          projects={data.projects ?? []}
          onClose={() => setTimeTask(null)}
          onSaved={() => {
            setTimeTask(null);
            handleStatusChange("saved");
          }}
        />
      ) : null}
    </div>
  );
}

function QuickTimeModal({
  task,
  projects,
  onClose,
  onSaved,
}: {
  task: TaskRow;
  projects: ProjectOption[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [projectId, setProjectId] = useState(task.projectId ?? projects[0]?.id ?? "");
  const [workDate, setWorkDate] = useState(todayIso());
  const [hours, setHours] = useState("1");
  const [billable, setBillable] = useState(true);
  const [note, setNote] = useState(task.title);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const num = Number(hours);
    if (!projectId) {
      setError("Pick a project first.");
      return;
    }
    if (!Number.isFinite(num) || num <= 0 || num > 24) {
      setError("Hours must be between 0.25 and 24.");
      return;
    }
    setBusy(true);
    try {
      await api("/erp/timesheets", {
        method: "POST",
        body: JSON.stringify({
          projectId,
          workDate,
          hours: num,
          billable,
          note: note.trim(),
          taskId: task.id,
          milestoneId: task.refKind === "milestone" ? task.refId : null,
        }),
      });
      onSaved();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Could not log time.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className={styles.drawerBackdrop}
      role="dialog"
      aria-modal="true"
      aria-label={`Log time for ${task.title}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.drawer}>
        <div className={styles.drawerHead}>
          <div>
            <h2>Log time</h2>
            <p className={styles.teamsNote} style={{ margin: "4px 0 0" }}>
              Task: {task.title}
            </p>
          </div>
          <button type="button" className={styles.ghostBtn} onClick={onClose}>
            Close
          </button>
        </div>
        <form className={styles.drawerForm} onSubmit={submit}>
          <label className={styles.drawerField}>
            <span>Project *</span>
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)} required>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <label className={styles.drawerField}>
              <span>Date *</span>
              <input type="date" value={workDate} onChange={(e) => setWorkDate(e.target.value)} required />
            </label>
            <label className={styles.drawerField}>
              <span>Hours *</span>
              <input
                type="number"
                step="0.25"
                min="0.25"
                max="24"
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                required
              />
            </label>
          </div>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <input type="checkbox" checked={billable} onChange={(e) => setBillable(e.target.checked)} />
            Billable to client
          </label>
          <label className={styles.drawerField}>
            <span>Notes</span>
            <textarea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          {error ? (
            <p className={styles.error} role="alert">
              {error}
            </p>
          ) : null}
          <div className={styles.drawerActions}>
            <Link href="/timesheets" className={styles.ghostBtn} onClick={onClose}>
              Open timesheets
            </Link>
            <button type="submit" className={styles.addBtn} disabled={busy}>
              {busy ? "Logging…" : "Log hours"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/**
 * Who reports to which lead (SPSEMS Console).
 */
function TeamsPanel({ data }: { data: TaskSheetData }) {
  const leads = data.team.filter((m) => m.isLead);
  const others = data.team.filter((m) => !m.isLead);
  const unplaced = others.filter((m) => !m.leadId);
  const name = (m: TeamPerson) => (m.id === data.me ? `${m.name} (you)` : m.name);
  return (
    <details className={styles.teams} open={data.canArrange && unplaced.length > 0 ? true : undefined}>
      <summary>
        Teams
        <span className={styles.teamsHint}>
          {others.length === 0
            ? "Only leads on the team so far"
            : data.canArrange
              ? unplaced.length
                ? `${unplaced.length} ${unplaced.length === 1 ? "person has" : "people have"} no lead yet`
                : "Everyone has a lead"
              : "Who reports to whom"}
        </span>
      </summary>
      {leads.length === 0 ? (
        <p className={styles.teamsNote}>There are no leads on this team yet.</p>
      ) : (
        <div className={styles.teamGrid}>
          {leads.map((lead) => {
            const people = others.filter((m) => m.leadId === lead.id);
            return (
              <section key={lead.id} className={styles.teamCard} aria-label={`${lead.name}'s team`}>
                <h3>{name(lead)}</h3>
                {people.length ? (
                  <ul>
                    {people.map((m) => (
                      <TeamMember key={m.id} person={m} leads={leads} data={data} label={name(m)} />
                    ))}
                  </ul>
                ) : (
                  <p className={styles.teamsNote}>No one yet.</p>
                )}
              </section>
            );
          })}
          {unplaced.length ? (
            <section className={`${styles.teamCard} ${styles.unplaced}`} aria-label="No lead yet">
              <h3>No lead yet</h3>
              <p className={styles.teamsNote}>Any lead can give these people tasks and approve theirs.</p>
              <ul>
                {unplaced.map((m) => (
                  <TeamMember key={m.id} person={m} leads={leads} data={data} label={name(m)} />
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}
    </details>
  );
}

function TeamMember({
  person,
  leads,
  data,
  label,
}: {
  person: TeamPerson;
  leads: TeamPerson[];
  data: TaskSheetData;
  label: string;
}) {
  const { save, busy, error } = useSave();
  return (
    <li>
      <span>{label}</span>
      {data.canArrange ? (
        <select
          aria-label={`Lead for ${person.name}`}
          value={person.leadId ?? ""}
          disabled={busy}
          onChange={(e) =>
            void save(() => api(`/teams/${person.id}/lead`, { body: { leadId: e.target.value || null } }))
          }
        >
          <option value="">No lead</option>
          {leads.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      ) : null}
      {error ? (
        <span className={styles.error} role="alert">
          {error}
        </span>
      ) : null}
    </li>
  );
}
