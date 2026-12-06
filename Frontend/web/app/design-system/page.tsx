import type { Metadata } from "next";
import { Avatar, StatusPill, WaitingBadge } from "@/components/ui/badges";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Metric, SkeletonRows, Toast } from "@/components/ui/feedback";
import { Icon, type IconName } from "@/components/ui/Icon";
import { PageHeader, Panel } from "@/components/ui/Panel";
import { StageStep } from "@/components/ui/StageStep";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Design system · SPSEMS" };

const ICONS: IconName[] = [
  "home", "projects", "proposal", "progress", "evaluations", "people", "cycles", "reports",
  "clock", "check", "alert", "offline", "chevron", "back", "search", "sign", "menu",
  "message", "attach", "send", "announce", "plus", "spark", "lock", "risk", "present",
  "bell", "calendar", "mail", "eye", "upload", "file", "phone", "user",
];

const COLORS = [
  "ink", "ink-muted", "ground", "surface", "border", "border-strong", "accent", "accent-soft",
  "success", "success-soft", "attention", "attention-soft", "error", "error-soft", "on-ink",
];

/** Every shared component in one place, for checking against the Figma design system page. */
export default function DesignSystemPage() {
  return (
    <main className={styles.page}>
      <PageHeader
        title="Design system"
        description="Shared components from components/ui. Switch your device to dark mode to check the dark theme."
      />

      <Panel title="Colour tokens" description="Ledger scheme. Use var(--color-…) in CSS, never hex values.">
        <div className={styles.swatches}>
          {COLORS.map((c) => (
            <div key={c} className={styles.swatch}>
              <span style={{ background: `var(--color-${c})` }} />
              <code>--color-{c}</code>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Text styles" description="Classes from app/tokens.css.">
        <div className={styles.stack}>
          <p className="t-display">Display 40/48</p>
          <p className="t-title">Title 30/36</p>
          <p className="t-figure">9 days</p>
          <p className="t-heading">Heading 18/24</p>
          <p className="t-section">Section 15/22</p>
          <p className="t-body">Body 15/22. Revise the project scope before 28 Nov.</p>
          <p className="t-label">Label 13/18</p>
          <p className="t-caption">Caption 12/16</p>
        </div>
      </Panel>

      <Panel title="Buttons" description="One primary action per screen. Labels say exactly what happens.">
        <div className={styles.row}>
          <Button>Approve proposal</Button>
          <Button variant="secondary">Approve proposal</Button>
          <Button variant="quiet">Approve proposal</Button>
          <Button disabled>Approve proposal</Button>
          <Button variant="secondary" icon="send">
            Send decision
          </Button>
        </div>
      </Panel>

      <Panel title="Status, waiting and avatars">
        <div className={styles.stack}>
          <div className={styles.row}>
            <StatusPill status="in-review" />
            <StatusPill status="changes-requested" />
            <StatusPill status="in-progress" />
            <StatusPill status="approved" />
            <StatusPill status="overdue" />
            <StatusPill status="draft" />
          </div>
          <div className={styles.row}>
            <WaitingBadge days={2} />
            <WaitingBadge days={4} />
            <WaitingBadge days={9} />
          </div>
          <div className={styles.row}>
            <Avatar initials="KU" />
            <Avatar initials="AB" tone="green" />
            <Avatar initials="FD" tone="amber" />
            <Avatar initials="HS" tone="ink" />
          </div>
        </div>
      </Panel>

      <Panel title="Fields">
        <div className={styles.grid}>
          <Field label="Revised project scope" defaultValue="One district: Ilorin West" help="Keep it to one sentence your supervisor can approve." />
          <Field label="Revised project scope" defaultValue="One district: Ilorin West" error="Keep it to one sentence your supervisor can approve." />
          <Field label="Revised project scope" defaultValue="One district: Ilorin West" help="Keep it to one sentence your supervisor can approve." disabled />
        </div>
      </Panel>

      <Panel title="Stage steps" description="Every record shows all four stages.">
        <div className={styles.grid}>
          <StageStep number={1} title="Proposal" detail="Approved 12 Oct" state="done" />
          <StageStep number={2} title="Supervision" detail="2 of 4 check-ins reviewed" state="current" />
          <StageStep number={3} title="Final evaluation" detail="Opens 2 Feb" state="upcoming" />
          <StageStep number={4} title="Clearance" state="upcoming" />
        </div>
      </Panel>

      <Panel title="Toasts and metric">
        <div className={styles.stack}>
          <Toast>Decision sent to Kenechi Uche</Toast>
          <Toast type="error">Could not send. Check your connection and try again.</Toast>
          <Toast type="offline">You are offline. Your draft is saved on this device.</Toast>
          <div className={styles.metricWrap}>
            <Metric label="Waiting on you" value={7} note="3 waiting 7+ days" />
          </div>
        </div>
      </Panel>

      <Panel title="Loading">
        <SkeletonRows count={2} />
      </Panel>

      <Panel title="Icons" description="20px, 1.6 stroke. They take the text colour.">
        <div className={styles.icons}>
          {ICONS.map((name) => (
            <span key={name} className={styles.icon}>
              <Icon name={name} />
              <code>{name}</code>
            </span>
          ))}
        </div>
      </Panel>
    </main>
  );
}
