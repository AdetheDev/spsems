import type { Member } from "@/lib/sample-data";
import ui from "./console.module.css";

/** Name / Role / Two-step sign-in / Last active table, used on Overview and Team and access. */
export function TeamTable({ members }: { members: Member[] }) {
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
                // TODO: send a reminder to turn on two-step sign-in once the API exists.
                <button type="button" className={ui.warningPill}>
                  Off: remind
                </button>
              )}
            </td>
            <td className={ui.muted} data-label="Last active">{m.lastActive}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
