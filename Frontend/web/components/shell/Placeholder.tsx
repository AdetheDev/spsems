import { PageHeader, Panel } from "@/components/ui/Panel";

/** Temporary start page for a role until its owner builds the real one. */
export function Placeholder({ title, owner, frames }: { title: string; owner: string; frames: string }) {
  return (
    <>
      <PageHeader title={title} description={`Not built yet. Owner: ${owner}.`} />
      <Panel title="What goes here" description={`Figma frames ${frames}`}>
        <p style={{ padding: "16px 24px", color: "var(--color-ink-muted)" }}>
          Replace this page with the real screen. The sidebar, tab bar and account menu
          come from the shared shell, so only the page content needs building.
        </p>
      </Panel>
    </>
  );
}
