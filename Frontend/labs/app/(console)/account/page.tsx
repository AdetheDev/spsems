import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountActions } from "@/components/console/AccountActions";
import { AlertSetting } from "@/components/console/AlertSetting";
import ui from "@/components/console/console.module.css";
import { PageHeader } from "@/components/console/PageHeader";
import { getMe, getSession } from "@/lib/data";

export const metadata: Metadata = { title: "Your account — Legend Labs" };

export default function AccountPage() {
  return (
    <Suspense fallback={null}>
      <Account />
    </Suspense>
  );
}

async function Account() {
  const [me, session] = await Promise.all([getMe(), getSession()]);
  return (
    <div className={ui.page} style={{ maxWidth: 760 }}>
      <PageHeader title="Your account" subtitle={`${me.name} · ${me.role} · ${session.email}`} />
      <AlertSetting level={me.alerts ?? "production"} />
      <AccountActions
        email={session.email}
        enrolled={session.twoStep.enrolled}
        recoveryCodesLeft={session.twoStep.recoveryCodesLeft}
      />
    </div>
  );
}
