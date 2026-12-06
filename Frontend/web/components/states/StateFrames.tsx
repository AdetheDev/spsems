"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { StatusPill } from "@/components/ui/badges";
import { Toast } from "@/components/ui/feedback";
import { Panel } from "@/components/ui/Panel";
import styles from "./StateFrames.module.css";

/** S6 Coordinator / Clearance issued: the clearance panel once a record is signed. */
export function ClearanceIssued({
  student = "Amaka Obi",
  title = "Clinic appointment reminder study",
  date = "20 Oct",
}: {
  student?: string;
  title?: string;
  date?: string;
}) {
  return (
    <Panel title="Clearance" description={`${student}, ${title}`}>
      <div className={styles.body}>
        <p className={styles.cleared}>
          <StatusPill status="approved" />
          <span>Cleared for binding on {date}. The signed record is ready to download.</span>
        </p>
        <Button className={styles.fit}>Download clearance record (PDF)</Button>
      </div>
    </Panel>
  );
}

/**
 * S7 Coordinator / Supervisor at capacity: picking someone at the cap keeps the
 * choice visible (amber edge) and offers the two ways forward.
 */
export function AtCapacity({
  project = "Hostel complaint tracker",
  student = "Musa Garba",
  supervisor = "Prof. Samuel Eze",
  short = "Prof. Eze",
  cap = 45,
  onChooseOther,
  onRequest,
}: {
  project?: string;
  student?: string;
  supervisor?: string;
  short?: string;
  cap?: number;
  onChooseOther?: () => void;
  onRequest?: () => void;
}) {
  return (
    <Panel title="Assign a supervisor" description={`${project}, ${student}`}>
      <div className={styles.body}>
        <label className={styles.atCap}>
          <input type="radio" name="at-cap" defaultChecked />
          <span className={styles.copy}>
            <span className={styles.name}>{supervisor}</span>
            <span className={styles.caption}>
              {cap} of {cap} students. At the department cap.
            </span>
          </span>
        </label>
        <p className={styles.warning} role="alert">
          <Icon name="alert" size={20} />
          <span>
            {short} is at the cap of {cap}. Assigning another student needs the Head of Department&rsquo;s approval,
            or choose a supervisor with spare capacity.
          </span>
        </p>
        <div className={styles.actions}>
          <Button variant="secondary" onClick={onChooseOther}>
            Choose someone else
          </Button>
          <Button onClick={onRequest}>Request HoD approval</Button>
        </div>
      </div>
    </Panel>
  );
}

/** S9 Any role / No access to record. Names no personal data. */
export function NoAccess({ backHref = "/supervisor/students", backLabel = "Back to my students" }: { backHref?: string; backLabel?: string }) {
  return (
    <Panel title="Project record">
      <div className={styles.empty}>
        <Icon name="people" size={32} className={styles.emptyIcon} />
        <h2 className={styles.emptyTitle}>This record belongs to another department</h2>
        <p className={styles.emptyText}>
          Only the student, their supervisor and the project office can open it. Ask the project office if you need
          access.
        </p>
        <Button variant="secondary" href={backHref}>
          {backLabel}
        </Button>
      </div>
    </Panel>
  );
}

/** The three state frames as Figma shows them: 720 wide, padding 32, a note under each. */
export function StateGallery() {
  const [requested, setRequested] = useState(false);
  return (
    <div className={styles.gallery}>
      <section className={styles.frame} aria-label="S6 Clearance issued">
        <ClearanceIssued />
        <div className={styles.toast}>
          <Toast>Clearance issued. Amaka can download her record.</Toast>
        </div>
        <p className={styles.note}>Success. Toast reuses the action verb (&ldquo;Clearance issued&rdquo;) and names who can act next.</p>
      </section>

      <section className={styles.frame} aria-label="S7 Supervisor at capacity">
        <AtCapacity onRequest={() => setRequested(true)} />
        {requested && (
          <div className={styles.toast}>
            <Toast>HoD approval requested. You will be told when Prof. Ade Lawal answers.</Toast>
          </div>
        )}
        <p className={styles.note}>
          Edge case. Capacity rule (45) comes from the sample department policy and is a hypothesis to confirm.
        </p>
      </section>

      <section className={styles.frame} aria-label="S9 No access to record">
        <NoAccess />
        <p className={styles.note}>
          Permission edge case. Role-scoped access supports NDPA obligations (research S24); names no personal data.
        </p>
      </section>
    </div>
  );
}
