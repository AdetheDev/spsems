"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Toast } from "@/components/ui/feedback";
import { Avatar, StatusPill, WaitingBadge } from "@/components/ui/badges";
import { PageHeader, Panel } from "@/components/ui/Panel";
import { CLEARED, CYCLE, MORE_UNASSIGNED, SUPERVISOR_LOAD, UNASSIGNED } from "@/lib/admin";
import { AssignDialog, shortName } from "./AssignDialog";
import { PhoneHome } from "./PhoneHome";
import styles from "./CycleOverview.module.css";

const ALL = [...UNASSIGNED, ...MORE_UNASSIGNED];

/**
 * L5: smart matching assigned five (Bisi to Dr. Oyelaran, Chika to Dr. Okoro,
 * Kunle's co-supervisor Dr. Abdullahi, Femi and Musa to Mr. Tijani). The loads
 * here give the L5 frame's numbers: 43, 44, 32, 19 and 14.
 */
const MATCHED_COUNT = 5;
export const MATCHED: Record<string, string> = { p1: "GO", p2: "YT", p4: "YT", s2: "AO", s3: "IA" };

function oldest(days: number) {
  if (days === 0) return "Sent today";
  return days === 1 ? "1 day oldest" : `${days} days oldest`;
}


/**
 * Review links: ?state=assign opens C2 (choosing for Solar dryer);
 * ?state=assign-pg opens C2m (two supervisors for Ifeoma Nwosu's MSc);
 * ?state=assigned opens C1b (assigned to Dr. Oyelaran, toast showing);
 * ?state=settled opens C1c (the same, toast gone).
 */
export function CycleOverviewFromUrl() {
  const state = useSearchParams().get("state");
  const after = state === "assigned" || state === "settled";
  return (
    <CycleOverview
      key={state ?? ""}
      startAssigned={after ? { p1: "GO" } : {}}
      startToast={state === "assigned"}
      startChoosing={state === "assign" ? "p1" : state === "assign-pg" ? "p5" : null}
      phone={{
        // AP2 / AP4 sheets, AP3 / AP5 after them
        startSheet: state === "assign" ? "q1" : state === "assign-pg" ? "q2" : null,
        startDone: state === "assigned" || state === "assign-pg" ? 1 : state === "assigned-pg" ? 2 : 0,
      }}
    />
  );
}

/**
 * C1 Admin / Cycle overview: who still needs a supervisor, and how loaded each
 * supervisor is. C1b: after an assignment the row leaves the list, the counts
 * move and a toast confirms it.
 */
