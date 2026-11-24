"use client";

import { useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import { normalizeOtpInput } from "@/lib/auth/otp";
import styles from "./OtpInput.module.css";

type Props = {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
};

export function OtpInput({
  value,
  onChange,
  length = 6,
  disabled = false,
  invalid = false,
  describedBy,
}: Props) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, index) => value[index] ?? "");

  function setDigit(index: number, raw: string) {
    // A full code can arrive via paste or one-time-code autofill.
    const normalized = normalizeOtpInput(raw, length);
    if (normalized.length > 1) {
      onChange(normalized);
      refs.current[Math.min(normalized.length, length - 1)]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = normalized;
    onChange(next.join(""));
    if (normalized && index < length - 1) refs.current[index + 1]?.focus();
  }

  function handleKeyDown(
    index: number,
    event: KeyboardEvent<HTMLInputElement>,
  ) {
    switch (event.key) {
      case "Backspace": {
        event.preventDefault();
        const next = [...digits];
        if (next[index]) {
          next[index] = "";
          onChange(next.join(""));
        } else if (index > 0) {
          next[index - 1] = "";
          onChange(next.join(""));
          refs.current[index - 1]?.focus();
        }
        break;
      }
      case "Delete": {
        event.preventDefault();
        const next = [...digits];
        next[index] = "";
        onChange(next.join(""));
        break;
      }
      case "ArrowLeft": {
        event.preventDefault();
        refs.current[Math.max(index - 1, 0)]?.focus();
        break;
      }
      case "ArrowRight": {
        event.preventDefault();
        refs.current[Math.min(index + 1, length - 1)]?.focus();
        break;
      }
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();
    const pasted = normalizeOtpInput(
      event.clipboardData.getData("text"),
      length,
    );
    if (!pasted) return;
    onChange(pasted);
    refs.current[Math.min(pasted.length, length - 1)]?.focus();
  }

  return (
    <div
      className={styles.group}
      role="group"
      aria-label={`${length}-digit verification code`}
      aria-describedby={describedBy}
    >
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(element) => {
            refs.current[index] = element;
          }}
          className={`${styles.box} ${invalid ? styles.invalid : ""}`}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          maxLength={index === 0 ? length : 1}
          value={digit}
          disabled={disabled}
          aria-label={`Digit ${index + 1} of ${length}`}
          aria-invalid={invalid || undefined}
          onChange={(event) => setDigit(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={handlePaste}
          onFocus={(event) => event.target.select()}
        />
      ))}
    </div>
  );
}
