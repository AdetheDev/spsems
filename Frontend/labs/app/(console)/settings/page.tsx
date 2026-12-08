import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsForm } from "@/components/console/SettingsForm";
import { OwnersOnly } from "@/components/console/OwnersOnly";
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
  if (!settings) return <OwnersOnly title="Settings" />;
  return <SettingsForm initial={settings} />;
}
