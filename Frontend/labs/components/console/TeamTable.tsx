import type { Member } from "@/lib/types";
import ui from "./console.module.css";
import { MemberActions } from "./Controls";

/**
 * Name / Role / Two-step sign-in / Last active table, used on Overview and Team and access.
 * With `manage` (owners), each row gets role and remove controls.
 */
export function TeamTable({ members, manage = false }: { members: Member[]; manage?: boolean }) {
  return (
    <table className={ui.table}>
      <thead>
        <tr>
          <th scope="col">Name</th>
          <th scope="col" style={{ width: 122 }}>
            Role
          </th>
          <th scope="col" style={{ width: 162 }}>
            Two-step sign-in
          </th>
          <th scope="col" style={{ width: 146 }}>
            Last active
          </th>
          {manage ? (
            <th scope="col" style={{ width: 250 }}>
              <span className={ui.muted}>Change</span>
            </th>
          ) : null}
        </tr>
      </thead>
      <tbody>
        {members.map((m) => (
          <tr key={m.id}>
            <th scope="row" className={ui.rowTitle}>
              {m.name}
              {m.isYou ? " (you)" : ""}
            </th>
            <td data-label="Role">{m.role}</td>
            <td data-label="Two-step sign-in">
              {m.twoStep ? (
                <span className={ui.success}>On</span>
              ) : (
                <span className={ui.warningPill}>Off</span>
              )}
            </td>
            <td className={ui.muted} data-label="Last active">{m.lastActive}</td>
            {manage ? <td>{m.isYou ? null : <MemberActions id={m.id} name={m.name} role={m.role} />}</td> : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
