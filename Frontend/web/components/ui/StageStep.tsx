import { Icon } from "./Icon";
import styles from "./StageStep.module.css";

export type StageState = "done" | "current" | "upcoming";

/**
 * One step of the project path: proposal, supervision, final evaluation,
 * clearance. Every record shows all four.
 */
export function StageStep({
  number,
  title,
  detail,
  state,
}: {
  number: number;
  title: string;
  detail?: string;
  state: StageState;
}) {
  return (
    <div className={`${styles.step} ${styles[state]}`} aria-current={state === "current" ? "step" : undefined}>
      <span className={styles.node}>
        {state === "done" ? <Icon name="check" size={14} label="Done" /> : number}
      </span>
      <span className={styles.copy}>
        <span className={styles.title}>{title}</span>
        {detail && <span className={styles.detail}>{detail}</span>}
      </span>
    </div>
  );
}
