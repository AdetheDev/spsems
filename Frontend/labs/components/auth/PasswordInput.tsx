"use client";

import { useState, type InputHTMLAttributes } from "react";
import styles from "./AuthForm.module.css";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { id: string };

/** Password box with the Show/Hide toggle used across the auth forms. */
export function PasswordInput({ id, ...inputProps }: Props) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={`${styles.input} ${styles.inputWithAction}`}>
      <input id={id} type={visible ? "text" : "password"} {...inputProps} />
      <button
        type="button"
        className={styles.inputAction}
        onClick={() => setVisible((v) => !v)}
        aria-pressed={visible}
        aria-controls={id}
      >
        {visible ? "Hide" : "Show"}
      </button>
    </div>
  );
}
