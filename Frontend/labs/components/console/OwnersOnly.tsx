import ui from "./console.module.css";
import { PageHeader } from "./PageHeader";

/** Shown in place of a page that only owners and admins can open. */
export function OwnersOnly({ title }: { title: string }) {
  return (
    <div className={ui.page}>
      <PageHeader title={title} subtitle="Only owners and admins can open this page." />
    </div>
  );
}
