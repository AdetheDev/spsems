"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, type CSSProperties } from "react";
import { Icon } from "@/components/ui/Icon";
import {
  APPEARANCE_KEY,
  DEFAULT_APPEARANCE,
  SCHEMES,
  applyAppearance,
  readAppearance,
  type Appearance,
  type Mode,
  type Scheme,
} from "@/lib/appearance";
import type { Role } from "@/lib/nav";
import styles from "./Appearance.module.css";

/** What the little home screen shows, per role (BA supervisor, R16 student). */
const PREVIEW_TEXT: Partial<Record<Role, { figure: string; unit: string; chip: string; title: string; button: string }>> = {
  supervisor: { figure: "7", unit: "waiting on you", chip: "Oldest 9 days", title: "Review queue", button: "Review" },
  student: { figure: "21", unit: "days", chip: "Changes requested", title: "Revise your proposal", button: "Revise proposal" },
};

const MODES: { id: Mode; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "System" },
];

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

/** BA: light or dark, and the colour scheme, with a light and a dark preview. */
export function AppearancePage({ role }: { role: Role }) {
  // The saved choice lives on this device; the server renders the defaults,
  // then the editor restarts with the saved values once the page is running.
  const saved = useSyncExternalStore(subscribe, () => localStorage.getItem(APPEARANCE_KEY), () => null);
  return <Editor key={saved ?? "default"} role={role} initial={saved ? readAppearance() : DEFAULT_APPEARANCE} />;
}

function Editor({ role, initial }: { role: Role; initial: Appearance }) {
  const router = useRouter();
  const profile = `/${role}/profile`;
  const [choice, setChoice] = useState<Appearance>(initial);
  const scheme = SCHEMES.find((s) => s.id === choice.scheme) ?? SCHEMES[0];
  const text = PREVIEW_TEXT[role] ?? PREVIEW_TEXT.supervisor!;

  function save() {
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify(choice));
    applyAppearance(choice, SCHEMES);
    window.dispatchEvent(new Event("spsems-appearance"));
    router.push(profile);
  }

  return (
    <div className={styles.page}>
      {/* R16 phone nav bar */}
      <div className={styles.phoneHeader}>
        <Link href={profile} className={styles.iconButton} aria-label="Back to profile">
          <Icon name="back" size={22} />
        </Link>
        <span>Appearance</span>
      </div>

      <header className={styles.head}>
        <Link href={profile} className={styles.back}>
          <Icon name="back" size={18} />
          Profile
        </Link>
        <h1 className={styles.title}>Appearance</h1>
        <button type="button" className={styles.save} onClick={save}>
          Save changes
        </button>
      </header>

      <section className={styles.modeRow}>
        <div className={styles.modeText}>
          <h2 className={styles.heading} id="mode-label">
            Light or dark
          </h2>
          <p className={`${styles.caption} ${styles.wideOnly}`}>System follows your device setting.</p>
        </div>
        <div className={styles.modes} role="radiogroup" aria-labelledby="mode-label">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={choice.mode === m.id}
              className={styles.mode}
              onClick={() => setChoice((c) => ({ ...c, mode: m.id }))}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p className={`${styles.caption} ${styles.narrowOnly}`}>System follows your phone setting.</p>
      </section>

      <hr className={styles.divider} />

      <h2 className={`${styles.heading} ${styles.schemeHeading}`} id="scheme-label">
        Colour scheme
      </h2>
      <div className={styles.previewRow}>
        <div className={styles.previews} aria-hidden="true">
          <Preview scheme={scheme} dark={false} text={text} />
          <Preview scheme={scheme} dark text={text} />
        </div>
        <div className={styles.info} aria-live="polite">
          <p className={styles.heading}>{scheme.name}</p>
          <p className={styles.note}>{scheme.note}</p>
        </div>
      </div>

      <div className={styles.grid} role="radiogroup" aria-labelledby="scheme-label">
        {SCHEMES.map((s) => {
          const on = s.id === choice.scheme;
          return (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={on}
              className={styles.tile}
              onClick={() => setChoice((c) => ({ ...c, scheme: s.id }))}
            >
              <span className={styles.dots} aria-hidden="true">
                <span style={{ background: s.accent }} />
                <span style={{ background: s.ink }} />
                <span style={{ background: s.darkAccent }} />
              </span>
              <span className={styles.tileName}>{s.name}</span>
              {on && (
                <span className={styles.tick} aria-hidden="true">
                  <Icon name="check" size={14} />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* R16: Save pinned to the bottom on phones */}
      <div className={styles.actionBar}>
        <p className={styles.caption}>Saved to your account, so every device uses it.</p>
        <button type="button" className={styles.save} onClick={save}>
          Save
        </button>
      </div>
    </div>
  );
}

/** Small "7 waiting on you" home screen in the scheme's light or dark colours. */
function Preview({
  scheme,
  dark,
  text,
}: {
  scheme: Scheme;
  dark: boolean;
  text: { figure: string; unit: string; chip: string; title: string; button: string };
}) {
  const vars = dark
    ? {
        "--p-ground": "#111418",
        "--p-header": "#E7EAEF",
        "--p-on-header": "#111418",
        "--p-accent": scheme.darkAccent,
        "--p-on-accent": "#111418",
        "--p-surface": "#191D24",
        "--p-border": "#2A303A",
        "--p-ink": "#E7EAEF",
        "--p-attention": "#E3A857",
        "--p-attention-soft": "#2D2211",
      }
    : {
        "--p-ground": "#F2F4F7",
        "--p-header": scheme.ink,
        "--p-on-header": "#FFFFFF",
        "--p-accent": scheme.accent,
        "--p-on-accent": "#FFFFFF",
        "--p-surface": "#FFFFFF",
        "--p-border": "#E2E5E9",
        "--p-ink": "#20252F",
        "--p-attention": "#915B13",
        "--p-attention-soft": "#F8EEDC",
      };
  return (
    <div className={styles.preview} style={vars as CSSProperties}>
      <div className={styles.pHeader}>
        <span className={styles.pGlow} />
        <span className={styles.pFigure}>{text.figure}</span>
        <span className={styles.pUnit}>{text.unit}</span>
        {[18, 62, 106].map((x) => (
          <span key={x} className={styles.pLink} style={{ left: `calc(${x} * var(--u))` }} />
        ))}
        <span className={styles.pNodeOn} />
        {[58, 102, 146].map((x) => (
          <span key={x} className={styles.pNode} style={{ left: `calc(${x} * var(--u))` }} />
        ))}
      </div>
      <div className={styles.pCard}>
        <span className={styles.pChip}>{text.chip}</span>
        <span className={styles.pTitle}>{text.title}</span>
        <span className={styles.pButton}>{text.button}</span>
      </div>
    </div>
  );
}
