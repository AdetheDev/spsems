"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import styles from "./TaskSheet.module.css";

type Status = "not_started" | "in_progress" | "done";

export type TaskRow = {
  id: string;
  assigneeId: string | null;
  assigneeName: string;
  title: string;
  description: string;
  startDate: string;
  finishDate: string | null;
  status: Status;
  approval: Approval;
  decidedByName: string | null;
  decidedAt: string | null;
  createdById: string | null;
};

type Approval = "pending" | "approved" | "declined";

const APPROVAL_LABEL: Record<Approval, string> = {
  pending: "Waiting for approval",
  approved: "Approved",
  declined: "Declined",
};

export type TaskSheetData = {
  tasks: TaskRow[];
  team: { id: string; name: string }[];
  me: string;
  isLead: boolean;
  /** Tasks waiting for a lead to approve them. */
  waiting: number;
};

const STATUSES: { value: Status; label: string }[] = [
  { value: "not_started", label: "Not started" },
  { value: "in_progress", label: "In progress" },
  { value: "done", label: "Done" },
];

type Draft = Omit<TaskRow, "id" | "assigneeName" | "createdById" | "approval" | "decidedByName" | "decidedAt">;

const today = () => new Date().toISOString().slice(0, 10);

function body(d: Draft) {
  return {
    title: d.title,
    description: d.description,
    startDate: d.startDate,
    finishDate: d.finishDate || null,
    status: d.status,
    assigneeId: d.assigneeId,
  };
}

