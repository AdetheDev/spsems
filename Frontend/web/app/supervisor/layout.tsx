import { AppShell } from "@/components/shell/AppShell";

export default function SupervisorLayout({ children }: LayoutProps<"/supervisor">) {
  return <AppShell role="supervisor">{children}</AppShell>;
}
