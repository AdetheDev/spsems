import type { Metadata } from "next";
import { Suspense } from "react";
import { IssueCodeForm } from "@/components/admin/SetupCodes";
import { SetupCodesTable } from "@/components/admin/SetupCodesTable";
import { PageHeader } from "@/components/ui/PageHeader";
import ui from "@/components/ui/ui.module.css";
import { getInstitutions, getMe, getSetupCodes } from "@/lib/data";

export const metadata: Metadata = { title: "Setup codes — SPSEMS Console" };

export default function SetupCodesPage() {
  return (
    <Suspense fallback={null}>
      <SetupCodes />
    </Suspense>
  );
}

async function SetupCodes() {
  const [me, codes, institutions] = await Promise.all([getMe(), getSetupCodes(), getInstitutions()]);
  return (
    <div className={ui.page}>
      <PageHeader
        title="Setup codes"
        subtitle="A university's project office uses one to set up SPSEMS. Each works once and expires after 14 days."
      />
      <div className={ui.columns}>
        <section className={`${ui.card} ${ui.tableWrap} ${ui.main}`} aria-label="Setup codes">
          <SetupCodesTable codes={codes} canRevoke={Boolean(me.isLead)} />
        </section>
        <aside className={ui.side}>
          <section className={ui.card} aria-labelledby="issue-heading">
            <div className={ui.cardHeader}>
              <h2 id="issue-heading" className={ui.cardTitle}>
                Issue a code
              </h2>
            </div>
            {me.isLead ? (
              <IssueCodeForm institutions={institutions.map((i) => ({ id: i.id, name: i.name }))} />
            ) : (
              <p className={ui.empty}>Only a team lead can issue setup codes.</p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
