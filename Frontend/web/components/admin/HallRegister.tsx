"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { DarkToast, ToastSpot } from "@/components/ui/feedback";
import { PhoneFooter, PhoneNav } from "@/components/ui/Phone";
import { BUILDINGS, HALLS, type Hall } from "@/lib/admin";
import styles from "./HallRegister.module.css";

const SAMPLE_NEW: Hall = {
  name: "Seminar room C",
  building: "Environmental Science",
  seats: 24,
  projector: true,
  addedBy: "Project office",
};

/** Review links: ?state=add opens C4b / AP13; ?state=saved shows C4c / AP14. */
export function HallRegisterFromUrl() {
  const state = useSearchParams().get("state");
  return <HallRegister key={state ?? ""} startAdding={state === "add"} startSaved={state === "saved"} />;
}

/**
 * C4 Admin / Hall register: the only rooms the coordinator can give to
 * presentation panels. AP12 on phones (a card list, Add hall pinned below).
 * Saving a hall (C4b / AP13) adds it at the top with a "New" chip and a dark toast.
 */
export function HallRegister({ startAdding = false, startSaved = false }: { startAdding?: boolean; startSaved?: boolean }) {
  const [adding, setAdding] = useState(startAdding);
  const [added, setAdded] = useState<Hall | null>(startSaved ? SAMPLE_NEW : null);
  const [toast, setToast] = useState(startSaved);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(false), 6000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const halls = added ? [added, ...HALLS] : HALLS;

  return (
    <>
      {adding && (
        <AddHallDialog
          onClose={() => setAdding(false)}
          onSave={(h) => {
            setAdded(h);
            setAdding(false);
            setToast(true);
          }}
        />
      )}
      {toast && added && (
        <ToastSpot>
          <DarkToast title="Hall saved">{added.name} is now in the coordinator&rsquo;s hall list.</DarkToast>
        </ToastSpot>
      )}

      <PhoneNav href="/admin" title="Halls" label="Back to home" />

      <header className={styles.head}>
        <div className={styles.heading}>
          <h1 className={styles.title}>Halls for presentations</h1>
          <p className={styles.lede}>
            <span className={styles.wide}>
              Rooms registered here are the only ones the project coordinator can assign panels to. Mark dates a hall
              is not free.
            </span>
            <span className={styles.narrow}>
              Only halls registered here can be given to presentation panels. Mark the dates a hall is not free.
            </span>
          </p>
        </div>
        <span className={styles.wide}>
          <Button size="lg" onClick={() => setAdding(true)}>
            Add hall
          </Button>
        </span>
      </header>

      <section className={styles.panel} aria-labelledby="halls-title">
        <header className={styles.panelHead}>
          <h2 id="halls-title" className={styles.panelTitle}>
            Registered halls
          </h2>
          <p className={styles.caption}>{halls.length} halls in the Faculty of Science</p>
        </header>
        <table className={styles.table}>
          <thead>
            <tr>
              <th className={styles.cHall}>Hall</th>
              <th className={styles.cBuilding}>Building</th>
              <th className={styles.cSeats}>Seats</th>
              <th className={styles.cProjector}>Projector</th>
              <th className={styles.cFree}>Not free</th>
              <th>Added by</th>
            </tr>
          </thead>
          <tbody>
            {halls.map((h) => (
              <tr key={h.name}>
                <th scope="row" className={styles.hallName}>
                  {h.name}
                </th>
                <td>{h.building}</td>
                <td>{h.seats}</td>
                <td>
                  <ProjectorChip yes={h.projector} />
                </td>
                <td>{h.notFree ?? "-"}</td>
                <td>{h.addedBy}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* AP12: one white card, rows split by lines */}
      <ul className={styles.cards} aria-label="Registered halls">
        {halls.map((h) => (
          <li key={h.name} className={styles.card}>
            <span className={styles.cardCopy}>
              <span className={styles.cardName}>{h.name}</span>
              <span className={styles.caption}>
                {h.building}, {h.seats} seats{h.notFree ? `. Not free ${h.notFree}` : ""}
              </span>
            </span>
            {h === added ? (
              <span className={`${styles.chip} ${styles.chipNew}`}>New</span>
            ) : (
              <span className={`${styles.chip} ${h.projector ? styles.chipYes : styles.chipNo}`}>
                {h.projector ? "Projector" : "No projector"}
              </span>
            )}
          </li>
        ))}
      </ul>

      <PhoneFooter>
        <Button size="lg" block onClick={() => setAdding(true)}>
          Add hall
        </Button>
      </PhoneFooter>
    </>
  );
}

function ProjectorChip({ yes }: { yes: boolean }) {
  return (
    <span className={`${styles.projector} ${yes ? styles.chipYes : styles.chipNo}`}>
      <span className={styles.dot} />
      {yes ? "Yes" : "No"}
    </span>
  );
}

/** C4b Admin / Add hall (AP13 on phones: a sheet from the bottom). */
function AddHallDialog({ onClose, onSave }: { onClose: () => void; onSave: (h: Hall) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [hall, setHall] = useState({ name: SAMPLE_NEW.name, building: SAMPLE_NEW.building, seats: "24", notFree: "", projector: true });

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const set = (k: keyof typeof hall) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setHall((h) => ({ ...h, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby="add-hall-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
    >
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          if (!hall.name.trim()) return;
          onSave({
            name: hall.name.trim(),
            building: hall.building,
            seats: Number(hall.seats) || 0,
            projector: hall.projector,
            notFree: hall.notFree.trim() || undefined,
            addedBy: "Project office",
          });
        }}
      >
        <span className={styles.handle} aria-hidden="true" />
        <h2 id="add-hall-title" className={styles.dialogTitle} tabIndex={-1} autoFocus>
          Add a hall
        </h2>
        <label className={styles.field}>
          <span className={styles.label}>Hall name</span>
          <input className={styles.input} value={hall.name} onChange={set("name")} required />
        </label>
        <label className={styles.field}>
          <span className={styles.label}>Building</span>
          <span className={styles.selectWrap}>
            <select className={styles.input} value={hall.building} onChange={set("building")}>
              {BUILDINGS.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
            <Icon name="chevron-down" size={16} className={styles.chevron} />
          </span>
        </label>
        <label className={styles.field}>
          <span className={styles.label}>Seats</span>
          <input className={styles.input} inputMode="numeric" value={hall.seats} onChange={set("seats")} />
        </label>
        <label className={styles.field}>
          <span className={styles.label}>Dates it is not free</span>
          <input className={styles.input} placeholder="None" value={hall.notFree} onChange={set("notFree")} />
        </label>
        <label className={styles.check}>
          <input type="checkbox" checked={hall.projector} onChange={set("projector")} />
          <span className={styles.box} aria-hidden="true">
            <Icon name="check" size={16} />
          </span>
          Has a projector
        </label>
        <div className={styles.buttons}>
          <Button variant="secondary" className={styles.cancel} onClick={() => ref.current?.close()}>
            Cancel
          </Button>
          <Button type="submit" className={styles.save}>
            Save hall
          </Button>
        </div>
      </form>
    </dialog>
  );
}
