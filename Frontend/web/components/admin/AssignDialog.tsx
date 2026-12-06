"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { CYCLE, type Load, type Unassigned } from "@/lib/admin";
import styles from "./AssignDialog.module.css";

/** "Dr. Grace Oyelaran" → "Dr. Oyelaran". */
export const shortName = (name: string) => {
  const parts = name.split(" ");
  return `${parts[0]} ${parts[parts.length - 1]}`;
};

function waitText(days: number) {
  if (days === 0) return "Oldest wait: none.";
  return days === 1 ? "Oldest wait 1 day." : `Oldest wait ${days} days.`;
}

/**
 * Up to four choices: smart matching's pick first, then the rest by spare
 * capacity. Supervisors at the amber line (42+) are shown but cannot be picked.
 */
function choices(project: Unassigned, load: Load[]) {
  // C2m lists the co-supervisor pick first, as in the frame (GO, YT, IA, AO)
  const pick = load.find((l) => l.initials === (project.coSuggested ?? project.suggested));
  const rest = load.filter((l) => l !== pick).sort((a, b) => a.students - b.students);
  return (pick ? [pick, ...rest] : rest).slice(0, 4);
}

function detailFor(o: Load, project: Unassigned) {
  if (o.students >= CYCLE.nearCap)
    return `${o.students} of ${CYCLE.cap} students, near the cap. ${waitText(o.oldestDays)}`;
  const match = project.matches[o.initials];
  return `${o.students} of ${CYCLE.cap} students. ${match ? `Area match: ${match}.` : "No area match."} ${waitText(o.oldestDays)}`;
}

/**
 * C2 Admin / Assign supervisor, and C2m for postgraduate projects: two picks,
 * the first is the main supervisor, the second the co-supervisor.
 * onAssign gets the initials (main first).
 */
export function AssignDialog({
  project,
  load,
  onAssign,
  onClose,
}: {
  project: Unassigned;
  load: Load[];
  onAssign: (initials: string[]) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  if (project.degree) return <PairDialog dialogRef={ref} project={project} load={load} onAssign={onAssign} onClose={onClose} />;
  return <SingleDialog dialogRef={ref} project={project} load={load} onAssign={onAssign} onClose={onClose} />;
}

type Inner = {
  dialogRef: React.RefObject<HTMLDialogElement | null>;
  project: Unassigned;
  load: Load[];
  onAssign: (initials: string[]) => void;
  onClose: () => void;
};

function useModal(ref: React.RefObject<HTMLDialogElement | null>) {
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, [ref]);
}

function SingleDialog({ dialogRef: ref, project, load, onAssign, onClose }: Inner) {
  const options = choices(project, load);
  const [chosen, setChosen] = useState(options.find((o) => o.students < CYCLE.nearCap)?.initials ?? "");
  const pick = options.find((o) => o.initials === chosen);
  useModal(ref);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby="assign-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
    >
      <form
        method="dialog"
        onSubmit={(e) => {
          e.preventDefault();
          if (pick) onAssign([pick.initials]);
        }}
      >
        <header className={styles.header}>
          {/* Opening focus lands on the title (no ring on the first choice); Tab moves into the choices */}
          <h2 id="assign-title" className={styles.title} tabIndex={-1} autoFocus>
            Assign a supervisor
          </h2>
          <p className={styles.description}>
            {project.title}, {project.student}. Area: {project.areaLong}.
          </p>
        </header>

        <fieldset className={styles.options}>
          <legend className="sr-only">Supervisor</legend>
          <p className={styles.caption}>
            Sorted by spare capacity. Research-area match is based on the profile each supervisor keeps.
          </p>
          {options.map((o) => {
            const near = o.students >= CYCLE.nearCap;
            const detail = detailFor(o, project);
            return (
              <label key={o.initials} className={styles.option}>
                <input
                  type="radio"
                  name="supervisor"
                  value={o.initials}
                  checked={chosen === o.initials}
                  disabled={near}
                  onChange={() => setChosen(o.initials)}
                />
                <span className={styles.copy}>
                  <span className={styles.name}>{o.name}</span>
                  <span className={styles.caption}>{detail}</span>
                </span>
              </label>
            );
          })}
        </fieldset>

        <footer className={styles.footer}>
          <p className={styles.caption}>
            {pick
              ? `${project.student.split(" ")[0]} and ${shortName(pick.name)} are both notified.`
              : "Choose a supervisor with spare capacity."}
          </p>
          <Button variant="secondary" onClick={() => ref.current?.close()}>
            Cancel
          </Button>
          <Button type="submit" disabled={!pick}>
            {pick ? `Assign ${shortName(pick.name)}` : "Assign"}
          </Button>
        </footer>
      </form>
    </dialog>
  );
}

