import { labsHref } from "@/lib/labs-url";
import styles from "./LabsGateway.module.css";

type Props = {
  mode?: "access" | "password";
};

/**
 * Replaces direct console login: SPSEMS Console (and every other product console) is entered
 * exclusively through Legend Labs using a one-time SHA-256 handoff session.
 */
export function LabsGateway({ mode = "access" }: Props) {
  const isPassword = mode === "password";
  const href = isPassword ? labsHref("/forgot-password") : labsHref("/overview");

  return (
    <div className={styles.wrap}>
      <div className={styles.eyebrow}>
        <span className={styles.dot} aria-hidden="true" />
        Legend Labs Single Sign-On
      </div>

      <div className={styles.heading}>
        <h1>{isPassword ? "Manage your password in Legend Labs" : "Open this console from Legend Labs"}</h1>
        <p>
          {isPassword
            ? "Direct sign-in is disabled on product consoles. Reset your password or manage two-step sign-in on your Legend Labs account."
            : "Direct console sign-in has been removed. Sign in to Legend Labs once, then launch SPSEMS Console from your workspace sidebar or project page."}
        </p>
      </div>

      <ol className={styles.steps} aria-label="How to open the console">
        <li>
          <span className={styles.stepNum} aria-hidden="true">1</span>
          <div>
            <strong>Sign in to Legend Labs</strong>
            <span>Use your team account and two-step verification.</span>
          </div>
        </li>
        <li>
          <span className={styles.stepNum} aria-hidden="true">2</span>
          <div>
            <strong>Launch SPSEMS Console</strong>
            <span>Click “Switch to SPSEMS Console” in the sidebar or on the project page.</span>
          </div>
        </li>
      </ol>

      <div className={styles.actions}>
        <a href={href} className={styles.primary}>
          {isPassword ? "Reset password in Legend Labs" : "Continue to Legend Labs"}
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12h14" />
            <path d="m13 6 6 6-6 6" />
          </svg>
        </a>
        {!isPassword ? (
          <a href={labsHref("/sign-in")} className={styles.secondary}>
            Go to Legend Labs sign-in
          </a>
        ) : null}
      </div>

      <p className={styles.meta}>
        Handoff links use a single-use 256-bit code that expires in 60 seconds and never touches a server log.
      </p>
    </div>
  );
}
