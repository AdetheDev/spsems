"use client";

import { useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import styles from "./OtpInput.module.css";

type Props = {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  disabled?: boolean;
  invalid?: boolean;
  labelledBy?: string;
  describedBy?: string;
};

const digitsOnly = (raw: string, length: number) => raw.replace(/\D/g, "").slice(0, length);

export function OtpInput({
  value,
  onChange,
  length = 6,
  disabled = false,
  invalid = false,
  labelledBy,
  describedBy,
}: Props) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? "");
  const focus = (i: number) => refs.current[Math.max(0, Math.min(i, length - 1))]?.focus();

  function setDigit(index: number, raw: string) {
    const clean = digitsOnly(raw, length);
    // A whole code can arrive at once from one-time-code autofill.
    if (clean.length > 1) {
      onChange(clean);
      focus(clean.length);
      return;
    }
    const next = [...digits];
    next[index] = clean;
    onChange(next.join(""));
    if (clean) focus(index + 1);
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    const next = [...digits];
    switch (event.key) {
      case "Backspace":
        event.preventDefault();
        if (next[index]) {
          next[index] = "";
        } else if (index > 0) {
          next[index - 1] = "";
          focus(index - 1);
        }
        onChange(next.join(""));
        break;
      case "Delete":
        event.preventDefault();
        next[index] = "";
        onChange(next.join(""));
        break;
      case "ArrowLeft":
        event.preventDefault();
        focus(index - 1);
        break;
      case "ArrowRight":
        event.preventDefault();
        focus(index + 1);
        break;
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();
    const pasted = digitsOnly(event.clipboardData.getData("text"), length);
    if (!pasted) return;
    onChange(pasted);
    focus(pasted.length);
  }

  return (
    <div
      className={styles.group}
      role="group"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
    >
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            refs.current[index] = el;
          }}
          className={`${styles.box} ${digit ? styles.filled : ""} ${invalid ? styles.invalid : ""}`}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          maxLength={index === 0 ? length : 1}
          value={digit}
          disabled={disabled}
          aria-label={`Digit ${index + 1} of ${length}`}
          aria-invalid={invalid || undefined}
          onChange={(e) => setDigit(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.target.select()}
        />
      ))}
    </div>
  );
}