/** C2m: main supervisor and co-supervisor for postgraduate work. */
function PairDialog({ dialogRef: ref, project, load, onAssign, onClose }: Inner) {
  const options = choices(project, load);
  // Smart matching's picks start chosen: main, then co-supervisor
  const [picked, setPicked] = useState<string[]>(
    [project.suggested, project.coSuggested].filter((i): i is string => !!i),
  );
  const [last, setLast] = useState(project.coSuggested ?? "");
  const byInitials = (i: string) => options.find((o) => o.initials === i) ?? load.find((l) => l.initials === i)!;
  const [main, co] = picked.map(byInitials);
  useModal(ref);

  function toggle(i: string) {
    setLast(i);
    setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : p.length < 2 ? [...p, i] : [p[0], i]));
  }

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby="assign-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
    >
      <form
        method="dialog"
        onSubmit={(e) => {
          e.preventDefault();
          if (main && co) onAssign([main.initials, co.initials]);
        }}
      >
        <header className={styles.header}>
          <h2 id="assign-title" className={styles.title} tabIndex={-1} autoFocus>
            Assign two supervisors
          </h2>
          <p className={styles.description}>
            {project.title}, {project.student} ({project.degree}). Postgraduate work needs a main supervisor and a
            co-supervisor.
          </p>
        </header>

        <fieldset className={`${styles.options} ${styles.pair}`}>
          <legend className="sr-only">Supervisors</legend>
          <p className={styles.caption}>Choose the main supervisor first, then a co-supervisor from a related area.</p>
          {options.map((o) => {
            const near = o.students >= CYCLE.nearCap;
            const role = main?.initials === o.initials ? "Main supervisor" : co?.initials === o.initials ? "Co-supervisor" : "";
            return (
              <label
                key={o.initials}
                className={`${styles.option} ${role ? styles.picked : ""} ${role && last === o.initials ? styles.lastPicked : ""}`}
              >
                <input
                  type="checkbox"
                  value={o.initials}
                  checked={!!role}
                  disabled={near}
                  onChange={() => toggle(o.initials)}
                  aria-describedby={role ? `role-${o.initials}` : undefined}
                />
                <span className={styles.copy}>
                  <span className={styles.name}>{o.name}</span>
                  <span className={styles.caption}>{detailFor(o, project)}</span>
                </span>
                {role && (
                  <span id={`role-${o.initials}`} className={styles.role}>
                    {role}
                  </span>
                )}
              </label>
            );
          })}
        </fieldset>

        <footer className={styles.footer}>
          <p className={styles.caption}>
            {main && co
              ? `${project.student.split(" ")[0]}, ${shortName(main.name)} and ${shortName(co.name)} are all notified.`
              : main
                ? "Now choose a co-supervisor from a related area."
                : "Choose the main supervisor first."}
          </p>
          <Button variant="secondary" onClick={() => ref.current?.close()}>
            Cancel
          </Button>
          <Button type="submit" disabled={!(main && co)}>
            Assign both
          </Button>
        </footer>
      </form>
    </dialog>
  );
}
