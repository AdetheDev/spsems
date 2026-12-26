import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountActions } from "@/components/admin/AccountActions";
import { NotificationPreferencesCard } from "@/components/notifications/NotificationCenter";
import { AppearanceCard } from "@/components/ThemeToggle";
import { PageHeader } from "@/components/ui/PageHeader";
import ui from "@/components/ui/ui.module.css";
import { getMe, getSession } from "@/lib/data";

export const metadata: Metadata = { title: "Your account — SPSEMS Console" };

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
    <div className={ui.page} style={{ maxWidth: 720 }}>
      <PageHeader title="Your account" subtitle={`${me.name} · ${me.role} · ${session.email}`} />
      <AppearanceCard />
      <NotificationPreferencesCard consoleId="spsems-console" consoleName="SPSEMS Console" iconPath="/icon.svg" />
      <AccountActions
        email={session.email}
        enrolled={session.twoStep.enrolled}
        recoveryCodesLeft={session.twoStep.recoveryCodesLeft}
      />
    </div>
  );
}
