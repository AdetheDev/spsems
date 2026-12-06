"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import styles from "./Splash.module.css";

const STAGES = ["Proposal", "Supervision", "Evaluation", "Clearance"];

/** Total opening, then the panel slides into the sign-in screen (E0a–E0e, E0). */
const PLAY_MS = 3600;
const EXIT_MS = 450;

/**
 * Splash (E0): the four project stages light up one by one, the line between
 * them draws in, and the SPSEMS name rises. Click or press any key to skip.
 */
export function Splash() {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const left = useRef(false);

  const leave = useCallback(() => {
    if (left.current) return;
    left.current = true;
    setLeaving(true);
    window.setTimeout(() => router.replace("/sign-in"), EXIT_MS);
  }, [router]);

  useEffect(() => {
    router.prefetch("/sign-in");
    const timer = window.setTimeout(leave, PLAY_MS);
    window.addEventListener("keydown", leave);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", leave);
    };
  }, [leave, router]);

  return (
    <main
      className={`${styles.splash} ${leaving ? styles.leaving : ""}`}
      onClick={leave}
      aria-label="SPSEMS is opening. Click or press any key to continue to sign in."
    >
      <div className={styles.stage}>
        <span className={styles.glow} aria-hidden="true" />
        <ol className={styles.path} aria-hidden="true">
          {STAGES.map((label, i) => (
            <li key={label} className={styles.stop} style={{ "--i": i } as React.CSSProperties}>
              <span className={`${styles.node} ${i === 3 ? styles.nodeLast : ""}`} />
              {i < 3 && <span className={styles.link} />}
              <span className={styles.label}>{label}</span>
            </li>
          ))}
        </ol>
        <h1 className={styles.wordmark}>SPSEMS</h1>
        <p className={styles.tagline}>
          <span className={styles.desktopOnly}>Every final-year project, from proposal to clearance</span>
          <span className={styles.phoneOnly}>Final-year projects, proposal to clearance</span>
        </p>
      </div>
      <button type="button" className={styles.skip} onClick={leave}>
        Skip
      </button>
    </main>
  );
}
