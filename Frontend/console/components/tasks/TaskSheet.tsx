"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import styles from "./TaskSheet.module.css";

type Status = "not_started" | "in_progress" | "done";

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
  approval: Approval;
  decidedByName: string | null;
  decidedAt: string | null;
  /** May I change this row? (It's mine, I added it, or I lead this person.) */
  canEdit: boolean;
  /** May I approve or decline it? (I'm this person's lead, or the owner.) */
  canDecide: boolean;
};

type Approval = "pending" | "approved" | "declined";

const APPROVAL_LABEL: Record<Approval, string> = {
  pending: "Waiting for approval",
  approved: "Approved",
  declined: "Declined",
};

export type TaskSheetData = {
  tasks: TaskRow[];
  team: TeamPerson[];
  me: string;
  isLead: boolean;
  /** The console places people under leads here. Labs has teams on each project instead. */
  placements: boolean;
  /** The owner (or, with no owner on the team, any lead) puts people under leads. */
  canArrange: boolean;
  /** Tasks waiting for a lead to approve them. */
  waiting: number;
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

const STATUSES: { value: Status; label: string }[] = [
  { value: "not_started", label: "Not started" },
  { value: "in_progress", label: "In progress" },
  { value: "done", label: "Done" },
];

type Draft = Omit<
  TaskRow,
  "id" | "assigneeName" | "isMine" | "approval" | "decidedByName" | "decidedAt" | "canEdit" | "canDecide"
>;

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
  const editable = task.canEdit;
  const assignable = data.team.filter((m) => m.assignable);
  const onTeam = data.team.some((m) => m.id === task.assigneeId);
  // A lead can hand on tasks of the people they manage, and of anyone who has left the team.
  const canReassign = data.isLead && editable && (!onTeam || assignable.some((m) => m.id === task.assigneeId));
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
      {data.isLead ? (
        <td>
          {canReassign ? (
            <select
              className={styles.cell}
              aria-label={label("Assigned to")}
              value={draft.assigneeId ?? ""}
              onChange={(e) => set("assigneeId", e.target.value, true)}
            >
              {!onTeam ? <option value={draft.assigneeId ?? ""}>{task.assigneeName} (left the team)</option> : null}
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
          value={draft.title}
          maxLength={200}
          readOnly={!editable}
          onChange={(e) => set("title", e.target.value)}
          onBlur={() => void commit()}
          onKeyDown={(e) => e.key === "Enter" && void commit()}
        />
        {task.isMine && !data.isLead ? <span className={styles.mine}>Yours</span> : null}
      </td>
      <td>
        <span className={`${styles.approval} ${styles[`approval_${task.approval}`]}`}>
          {APPROVAL_LABEL[task.approval]}
        </span>
        {task.decidedByName && task.approval !== "pending" ? (
          <span className={styles.decidedBy}>by {task.decidedByName}</span>
        ) : null}
        {task.canDecide && task.approval !== "approved" ? (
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
 * you leave a cell (or press Enter). Everyone adds their own; leads can add and change
 * their people's, and only leads see who each task is assigned to.
 */
export function TaskSheet({ data }: { data: TaskSheetData }) {
  const [member, setMember] = useState("");
  const [status, setStatus] = useState("");
  const [approval, setApproval] = useState("");
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const myTeam = new Set(data.team.filter((m) => m.onMyTeam).map((m) => m.id));
    const isFor = (t: TaskRow) =>
      member === data.me ? t.isMine : member === "team" ? myTeam.has(t.assigneeId ?? "") : t.assigneeId === member;
    return data.tasks.filter(
      (t) =>
        (!member || isFor(t)) &&
        (!status || t.status === status) &&
        (!approval || t.approval === approval) &&
        (!q || t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)),
    );
  }, [data.tasks, data.team, data.me, member, status, approval, query]);

  const download = `/api/tasks/download?${new URLSearchParams({
    ...(member ? { member } : {}),
    ...(status ? { status } : {}),
    ...(approval ? { approval } : {}),
    ...(query.trim() ? { q: query.trim() } : {}),
  })}`;
  const doneCount = rows.filter((t) => t.status === "done").length;

  return (
    <div className={styles.wrap}>
      {data.placements ? <TeamsPanel data={data} /> : null}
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
        <table className={`${styles.sheet} ${data.isLead ? styles.withAssignee : ""}`}>
          <colgroup>
            <col style={{ width: 40 }} />
            {data.isLead ? <col style={{ width: 140 }} /> : null}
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
              {data.isLead ? <th scope="col">Assigned to</th> : null}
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

/**
 * Who reports to which lead. Everyone can see it; the owner (or, with no owner on this team,
 * any lead) moves people between leads. A lead gives tasks to, and approves tasks for, the
 * people under them; anyone without a lead can be handled by any lead.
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
