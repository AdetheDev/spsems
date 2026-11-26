import { ConsoleNav } from "@/components/ConsoleNav";
import styles from "./layout.module.css";

export default function ConsoleLayout({ children }: LayoutProps<"/">) {
  return (
    <div className={styles.shell}>
      <ConsoleNav />
      <main className={styles.main}>{children}</main>
    </div>
  );
}
