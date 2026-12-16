import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import ui from "@/components/ui/ui.module.css";
import { getInstitutions, getMe } from "@/lib/data";

export const metadata: Metadata = { title: "Institutions — SPSEMS Console" };

export default function InstitutionsPage() {
  return (
    <Suspense fallback={null}>
      <Institutions />
    </Suspense>
  );
}

async function Institutions() {
  const [me, institutions] = await Promise.all([getMe(), getInstitutions()]);
  return (
    <div className={ui.page}>
      <PageHeader
        title="Institutions"
        subtitle="Universities on SPSEMS. Each one sets itself up with a setup code."
        actions={
          me.isLead ? (
            <Link href="/institutions/new" className={ui.button}>
              Add institution
            </Link>
          ) : null
        }
      />
      <section className={`${ui.card} ${ui.tableWrap}`} aria-label="Institutions">
        {institutions.length ? (
          <table className={ui.table}>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col" style={{ width: 120 }}>
                  Short name
                </th>
                <th scope="col" style={{ width: 150 }}>
                  Open support
                </th>
                <th scope="col" style={{ width: 170 }}>
                  Active setup codes
                </th>
                <th scope="col" style={{ width: 150 }}>
                  Added
                </th>
              </tr>
            </thead>
            <tbody>
              {institutions.map((i) => (
                <tr key={i.id}>
                  <th scope="row">
                    <Link href={`/institutions/${i.id}`} className={ui.rowLink}>
                      {i.name}
                    </Link>
                  </th>
                  <td>{i.shortName}</td>
                  <td>{i.openSupport || <span className={ui.muted}>None</span>}</td>
                  <td>{i.activeSetupCodes || <span className={ui.muted}>None</span>}</td>
                  <td className={ui.muted}>{i.added}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className={ui.empty}>
            No institutions yet.{me.isLead ? " Add the first one to issue it a setup code." : ""}
          </p>
        )}
      </section>
    </div>
  );
}
