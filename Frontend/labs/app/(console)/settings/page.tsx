import type { Metadata } from "next";
import { SettingsForm } from "@/components/console/SettingsForm";
import { consoleSettings } from "@/lib/sample-data";

export const metadata: Metadata = {
  title: "Settings — Legend Labs",
};

export default function SettingsPage() {
  return <SettingsForm initial={consoleSettings} />;
}
