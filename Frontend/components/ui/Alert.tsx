import type { ReactNode } from "react";
import styles from "./Alert.module.css";

export function Alert({
  children,
  tone = "error",
  id,
}: {
  children: ReactNode;
  tone?: "error" | "info";
  id?: string;
}) {
  return (
    <p
      id={id}
      className={`${styles.alert} ${tone === "error" ? styles.error : styles.info}`}
      role={tone === "error" ? "alert" : "status"}
    >
      {children}
    </p>
  );
}
