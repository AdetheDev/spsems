import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { SUPPORT_PILL } from "@/components/ui/status";
import ui from "@/components/ui/ui.module.css";
import { getSupportRequests } from "@/lib/data";

export const metadata: Metadata = { title: "Support — SPSEMS Console" };


export default function SupportPage() {
  return (
    <div className={ui.page}>
      <PageHeader title="Support" subtitle="Requests from university project offices. Unsolved ones come first." />
      <section className={`${ui.card} ${ui.tableWrap}`} aria-label="Support requests">
        <Suspense fallback={null}>
          <Requests />
        </Suspense>
      </section>
    </div>
  );
}

async function Requests() {
  const requests = await getSupportRequests();
  if (!requests.length) return <p className={ui.empty}>No support requests yet.</p>;
  return (
    <table className={ui.table}>
      <thead>
        <tr>
          <th scope="col">Subject</th>
          <th scope="col" style={{ width: 120 }}>
            Institution
          </th>
          <th scope="col" style={{ width: 110 }}>
            Status
          </th>
          <th scope="col" style={{ width: 170 }}>
            Taken by
          </th>
          <th scope="col" style={{ width: 140 }}>
            Opened
          </th>
        </tr>
      </thead>
      <tbody>
        {requests.map((r) => (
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
            <td className={r.assignedTo ? undefined : ui.muted}>{r.assignedTo ?? "Nobody yet"}</td>
            <td className={ui.muted}>{r.opened}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
