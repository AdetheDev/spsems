import type { Metadata } from "next";
import { Suspense } from "react";
import ui from "@/components/console/console.module.css";
import { PageHeader } from "@/components/console/PageHeader";
import { SettingsForm } from "@/components/console/SettingsForm";
import { AppearanceCard } from "@/components/console/ThemeToggle";
import { NotificationPreferencesCard } from "@/components/notifications/NotificationCenter";
import { getSettings } from "@/lib/data";

export const metadata: Metadata = {
  title: "Settings — Legend Labs",
};

export default function SettingsPage() {
  return (
    <Suspense fallback={null}>
      <Settings />
    </Suspense>
  );
}

async function Settings() {
  const settings = await getSettings();
  if (!settings) {
    return (
      <div className={ui.page} style={{ maxWidth: 760 }}>
        <PageHeader
          title="Settings"
          subtitle="Appearance and local notification preferences saved on this device."
        />
        <AppearanceCard />
        <NotificationPreferencesCard consoleId="legend-labs" consoleName="Legend Labs" iconPath="/icon.svg" />
      </div>
    );
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <SettingsForm initial={settings} />
      <div style={{ maxWidth: 760, display: "flex", flexDirection: "column", gap: 24 }}>
        <AppearanceCard />
        <NotificationPreferencesCard consoleId="legend-labs" consoleName="Legend Labs" iconPath="/icon.svg" />
      </div>
    </div>
  );
}
