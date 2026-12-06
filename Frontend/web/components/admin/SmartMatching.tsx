"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Avatar } from "@/components/ui/badges";
import { PageHeader, Panel } from "@/components/ui/Panel";
import { PhoneFooter, PhoneHead, PhoneNav } from "@/components/ui/Phone";
import { MATCHING as M, SUGGESTIONS } from "@/lib/admin";
import styles from "./SmartMatching.module.css";

type Stage = "idle" | "training" | "suggestions";

/** Review links: ?state=training (L2 / AP8, held still) or ?state=suggestions (L3 / AP9). */
export function SmartMatchingFromUrl() {
  const state = useSearchParams().get("state");
  const stage: Stage = state === "training" || state === "suggestions" ? state : "idle";
  return <SmartMatching key={stage} start={stage} hold={stage === "training"} />;
}

/**
 * L1 Admin / Smart matching: what the engine reads and never reads, its five
 * steps, and the students waiting. "Train model and suggest assignments" runs
 * it (L2, progress through the steps), then L3 lists each suggestion to tick.
 * AP7–AP9 are the phone versions (the progress is a sheet over AP7).
 */
export function SmartMatching({ start = "idle", hold = false }: { start?: Stage; hold?: boolean }) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>(start);
  const [progress, setProgress] = useState(start === "training" ? 0.607 : 0);

  // Training: the bar fills over a few seconds in this prototype (about 2 minutes for real)
  useEffect(() => {
    if (stage !== "training" || hold) return;
    const t = window.setInterval(() => {
      setProgress((p) => {
        if (p >= 1) {
          window.clearInterval(t);
          setStage("suggestions");
          return 1;
        }
        return Math.min(1, p + 0.05);
      });
    }, 200);
    return () => window.clearInterval(t);
  }, [stage, hold]);

  if (stage === "suggestions") {
    return (
      <Suggestions
        onDiscard={() => setStage("idle")}
        onApprove={(n) => router.push(`/admin/matching/approved?count=${n}`)}
      />
    );
  }

  const training = stage === "training";
  // Steps 1–2 done, 3 (Train) active while the bar is under 80%, then 4 (Assign)
  const active = training ? (progress < 0.8 ? 2 : 3) : -1;
  const left = Math.max(1, Math.round((1 - progress) * 2.5));

  return (
    <>
      <PhoneHead title="Smart matching">
        Suggests a supervisor for each student from their approved topic and each supervisor&rsquo;s expertise.
        Nothing changes until you approve.
      </PhoneHead>

      <div className={styles.wide}>
        <PageHeader
          title="Smart matching"
          description="Suggests a supervisor for each student from their approved topic and each supervisor's expertise. You review every suggestion; nothing changes until you approve."
        />
      </div>

      <div className={styles.columns}>
        <Panel
          title="Matching engine"
          description={
            training
              ? "Training model v4. You can leave this page; you will be notified when suggestions are ready."
              : M.model
          }
          actions={
            <span className={`${styles.tag} ${training ? styles.tagTraining : styles.tagReady}`}>
              <span className={styles.dot} />
              {training ? "Training" : "Ready"}
            </span>
          }
          className={styles.engine}
        >
          <div className={styles.body}>
            <div className={styles.inputs}>
              <div className={styles.box}>
                <h3 className={styles.boxTitle}>Uses</h3>
                <ul className={styles.items}>
                  {M.uses.map((u) => (
                    <li key={u.wide}>
                      <Icon name="check" size={16} className={styles.check} />
                      {u.wide}
                    </li>
                  ))}
                </ul>
              </div>
              <div className={styles.box}>
                <h3 className={styles.boxTitle}>Never uses</h3>
                <ul className={styles.items}>
                  {M.neverUses.map((u) => (
                    <li key={u}>
                      <Icon name="lock" size={16} className={styles.lock} />
                      {u}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <ol className={styles.pipeline}>
              {M.steps.map((s, i) => {
                const state = !training
                  ? i === M.steps.length - 1
                    ? styles.stepYou
                    : ""
                  : i < active
                    ? styles.stepDone
                    : i === active
                      ? styles.stepActive
                      : styles.stepLater;
                return (
                  <li key={s.name} className={`${styles.step} ${state}`} aria-current={i === active ? "step" : undefined}>
                    <span className={styles.head}>
                      <span className={styles.node}>{i + 1}</span>
                      <span className={styles.stepName}>{s.name}</span>
                    </span>
                    <span className={styles.stepDetail}>{s.detail}</span>
                  </li>
                );
              })}
            </ol>

            {training && (
              <div className={styles.progress}>
                <div className={styles.progressRow}>
                  <span className={styles.progressLabel}>
                    Step {active + 1} of 5: {active === 2 ? "training on 412 past assignments" : "assigning within capacity"}
                  </span>
                  <span className={styles.caption}>
                    About {left} minute{left === 1 ? "" : "s"} left
                  </span>
                </div>
                <span
                  className={styles.bar}
                  role="progressbar"
                  aria-label="Training"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(progress * 100)}
                >
                  <span style={{ width: `${progress * 100}%` }} />
                </span>
              </div>
            )}

            <div className={styles.actions}>
              {training ? (
                <button type="button" className={styles.busy} disabled>
                  Training…
                </button>
              ) : (
                <Button
                  size="lg"
                  onClick={() => {
                    setProgress(0);
                    setStage("training");
                  }}
                >
                  Train model and suggest assignments
                </Button>
              )}
              <Button variant="quiet" size="lg">
                How the model works
              </Button>
            </div>
            <p className={styles.caption}>Takes about 2 minutes. Runs the training script on the SPSEMS server.</p>
          </div>
        </Panel>

        <div className={styles.side}>
          <Panel title="Waiting for a supervisor" description={`${M.waiting.length} students with approved topics`}>
            <ul className={styles.waiting}>
              {M.waiting.map((w) => (
                <li key={w.name} className={styles.waitRow}>
                  <Avatar initials={w.initials} tone={w.tone} />
                  <span className={styles.copy}>
                    <span className={styles.name}>{w.name}</span>
                    <span className={styles.caption}>{w.topic}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="At-risk watch" description="Refreshed nightly from workflow signals">
            <div className={styles.risk}>
              <span className={styles.copy}>
                <span className={styles.riskTitle}>{M.atRisk.flagged} students flagged</span>
                <span className={styles.caption}>{M.atRisk.detail}</span>
              </span>
              <Button variant="secondary" href="/admin/matching/at-risk">
                Review
              </Button>
            </div>
          </Panel>
        </div>
      </div>

      {/* AP7: three cards */}
      <div className={styles.phone}>
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>{M.waiting.length} students waiting</h2>
          <p className={styles.muted}>{M.phoneModel}</p>
          <Button
            size="lg"
            block
            onClick={() => {
              setProgress(0);
              setStage("training");
            }}
          >
            Suggest assignments
          </Button>
          <p className={styles.caption}>Takes about 2 minutes.</p>
        </section>
        <section className={`${styles.card} ${styles.listCard}`}>
          <h2 className={styles.cardTitle}>What it uses</h2>
          <ul className={styles.phoneItems}>
            {M.uses.map((u) => (
              <li key={u.phone}>
                <Icon name="check" size={18} className={styles.check} />
                {u.phone}
              </li>
            ))}
          </ul>
        </section>
        <section className={`${styles.card} ${styles.listCard}`}>
          <h2 className={styles.cardTitle}>What it never uses</h2>
          <ul className={styles.phoneItems}>
            {M.neverUses.map((u) => (
              <li key={u}>
                <Icon name="lock" size={18} className={styles.lock} />
                {u}
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* AP8: the work shows in a sheet over AP7 */}
      {training && (
        <div className={styles.sheetLayer}>
          <div className={styles.sheet} role="dialog" aria-modal="true" aria-labelledby="finding-title">
            <span className={styles.handle} aria-hidden="true" />
            <h2 id="finding-title" className={styles.sheetTitle}>
              Finding matches
            </h2>
            <p className={styles.muted}>Reading {M.waiting.length} topics and 5 supervisor profiles.</p>
            <span className={styles.sheetBar} aria-hidden="true">
              <span style={{ width: `${Math.max(progress, 0.05) * 100}%` }} />
            </span>
            <ul className={styles.sheetSteps}>
              <li>
                <Icon name="check" size={18} className={styles.check} />
                Read topics and expertise
              </li>
              <li>
                <Icon name="check" size={18} className={styles.check} />
                Checked each supervisor&rsquo;s load
              </li>
              <li className={styles.sheetActive}>
                <Icon name="clock" size={18} />
                Ranking matches
              </li>
            </ul>
          </div>
        </div>
      )}
    </>
  );
}

/** L3 Admin / Suggested assignments (AP9 on phones). */
function Suggestions({ onDiscard, onApprove }: { onDiscard: () => void; onApprove: (n: number) => void }) {
  const [ticked, setTicked] = useState(SUGGESTIONS.filter((s) => !s.low).map((s) => s.id));
  const toggle = (id: string) => setTicked((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]));
  const n = ticked.length;

  return (
    <>
      <PhoneNav href="/admin/matching" title="Suggestions" label="Back to smart matching" />

      <header className={styles.suggestHead}>
        <div className={styles.heading}>
          <h1 className={styles.title}>{SUGGESTIONS.length} suggestions ready</h1>
          <p className={styles.muted}>
            <span className={styles.wideText}>
              Model v4, trained just now. On last cycle&rsquo;s assignments it agreed with the final human choice 82%
              of the time (sample figure). Low-confidence suggestions are left unticked.
            </span>
            <span className={styles.phoneText}>
              Low-confidence suggestions are left unticked. Approving tells each student and supervisor.
            </span>
          </p>
        </div>
        <span className={styles.headButtons}>
          <Button variant="secondary" size="lg" onClick={onDiscard}>
            Discard
          </Button>
          <Button size="lg" disabled={!n} onClick={() => onApprove(n)}>
            Approve {n} selected
          </Button>
        </span>
      </header>

      <Panel
        title="Review each suggestion"
        description="Approving assigns the student and notifies them and their supervisor. You can change any assignment later."
        className={styles.review}
      >
        <table className={styles.table}>
          <thead>
            <tr>
              <th className={styles.tCheck}>
                <span className="sr-only">Approve</span>
              </th>
              <th className={styles.tStudent}>Student and approved topic</th>
              <th className={styles.tSup}>Suggested supervisor</th>
              <th className={styles.tMatch}>Match</th>
              <th className={styles.tWhy}>Why</th>
              <th>Alternative</th>
            </tr>
          </thead>
          <tbody>
            {SUGGESTIONS.map((s) => (
              <tr key={s.id} className={s.low ? styles.low : undefined}>
                <td>
                  <Tick checked={ticked.includes(s.id)} onChange={() => toggle(s.id)} label={s.student} />
                </td>
                <td>
                  <span className={styles.copy}>
                    <span className={styles.label}>{s.student}</span>
                    <span className={styles.caption}>{s.topic}</span>
                  </span>
                </td>
                <td>
                  <span className={styles.copy}>
                    <span className={styles.label}>{s.supervisor}</span>
                    <span className={`${styles.caption} ${s.sub.startsWith("43") ? styles.attention : ""}`}>
                      {s.sub}
                    </span>
                  </span>
                </td>
                <td>
                  <span className={styles.score}>
                    <span className={styles.scoreBar}>
                      <span style={{ width: `${s.score * 100}%` }} />
                    </span>
                    <span className={styles.label}>{s.score.toFixed(2)}</span>
                  </span>
                </td>
                <td className={styles.why}>{s.why}</td>
                <td>
                  <span className={styles.alt}>
                    <span className={styles.caption}>{s.alternative}</span>
                    <Button variant="quiet" size="lg" className={styles.change}>
                      Change
                    </Button>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className={styles.fairness}>
          <Icon name="people" size={18} />
          After approval no supervisor exceeds 45. Dr. Okoro would reach 43, so the engine prefers others when scores
          are close. Postgraduate students (MSc, PGD, MBA, PhD) get a main supervisor and a co-supervisor.
        </p>
      </Panel>

      {/* AP9: one card per suggestion */}
      <ul className={styles.phoneSuggestions}>
        {SUGGESTIONS.map((s) => (
          <li key={s.id} className={`${styles.sCard} ${s.low ? styles.sLow : ""}`}>
            <div className={styles.sTop}>
              <Tick checked={ticked.includes(s.id)} onChange={() => toggle(s.id)} label={s.student} phone />
              <span className={styles.copy}>
                <span className={styles.name}>{s.student}</span>
                <span className={styles.caption}>{s.topic}</span>
              </span>
              <span className={styles.sChip}>Match {s.score.toFixed(2)}</span>
            </div>
            <div className={styles.sSup}>
              <Icon name="people" size={16} className={styles.mutedIcon} />
              <span className={styles.sSupName}>{s.phoneSupervisor}</span>
              <button type="button" className={styles.sChange}>
                {s.low ? "Choose" : "Change"}
              </button>
            </div>
          </li>
        ))}
      </ul>
      <PhoneFooter>
        <Button size="lg" block disabled={!n} onClick={() => onApprove(n)}>
          Approve {n} selected
        </Button>
      </PhoneFooter>
    </>
  );
}

function Tick({
  checked,
  onChange,
  label,
  phone = false,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  phone?: boolean;
}) {
  return (
    <label className={`${styles.tick} ${phone ? styles.tickPhone : ""}`}>
      <input type="checkbox" checked={checked} onChange={onChange} aria-label={`Approve suggestion for ${label}`} />
      <span className={styles.tickBox} aria-hidden="true">
        <Icon name="check" size={phone ? 16 : 14} />
      </span>
    </label>
  );
}