export function CycleOverview({
  startAssigned = {},
  startToast = false,
  startChoosing = null,
  matched = false,
  phone,
}: {
  startAssigned?: Record<string, string>;
  startToast?: boolean;
  startChoosing?: string | null;
  /** L5: after smart matching's suggestions were approved (only the low-confidence one is left). */
  matched?: boolean;
  /** Review links for the phone home (AP1–AP5). */
  phone?: { startSheet: string | null; startDone: number };
}) {
  const [choosing, setChoosing] = useState<string | null>(startChoosing);
  const [assigned, setAssigned] = useState<Record<string, string>>(startAssigned);
  const [toast, setToast] = useState<string | null>(() => {
    if (matched) return startToast ? `${MATCHED_COUNT} students assigned. Students and supervisors are notified.` : null;
    const first = Object.entries(startAssigned)[0];
    return first && startToast ? message(first[0], first[1]) : null;
  });

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(t);
  }, [toast]);

  function message(projectId: string, initials: string) {
    const p = ALL.find((u) => u.id === projectId)!;
    const names = initials.split("+").map((i) => shortName(SUPERVISOR_LOAD.find((l) => l.initials === i)!.name));
    return names.length > 1
      ? `${names[0]} and ${names[1]} assigned to ${p.student}. All three are notified.`
      : `${names[0]} assigned to ${p.student}. Both are notified.`;
  }

  /** initials: one supervisor, or main and co-supervisor joined with "+". */
  function assign(projectId: string, initials: string) {
    setAssigned((a) => ({ ...a, [projectId]: initials }));
    setToast(message(projectId, initials));
  }

  const count = Object.keys(assigned).length;
  const c = { ...CYCLE, unassigned: CYCLE.unassigned - count };
  const load = SUPERVISOR_LOAD.map((s) => ({
    ...s,
    students: s.students + Object.values(assigned).filter((i) => i.split("+").includes(s.initials)).length,
  }));
  const waiting = UNASSIGNED.filter((p) => !assigned[p.id]);

  return (
    <>
      {/* AP1–AP5, AP10: the phone home has its own layout */}
      <PhoneHome
        key={`${phone?.startSheet}-${phone?.startDone}`}
        matched={matched}
        startSheet={phone?.startSheet ?? null}
        startDone={phone?.startDone ?? 0}
      />
      <div className={styles.desktop}>
      {choosing && (
        <AssignDialog
          key={choosing}
          project={ALL.find((p) => p.id === choosing)!}
          load={load}
          onClose={() => setChoosing(null)}
          onAssign={(initials) => {
            assign(choosing, initials.join("+"));
            setChoosing(null);
          }}
        />
      )}
      {toast && (
        <div className={styles.toast}>
          <Toast>{toast}</Toast>
        </div>
      )}
      <PageHeader
        title="Cycle overview"
        description={`${c.session} final-year projects. Proposal window closes ${c.closes}.`}
        actions={
          <div className={styles.actions}>
            <Button variant="secondary" size="lg">
              Download report
            </Button>
            <Button size="lg" href="/admin/matching">
              Assign supervisors
            </Button>
            {/* C1 only: C1b and C1c (after an assignment) show the first two buttons */}
            {!count && (
              <Button variant="quiet" size="lg" href="/admin/students">
                Student lists
              </Button>
            )}
          </div>
        }
      />

      <section className={styles.hero} aria-label="This cycle">
        <span className={styles.glow} aria-hidden="true" />
        <p className={styles.kicker}>
          {c.department}, {c.session} cycle
        </p>
        <p className={styles.figure}>
          <strong>{c.unassigned}</strong>
          <span>unassigned</span>
        </p>
        <p className={styles.heroLine}>Need a supervisor before {c.closes}</p>
        <dl className={styles.stats}>
          <div className={styles.stat}>
            <dt>Projects this cycle</dt>
            <dd>{c.projects}</dd>
          </div>
          <div className={styles.stat}>
            <dt>Waiting 7+ days</dt>
            <dd>{c.waiting7}</dd>
          </div>
          <div className={styles.stat}>
            <dt>Cleared for binding</dt>
            <dd>
              {c.cleared} of {c.projects}
            </dd>
          </div>
        </dl>
      </section>

      <div className={styles.columns}>
        <div className={styles.stack}>
          <Panel
            title="Supervisor load"
            description={`Students assigned against the department cap of ${c.cap}, and the longest current wait`}
          >
            <div className={styles.loadBody}>
              <ul className={styles.loadList}>
                {load.map((s) => {
                  const near = s.students >= c.nearCap;
                  return (
                    <li key={s.name} className={styles.loadRow}>
                      <Avatar initials={s.initials} tone={s.tone} />
                      <span className={styles.who}>
                        <span className={styles.name}>{s.name}</span>
                        <span className={styles.caption}>
                          {s.students} of {c.cap} students
                        </span>
                      </span>
                      <span
                        className={styles.bar}
                        role="meter"
                        aria-label={`${s.name}: ${s.students} of ${c.cap} students`}
                        aria-valuemin={0}
                        aria-valuemax={c.cap}
                        aria-valuenow={s.students}
                      >
                        <span
                          className={near ? styles.near : undefined}
                          style={{ width: `${Math.min(100, (s.students / c.cap) * 100)}%` }}
                        />
                      </span>
                      <span className={styles.waitCell}>
                        <WaitingBadge days={s.oldestDays} label={oldest(s.oldestDays)} />
                      </span>
                    </li>
                  );
                })}
              </ul>
              <p className={styles.caption}>
                Amber bars mark supervisors at {c.nearCap} or more students. Assign new projects to supervisors with
                spare capacity.
              </p>
            </div>
          </Panel>
        </div>

        <div className={styles.stack}>
          <Panel>
            {/* C1: heading and the smart-matching button. C1b (after an assignment): heading only */}
            <header className={`${styles.needsHead} ${count ? styles.needsHeadPlain : ""}`}>
              <div className={styles.heading}>
                <h2 className={styles.title}>Needs a supervisor</h2>
                <p className={styles.caption}>
                  {matched
                    ? `${c.unassigned} project. The engine was not confident; choose a supervisor manually`
                    : `${c.unassigned} projects. Proposals are waiting until one is assigned`}
                </p>
              </div>
              {!count && (
                <Button variant="secondary" size="lg" block href="/admin/matching">
                  Suggest with smart matching
                </Button>
              )}
            </header>
            <ul className={styles.list}>
              {waiting.map((p) => (
                <li key={p.id} className={styles.item}>
                  <span className={styles.copy}>
                    <span className={styles.name}>{p.title}</span>
                    <span className={styles.caption}>
                      {p.student}, area: {matched && p.id === "p3" ? "accessibility, mobile" : p.area}
                    </span>
                  </span>
                  <Button
                    variant="secondary"
                    size="lg"
                    onClick={() => setChoosing(p.id)}
                    aria-label={`Assign a supervisor to ${p.title}`}
                  >
                    Assign
                  </Button>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="Ready for clearance" description="Last cycle, for reference">
            <div className={styles.clearBody}>
              {CLEARED.map((r) => (
                <div key={r.id} className={styles.cleared}>
                  <span className={styles.copy}>
                    <span className={styles.name}>{r.title}</span>
                    <span className={styles.caption}>
                      {r.student}, signed {r.signed}
                    </span>
                  </span>
                  <StatusPill status="approved" />
                  <Button variant="quiet" size="lg" href="/admin/clearance">
                    View record
                  </Button>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>
      </div>
    </>
  );
}
