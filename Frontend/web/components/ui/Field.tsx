import { useId, type ComponentProps } from "react";
import styles from "./Field.module.css";

type Props = {
  label: string;
  /** Help text under the field. Replaced by the error when there is one. */
  help?: string;
  error?: string;
} & Omit<ComponentProps<"input">, "id">;

/**
 * Persistent label, help nearby, error in place. The value is kept after a
 * failed check, so validate on submit and pass `error` back in.
 */
export function Field({ label, help, error, className, ...input }: Props) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error ?? help;

  return (
    <div className={`${styles.field} ${className ?? ""}`}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <input
        id={id}
        className={`${styles.input} ${error ? styles.invalid : ""}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? noteId : undefined}
        {...input}
      />
      {note && (
        <p id={noteId} className={error ? styles.error : styles.help}>
          {note}
        </p>
      )}
    </div>
  );
}
