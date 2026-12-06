"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { DarkToast, ToastSpot } from "@/components/ui/feedback";
import { CYCLE, PAIR_DETAIL, PHONE_QUEUE, SUPERVISOR_LOAD, type PhoneQueueItem } from "@/lib/admin";
import { shortName } from "./AssignDialog";
import styles from "./PhoneHome.module.css";

const nameOf = (initials: string) => SUPERVISOR_LOAD.find((s) => s.initials === initials)!.name;

const SHORTCUTS: { href: string; icon: IconName; tone: "amber" | "blue"; title: string; detail: string }[] = [
  { href: "/admin/topics", icon: "proposal", tone: "amber", title: "Topics to approve", detail: "6 waiting. Topics close 17 Oct" },
  { href: "/admin/matching/at-risk", icon: "risk", tone: "blue", title: "At-risk students", detail: "4 flagged this week, 1 high" },
  { href: "/admin/clearance", icon: "sign", tone: "blue", title: "Clearance", detail: "1 record ready from last cycle" },
  { href: "/admin/halls", icon: "present", tone: "blue", title: "Halls", detail: "5 registered for presentations" },
];

type Toast = { title: string; detail: string };

/**
 * AP1 Admin (phone) / Home: the dark cycle header, the next project needing a
 * supervisor, the rest of the queue and shortcuts. Assigning opens AP2 (one
 * supervisor) or AP4 (main and co-supervisor for an MSc); AP3 and AP5 follow
 * with a dark toast. AP10 (matched) is what is left after smart matching.
 */
