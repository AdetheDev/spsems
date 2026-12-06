import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { StatusPill } from "@/components/ui/badges";
import { Panel } from "@/components/ui/Panel";
import { PhoneFooter, PhoneNav } from "@/components/ui/Phone";
import { CLEARANCE_RECORD as R } from "@/lib/admin";
import styles from "./ClearanceRecord.module.css";

/**
 * C3 Admin / Clearance record: every signature on a cleared project, who gave
 * it and when. AP6 is the phone version (one card of ticks, download pinned).
 */
export function ClearanceRecord() {
  return (
    <>
      <PhoneNav href="/admin" title="Clearance record" label="Back to home" />

      <Link href="/admin" className={styles.back}>
        <Icon name="back" size={16} />
        Cycle overview
      </Link>

      <header className={styles.head}>
        <div className={styles.heading}>
          <h1 className={styles.title}>{R.title}</h1>
          <p className={styles.lede}>
            {R.student}, {R.department}. {R.session} cycle.
          </p>
        </div>
        <span className={styles.wideStatus}>
          <StatusPill status="approved" />
        </span>
        <span className={styles.phoneStatus}>
          <StatusPill status="approved" label="Cleared for binding" />
        </span>
        <span className={styles.download}>
          <Button size="lg">Download clearance record (PDF)</Button>
        </span>
      </header>

      <div className={styles.columns}>
        <Panel
          title="Signatures"
          description="Each decision is recorded with the person, role and date"
          className={styles.signatures}
        >
          <p className={styles.phoneDescription}>Each decision is recorded with the person, role and date.</p>
          <ul className={styles.rows}>
            {R.signatures.map((s) => (
              <li key={s.stage} className={styles.row}>
                <span className={styles.stage}>
                  <span className={styles.check}>
                    <Icon name="check" size={16} />
                  </span>
                  <span className={styles.stageName}>{s.stage}</span>
                </span>
                <span className={styles.copy}>
                  <span className={styles.value}>{s.value}</span>
                  <span className={styles.phoneValue}>{s.phoneValue}</span>
                  <span className={styles.who}>
                    {s.who}
                    <span className={styles.phoneDate}>, {s.date}</span>
                  </span>
                </span>
                <span className={styles.date}>{s.date}</span>
              </li>
            ))}
          </ul>
        </Panel>

        <div className={styles.side}>
          <Panel title="Project path" className={styles.path}>
            <ol className={styles.steps}>
              {R.path.map((p) => (
                <li key={p.title} className={styles.step}>
                  <span className={styles.node}>
                    <Icon name="check" size={14} />
                  </span>
                  <span className={styles.stepCopy}>
                    <span className={styles.stepTitle}>{p.title}</span>
                    <span className={styles.who}>{p.detail}</span>
                  </span>
                </li>
              ))}
            </ol>
          </Panel>

          <Panel
            title="Data on this record"
            description="Visible to the student, supervisor and coordinator only"
            className={styles.data}
          >
            <ul className={styles.dataList}>
              {R.data.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
            {/* AP6: one paragraph (the CSS cut the text; wording from C3) */}
            <p className={styles.phoneData}>
              Visible to the student, supervisor and coordinator only. Kept for 5 years after graduation, then
              deleted.
            </p>
          </Panel>
        </div>
      </div>

      <PhoneFooter>
        <Button variant="secondary" size="lg" block>
          Download clearance record
        </Button>
      </PhoneFooter>
    </>
  );
}
