import { CODE_LABEL, CODE_PILL } from "@/components/ui/status";
import ui from "@/components/ui/ui.module.css";
import type { SetupCode } from "@/lib/types";
import { RevokeButton } from "./SetupCodes";

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));

/** Every code with its state. Team leads can revoke active ones. */
export function SetupCodesTable({ codes, canRevoke, showInstitution = true }: { codes: SetupCode[]; canRevoke: boolean; showInstitution?: boolean }) {
  if (!codes.length) return <p className={ui.empty}>No setup codes issued yet.</p>;
  return (
    <table className={ui.table}>
      <thead>
        <tr>
          <th scope="col" style={{ width: 120 }}>
            Code
          </th>
          {showInstitution ? <th scope="col">Institution</th> : null}
          <th scope="col" style={{ width: 110 }}>
            Status
          </th>
          <th scope="col">Issued</th>
          <th scope="col" style={{ width: 140 }}>
            Expires
          </th>
          {canRevoke ? <th scope="col" style={{ width: 110 }}><span className={ui.muted}>Action</span></th> : null}
        </tr>
      </thead>
      <tbody>
        {codes.map((c) => (
          <tr key={c.id}>
            <th scope="row">
              <code>…{c.lastFour}</code>
            </th>
            {showInstitution ? <td>{c.institutionName}</td> : null}
            <td>
              <span className={CODE_PILL[c.status]}>{CODE_LABEL[c.status]}</span>
            </td>
            <td className={ui.muted}>
              {when(c.createdAt)}, by {c.createdByName}
            </td>
            <td className={ui.muted}>{c.status === "used" && c.usedAt ? `Used ${when(c.usedAt)}` : when(c.expiresAt)}</td>
            {canRevoke ? <td>{c.status === "active" ? <RevokeButton id={c.id} /> : null}</td> : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
