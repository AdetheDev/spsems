"use client";

import { useState, type ComponentProps } from "react";
import styles from "./authForm.module.css";

/** Password field with a Show / Hide toggle inside it. */
export function PasswordInput(props: Omit<ComponentProps<"input">, "type" | "className">) {
  const [shown, setShown] = useState(false);
  return (
    <div className={styles.passwordWrap}>
      <input {...props} type={shown ? "text" : "password"} className={styles.input} />
      <button
        type="button"
        className={styles.show}
        onClick={() => setShown((s) => !s)}
        aria-pressed={shown}
        aria-controls={props.id}
      >
        {shown ? "Hide" : "Show"}
      </button>
    </div>
  );
}
