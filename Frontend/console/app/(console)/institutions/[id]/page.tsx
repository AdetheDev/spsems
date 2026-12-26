import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { IssueCodeForm } from "@/components/admin/SetupCodes";
import { SetupCodesTable } from "@/components/admin/SetupCodesTable";
import { PageHeader } from "@/components/ui/PageHeader";
import { SUPPORT_PILL } from "@/components/ui/status";
import ui from "@/components/ui/ui.module.css";
import { getInstitution, getMe } from "@/lib/data";

export const metadata: Metadata = { title: "Institution — SPSEMS Console" };

export default function InstitutionPage({ params }: PageProps<"/institutions/[id]">) {
  return (
    <Suspense fallback={null}>
      {params.then(async ({ id }) => {
        const [me, data] = await Promise.all([getMe(), getInstitution(id)]);
        return <Institution me={me} data={data} />;
      })}
    </Suspense>
  );
}

type Data = Awaited<ReturnType<typeof getInstitution>>;

function Institution({ me, data }: { me: Awaited<ReturnType<typeof getMe>>; data: Data }) {
  const { institution, support, setupCodes } = data;
  return (
    <div className={ui.page}>
      <PageHeader
        title={institution.name}
        subtitle={`${institution.shortName} · Added ${institution.added}`}
        back={{ href: "/institutions", label: "Institutions" }}
        actions={
          <Link
            href={`/tasks?new=1&refKind=institution&refId=${encodeURIComponent(institution.id)}&refLabel=${encodeURIComponent(institution.name)}`}
            className={ui.secondary}
          >
            + Add task
          </Link>
        }
      />

      <div className={ui.columns}>
        <div className={`${ui.main} ${ui.page}`}>
          <section className={`${ui.card} ${ui.tableWrap}`} aria-labelledby="codes-heading">
            <div className={ui.cardHeader}>
              <h2 id="codes-heading" className={ui.cardTitle}>
                Setup codes
              </h2>
            </div>
            <SetupCodesTable codes={setupCodes} canRevoke={Boolean(me.isLead)} showInstitution={false} />
          </section>

          <section className={`${ui.card} ${ui.tableWrap}`} aria-labelledby="support-heading">
            <div className={ui.cardHeader}>
              <h2 id="support-heading" className={ui.cardTitle}>
                Support requests
              </h2>
            </div>
            {support.length ? (
              <table className={ui.table}>
                <tbody>
                  {support.map((r) => (
                    <tr key={r.id}>
                      <th scope="row">
                        <Link href={`/support/${r.id}`} className={ui.rowLink}>
                          {r.subject}
                        </Link>
                      </th>
                      <td style={{ width: 110 }}>
                        <span className={SUPPORT_PILL[r.status]}>{r.status}</span>
                      </td>
                      <td style={{ width: 140 }} className={ui.muted}>
                        {r.opened}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className={ui.empty}>No support requests from {institution.shortName} yet.</p>
            )}
          </section>
        </div>

        {me.isLead ? (
          <aside className={ui.side}>
            <section className={ui.card} aria-labelledby="issue-heading">
              <div className={ui.cardHeader}>
                <h2 id="issue-heading" className={ui.cardTitle}>
                  Issue a setup code
                </h2>
              </div>
              <IssueCodeForm institutions={[{ id: institution.id, name: institution.name }]} />
            </section>
          </aside>
        ) : null}
      </div>
    </div>
  );
}