function useSave() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save(call: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await call();
      router.refresh();
      return true;
    } catch (err) {
      if (!redirectForAuthError(err)) setError(err instanceof Error ? err.message : "That didn't save. Try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { save, busy, error };
}

function Row({ task, n, data }: { task: TaskRow; n: number; data: TaskSheetData }) {
  const editable = data.isLead || task.assigneeId === data.me || task.createdById === data.me;
  const start: Draft = {
    assigneeId: task.assigneeId,
    title: task.title,
    description: task.description,
    startDate: task.startDate,
    finishDate: task.finishDate,
    status: task.status,
  };
  const [draft, setDraft] = useState(start);
  const { save, busy, error } = useSave();
  const changed = JSON.stringify(draft) !== JSON.stringify(start);

  function set<K extends keyof Draft>(key: K, value: Draft[K], now = false) {
    const next = { ...draft, [key]: value };
    setDraft(next);
    if (now) void commit(next);
  }

  async function commit(next = draft) {
    if (JSON.stringify(next) === JSON.stringify(start) || !next.title.trim() || !next.startDate) return;
    await save(() => api(`/tasks/${task.id}`, { body: body(next) }));
  }

  const label = (what: string) => `${what}, row ${n}`;
  const decide = (outcome: Approval) => save(() => api(`/tasks/${task.id}/decision`, { body: { outcome } }));
  return (
    <tr className={`${changed ? styles.dirty : ""} ${draft.status === "done" ? styles.done : ""}`} aria-busy={busy}>
      <th scope="row" className={styles.num}>
        {n}
      </th>
      <td>
        {data.isLead ? (
          <select
            className={styles.cell}
            aria-label={label("Team member")}
            value={draft.assigneeId ?? ""}
            onChange={(e) => set("assigneeId", e.target.value, true)}
          >
            {draft.assigneeId && !data.team.some((m) => m.id === draft.assigneeId) ? (
              <option value={draft.assigneeId}>{task.assigneeName}</option>
            ) : null}
            {data.team.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        ) : (
          <span className={styles.static}>{task.assigneeName}</span>
        )}
      </td>
      <td>
        <input
          className={styles.cell}
          aria-label={label("Task")}
          value={draft.title}
          maxLength={200}
          readOnly={!editable}
          onChange={(e) => set("title", e.target.value)}
          onBlur={() => void commit()}
          onKeyDown={(e) => e.key === "Enter" && void commit()}
        />
      </td>
      <td>
        <span className={`${styles.approval} ${styles[`approval_${task.approval}`]}`}>
          {APPROVAL_LABEL[task.approval]}
        </span>
        {task.decidedByName && task.approval !== "pending" ? (
          <span className={styles.decidedBy}>by {task.decidedByName}</span>
        ) : null}
        {data.isLead && task.approval !== "approved" ? (
          <span className={styles.decide}>
            <button type="button" className={styles.approve} disabled={busy} onClick={() => void decide("approved")}>
              Approve
            </button>
            {task.approval === "pending" ? (
              <button type="button" className={styles.decline} disabled={busy} onClick={() => void decide("declined")}>
                Decline
              </button>
            ) : null}
          </span>
        ) : null}
      </td>
      <td>
        <textarea
          className={`${styles.cell} ${styles.text}`}
          aria-label={label("Description")}
          value={draft.description}
          maxLength={2000}
          rows={1}
          readOnly={!editable}
          onChange={(e) => set("description", e.target.value)}
          onBlur={() => void commit()}
        />
      </td>
      <td>
        <input
          type="date"
          className={styles.cell}
          aria-label={label("Start date")}
          value={draft.startDate}
          readOnly={!editable}
          onChange={(e) => set("startDate", e.target.value)}
          onBlur={() => void commit()}
        />
      </td>
      <td>
        <input
          type="date"
          className={styles.cell}
          aria-label={label("Finish date")}
          value={draft.finishDate ?? ""}
          min={draft.startDate}
          readOnly={!editable}
          onChange={(e) => set("finishDate", e.target.value || null)}
          onBlur={() => void commit()}
        />
      </td>
      <td>
        <select
          className={`${styles.cell} ${styles[draft.status]}`}
          aria-label={label("Status")}
          value={draft.status}
          disabled={!editable}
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
          <button
            type="button"
            className={styles.remove}
            aria-label={label("Delete task")}
            title="Delete"
            disabled={busy}
            onClick={() => {
              if (window.confirm(`Delete "${task.title}"?`)) void save(() => api(`/tasks/${task.id}/remove`, { method: "POST" }));
            }}
          >
            ×
          </button>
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

function NewRow({ data, n }: { data: TaskSheetData; n: number }) {
  const blank: Draft = {
    assigneeId: data.me,
    title: "",
    description: "",
    startDate: today(),
    finishDate: null,
    status: "not_started",
  };
  const [draft, setDraft] = useState(blank);
  const { save, busy, error } = useSave();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft.title.trim()) return;
    if (await save(() => api("/tasks", { body: body(draft) }))) setDraft({ ...blank, assigneeId: draft.assigneeId });
  }

  return (
    <tr className={styles.newRow}>
      <th scope="row" className={styles.num}>
        {n}
      </th>
      <td>
        {data.isLead ? (
          <select
            className={styles.cell}
            aria-label="Team member for the new task"
            value={draft.assigneeId ?? data.me}
            onChange={(e) => setDraft({ ...draft, assigneeId: e.target.value })}
            form="new-task"
          >
            {data.team.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        ) : (
          <span className={styles.static}>You</span>
        )}
      </td>
      <td>
        <form id="new-task" onSubmit={submit} />
        <input
          className={styles.cell}
          form="new-task"
          aria-label="New task"
          placeholder="Add a task…"
          maxLength={200}
          value={draft.title}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
        />
      </td>
      <td>
        <span className={styles.decidedBy}>{data.isLead ? "Approved when added" : "Your lead approves it"}</span>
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
          {busy ? "Adding…" : "Add"}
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

/**
 * The team's task sheet: one row per task, edited in place like a spreadsheet. Changes save when
 * you leave a cell (or press Enter). Everyone adds their own; leads can add and change anyone's.
 */
export function TaskSheet({ data }: { data: TaskSheetData }) {
  const [member, setMember] = useState("");
  const [status, setStatus] = useState("");
  const [approval, setApproval] = useState("");
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.tasks.filter(
      (t) =>
        (!member || t.assigneeId === member) &&
        (!status || t.status === status) &&
        (!approval || t.approval === approval) &&
        (!q || t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)),
    );
  }, [data.tasks, member, status, approval, query]);

  const download = `/api/tasks/download?${new URLSearchParams({
    ...(member ? { member } : {}),
    ...(status ? { status } : {}),
    ...(approval ? { approval } : {}),
    ...(query.trim() ? { q: query.trim() } : {}),
  })}`;
  const doneCount = rows.filter((t) => t.status === "done").length;

  return (
    <div className={styles.wrap}>
      <div className={styles.toolbar}>
        <label className={styles.filter}>
          <span>Team member</span>
          <select value={member} onChange={(e) => setMember(e.target.value)}>
            <option value="">Everyone</option>
            {data.team.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id === data.me ? `${m.name} (you)` : m.name}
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
        <label className={styles.filter}>
          <span>Search</span>
          <input type="search" value={query} placeholder="Task or description" onChange={(e) => setQuery(e.target.value)} />
        </label>
        <a href={download} className={styles.download} download>
          Download for Excel
        </a>
      </div>
      {data.isLead && data.waiting > 0 ? (
        <div className={styles.waiting} role="status">
          <span>
            {data.waiting} task{data.waiting === 1 ? " is" : "s are"} waiting for your approval.
          </span>
          {approval !== "pending" ? (
            <button type="button" className={styles.approve} onClick={() => setApproval("pending")}>
              Show {data.waiting === 1 ? "it" : "them"}
            </button>
          ) : null}
        </div>
      ) : null}
      <p className={styles.count} aria-live="polite">
        {rows.length} task{rows.length === 1 ? "" : "s"}, {doneCount} done
      </p>
      <div className={styles.scroll}>
        <table className={styles.sheet}>
          <colgroup>
            <col style={{ width: 40 }} />
            <col style={{ width: 140 }} />
            <col style={{ width: 190 }} />
            <col style={{ width: 172 }} />
            <col />
            <col style={{ width: 128 }} />
            <col style={{ width: 128 }} />
            <col style={{ width: 120 }} />
            <col style={{ width: 48 }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col" className={styles.num}>
                #
              </th>
              <th scope="col">Team member</th>
              <th scope="col">Task</th>
              <th scope="col">Approval</th>
              <th scope="col">Description</th>
              <th scope="col">Start date</th>
              <th scope="col">Finish date</th>
              <th scope="col">Status</th>
              <th scope="col">
                <span className={styles.srOnly}>Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t, i) => (
              <Row key={`${t.id}-${t.approval}-${t.title}-${t.status}-${t.startDate}-${t.finishDate}-${t.assigneeId}-${t.description}`} task={t} n={i + 1} data={data} />
            ))}
            <NewRow data={data} n={rows.length + 1} />
          </tbody>
        </table>
      </div>
    </div>
  );
}