export function PhoneHome({
  matched = false,
  startSheet = null,
  startDone = 0,
}: {
  matched?: boolean;
  /** Review links: open AP2 / AP4 for this queue item. */
  startSheet?: string | null;
  /** Review links: how many of the queue are already assigned (AP3 = 1, AP5 = 2). */
  startDone?: number;
}) {
  // AP10: only Ngozi's low-confidence project is left
  const [queue, setQueue] = useState(() =>
    matched ? PHONE_QUEUE.filter((q) => q.id === "q4") : PHONE_QUEUE.slice(startDone),
  );
  const [sheet, setSheet] = useState<string | null>(startSheet);
  const [toast, setToast] = useState<Toast | null>(() => {
    if (matched) return { title: "5 students assigned", detail: "Each student and supervisor has been told." };
    if (startDone === 1) return toastFor(PHONE_QUEUE[0], ["GO"]);
    if (startDone === 2) return toastFor(PHONE_QUEUE[1], ["IA", "GO"]);
    return null;
  });

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const [next, ...rest] = queue;
  const open = queue.find((q) => q.id === sheet);

  function assign(item: PhoneQueueItem, initials: string[]) {
    setQueue((q) => q.filter((x) => x.id !== item.id));
    setSheet(null);
    setToast(toastFor(item, initials));
  }

  return (
    <div className={styles.home}>
      <header className={styles.header}>
        <span className={styles.glow} aria-hidden="true" />
        <p className={styles.kicker}>
          {CYCLE.department}, {CYCLE.session} cycle
        </p>
        <Link href="/admin/profile" className={styles.me} aria-label="Your profile">
          MA
        </Link>
        <p className={styles.figure}>
          <strong>{queue.length}</strong>
          <span>unassigned</span>
        </p>
        <p className={styles.line}>Need a supervisor before {CYCLE.closes}.</p>
        <dl className={styles.stats}>
          <div>
            <dt>projects</dt>
            <dd>{CYCLE.projects}</dd>
          </div>
          <div>
            <dt>waiting 7+ days</dt>
            <dd>{CYCLE.waiting7}</dd>
          </div>
          <div>
            <dt>cleared</dt>
            <dd>
              {CYCLE.cleared} of {CYCLE.projects}
            </dd>
          </div>
        </dl>
      </header>

      <div className={styles.sheet}>
        {next && (
          <section className={styles.next} aria-labelledby="next-title">
            <p className={styles.label}>Needs a supervisor</p>
            <h2 id="next-title" className={styles.nextTitle}>
              {next.title}
            </h2>
            <p className={styles.muted}>
              {next.student}, {next.degree}
              {next.pair
                ? ", needs two supervisors."
                : matched
                  ? `. Area: ${next.area}. No good match, so choose yourself.`
                  : `. Area: ${next.area}.`}
            </p>
            <div className={styles.actions}>
              <Button size="lg" block onClick={() => setSheet(next.id)}>
                Assign
              </Button>
              {!matched && (
                <Button variant="secondary" size="lg" block href="/admin/matching" className={styles.smart}>
                  Use smart matching
                </Button>
              )}
            </div>
          </section>
        )}

        {rest.length > 0 && (
          <section className={styles.section} aria-labelledby="also-title">
            <h2 id="also-title" className={styles.label}>
              Also waiting for a supervisor
            </h2>
            <ul>
              {rest.map((q) => (
                <li key={q.id} className={styles.row}>
                  <span className={styles.avatar}>{q.initials}</span>
                  <span className={styles.copy}>
                    <span className={styles.strong}>{q.title}</span>
                    <span className={styles.caption}>
                      {q.student}, {q.degree}
                      {q.pair ? ", needs two supervisors" : `, ${q.area}`}
                    </span>
                  </span>
                  <button
                    type="button"
                    className={styles.assign}
                    onClick={() => setSheet(q.id)}
                    aria-label={`Assign a supervisor to ${q.title}`}
                  >
                    Assign
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className={styles.section} aria-labelledby="shortcuts-title">
          <h2 id="shortcuts-title" className={styles.label}>
            {matched ? "Also in your office" : "Shortcuts"}
          </h2>
          <ul className={styles.shortcuts}>
            {SHORTCUTS.map((s) => (
              <li key={s.href}>
                <Link href={s.href} className={styles.shortcut}>
                  <span className={`${styles.iconBox} ${styles[s.tone]}`}>
                    <Icon name={s.icon} size={18} />
                  </span>
                  <span className={styles.copy}>
                    <span className={styles.strong}>{s.title}</span>
                    <span className={styles.caption}>{s.detail}</span>
                  </span>
                  <Icon name="chevron" size={16} className={styles.chevron} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {open && (
        <AssignSheet key={open.id} item={open} onClose={() => setSheet(null)} onAssign={(i) => assign(open, i)} />
      )}
      {toast && (
        <ToastSpot>
          <DarkToast title={toast.title}>{toast.detail}</DarkToast>
        </ToastSpot>
      )}
    </div>
  );
}

function toastFor(item: PhoneQueueItem, initials: string[]): Toast {
  if (initials.length > 1) {
    return {
      title: `Supervisors assigned to ${item.student}`,
      detail: `${shortName(nameOf(initials[0]))} (main) and ${shortName(nameOf(initials[1]))} (co).`,
    };
  }
  return {
    title: `${shortName(nameOf(initials[0]))} assigned to ${item.student}`,
    detail: `Both have been told. ${item.first} can now send a topic.`,
  };
}

/** AP2 (one supervisor, radio cards) and AP4 (main and co-supervisor). */
function AssignSheet({
  item,
  onClose,
  onAssign,
}: {
  item: PhoneQueueItem;
  onClose: () => void;
  onAssign: (initials: string[]) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const firstOk = item.options?.find((o) => !o.disabled)?.initials ?? "";
  const [chosen, setChosen] = useState(firstOk);
  const [main, setMain] = useState(item.pair?.main ?? "");
  const [co, setCo] = useState(item.pair?.co ?? "");

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const underCap = SUPERVISOR_LOAD.filter((s) => s.students < CYCLE.nearCap);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby="sheet-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
    >
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          if (item.pair) {
            if (main && co && main !== co) onAssign([main, co]);
          } else if (chosen) onAssign([chosen]);
        }}
      >
        <span className={styles.handle} aria-hidden="true" />
        <h2 id="sheet-title" className={styles.sheetTitle} tabIndex={-1} autoFocus>
          {item.pair ? "Assign two supervisors" : "Assign a supervisor"}
        </h2>
        <p className={styles.muted}>
          {item.student}, {item.title}.{" "}
          {item.pair ? `${item.degree}, so a main supervisor and a co-supervisor.` : `${item.degree}, so one supervisor.`}
        </p>

        {item.pair ? (
          <>
            <PairField label="Main supervisor" value={main} onChange={setMain} options={underCap} other={co} />
            <PairField label="Co-supervisor" value={co} onChange={setCo} options={underCap} other={main} />
            <Button type="submit" size="lg" block disabled={!main || !co || main === co}>
              Assign both
            </Button>
          </>
        ) : (
          <>
            <fieldset className={styles.options}>
              <legend className="sr-only">Supervisor</legend>
              {item.options!.map((o) => (
                <label key={o.initials} className={`${styles.option} ${o.disabled ? styles.disabled : ""}`}>
                  <input
                    type="radio"
                    name="supervisor"
                    value={o.initials}
                    checked={chosen === o.initials}
                    disabled={o.disabled}
                    onChange={() => setChosen(o.initials)}
                  />
                  <span className={styles.copy}>
                    <span className={styles.strong}>{nameOf(o.initials)}</span>
                    <span className={styles.caption}>{o.detail}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <Button type="submit" size="lg" block disabled={!chosen}>
              Assign {chosen ? shortName(nameOf(chosen)) : ""}
            </Button>
          </>
        )}
      </form>
    </dialog>
  );
}

function PairField({
  label,
  value,
  onChange,
  options,
  other,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { initials: string; name: string }[];
  other: string;
}) {
  const id = `pair-${label.replace(/\W/g, "")}`;
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.fieldLabel}>
        {label}
      </label>
      <span className={styles.selectWrap}>
        <select id={id} className={styles.select} value={value} onChange={(e) => onChange(e.target.value)}>
          {options.map((o) => (
            <option key={o.initials} value={o.initials} disabled={o.initials === other}>
              {o.name}
            </option>
          ))}
        </select>
        <Icon name="chevron-down" size={16} className={styles.selectIcon} />
      </span>
      <p className={styles.caption}>{PAIR_DETAIL[value] ?? ""}</p>
    </div>
  );
}
