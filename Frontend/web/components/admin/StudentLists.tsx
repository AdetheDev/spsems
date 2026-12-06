"use client";

import { useState } from "react";
import { STUDENT_LISTS as L } from "@/lib/admin";
import styles from "./StudentLists.module.css";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

/**
 * C7 Admin / Student lists from supervisors: each supervisor's Excel list and
 * a read-only preview of the one chosen, laid out like the spreadsheet.
 */
export function StudentLists() {
  const [open, setOpen] = useState(L.files[0].file);
  const file = L.files.find((f) => f.file === open)!;
  // Only okoro-students.xlsx is filled in as sample data
  const rows = file === L.files[0] ? L.rows : [];

  return (
    <>
      <header className={styles.heading}>
        <h1 className={styles.title}>Student lists from supervisors</h1>
        <p className={styles.lede}>
          Each supervisor&rsquo;s list arrives here and with the coordinator as an Excel file. {L.files.length} of{" "}
          {L.expected} received.
        </p>
      </header>

      <div className={styles.columns}>
        <section className={styles.received} aria-labelledby="received-title">
          <h2 id="received-title" className={styles.cardTitle}>
            Received
          </h2>
          <ul className={styles.files}>
            {L.files.map((f) => (
              <li key={f.file}>
                <button
                  type="button"
                  className={styles.file}
                  aria-pressed={f.file === open}
                  onClick={() => setOpen(f.file)}
                >
                  <span className={styles.xls} aria-hidden="true">
                    XLS
                  </span>
                  <span className={styles.fileCopy}>
                    <span className={styles.fileName}>{f.file}</span>
                    <span className={styles.caption}>
                      {f.supervisor}. {f.students} students, {f.date}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className={styles.missing}>
            {L.missing.supervisor} has not sent a list yet. Due {L.missing.due}.
          </p>
        </section>

        <section className={styles.preview} aria-labelledby="preview-title">
          <h2 id="preview-title" className={styles.cardTitle}>
            {file.file}
          </h2>
          <p className={styles.lede}>{file.students} students</p>
          <div className={styles.sheetWrap}>
            <table className={styles.sheet}>
              <thead>
                <tr>
                  <td className={styles.corner} aria-hidden="true" />
                  {LETTERS.map((l) => (
                    <th key={l} scope="col" className={styles.letter} aria-hidden="true">
                      {l}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className={styles.headerRow}>
                  <td className={styles.num} aria-hidden="true">
                    1
                  </td>
                  {L.header.map((h) => (
                    <th key={h} scope="col" title={h}>
                      {h}
                    </th>
                  ))}
                </tr>
                {rows.map((r, i) => (
                  <tr key={r[0]}>
                    <td className={styles.num} aria-hidden="true">
                      {i + 2}
                    </td>
                    {r.map((cell, j) => (
                      <td key={j} title={cell}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
