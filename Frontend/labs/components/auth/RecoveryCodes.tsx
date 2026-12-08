"use client";

import { useState } from "react";
import styles from "./AuthForm.module.css";
import own from "./TwoStep.module.css";

type Props = { codes: string[]; title: string; onDone: () => void };

/** Recovery codes, shown once: copy or download them, then confirm they're saved. */
export function RecoveryCodes({ codes, title, onDone }: Props) {
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const text = `Legend Labs recovery codes. Each works once.\n\n${codes.join("\n")}\n`;

  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: "legend-labs-recovery-codes.txt" });
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className={styles.form}>
      <div className={styles.heading}>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.subtitle}>
          If you lose your phone, each code lets you sign in once. This is the only time they&apos;re
          shown: keep them somewhere safe, such as a password manager.
        </p>
      </div>

      <div className={own.codes}>
        <ul className={own.codeList} aria-label="Recovery codes">
          {codes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <div className={own.row}>
          <button type="button" className={own.small} onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}>
            {copied ? "Copied" : "Copy"}
          </button>
          <button type="button" className={own.small} onClick={download}>
            Download
          </button>
        </div>
      </div>

      <label className={own.check}>
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
        I&apos;ve saved my recovery codes
      </label>

      <button type="button" className={styles.submit} disabled={!saved} onClick={onDone}>
        Continue
      </button>
    </div>
  );
}
