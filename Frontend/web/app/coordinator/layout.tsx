import { AppShell } from "@/components/shell/AppShell";

export default function CoordinatorLayout({ children }: LayoutProps<"/coordinator">) {
  return <AppShell role="coordinator">{children}</AppShell>;
}
