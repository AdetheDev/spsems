"use client";

import { useRef, useState, type CSSProperties } from "react";
import { Icon } from "@/components/ui/Icon";
import { CREST_PALETTE, INK, SETUP_COLOURS, contrast, type ColourKey } from "@/lib/setup";
import styles from "./setup.module.css";

export type Crest = { src: string; name: string; details: string };
export type Colours = Record<ColourKey, string>;

const HEX = /^#?([0-9a-f]{6})$/i;
const normalise = (v: string) => {
  const m = HEX.exec(v.trim());
  return m ? `#${m[1].toUpperCase()}` : null;
};

/** O2 / O2b: crest upload, the three colours (one open for editing) and the sign-in preview. */
export function CrestStep({
  crest,
  setCrest,
  colours,
  setColours,
  shortName,
  name,
  initialEdit,
}: {
  crest: Crest;
  setCrest: (c: Crest) => void;
  colours: Colours;
  setColours: (c: Colours) => void;
  shortName: string;
  /** Full institution name: the phone preview's header uses it (OM2). */
  name: string;
  initialEdit?: ColourKey;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState<ColourKey | null>(initialEdit ?? null);

  function onFile(file: File | undefined) {
    if (!file) return;
    const src = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const type = file.type === "image/svg+xml" ? "SVG" : "PNG";
      setCrest({ src, name: file.name, details: `${type} · ${img.naturalWidth} × ${img.naturalHeight} px` });
    };
    img.src = src;
  }

  return (
    <>
      <div className={styles.block}>
        <p className={styles.label} id="crest-label">
          Crest
        </p>
        <div className={styles.file} aria-labelledby="crest-label" role="group">
          <span className={styles.crestTile}>
            {/* eslint-disable-next-line @next/next/no-img-element -- local or uploaded file */}
            <img src={crest.src} alt="" />
          </span>
          <span className={styles.fileText}>
            <span className={styles.fileName}>{crest.name}</span>
            <span className={styles.help}>{crest.details}</span>
          </span>
          <button type="button" className={styles.textAction} onClick={() => fileRef.current?.click()}>
            Replace
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/svg+xml"
            className={styles.hidden}
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </div>
        <p className={styles.help}>PNG or SVG with a clear or white background, at least 400 pixels tall.</p>
      </div>

      <div className={styles.block}>
        <p className={styles.label}>Colours from your crest</p>
        <ul className={styles.colours}>
          {SETUP_COLOURS.map((c) => {
            const hex = colours[c.key];
            const open = editing === c.key;
            return (
              <li key={c.key}>
                <div className={styles.colour}>
                  <span className={styles.swatch} style={{ background: hex }} />
                  <span className={styles.colourText}>
                    <span className={styles.colourRole}>{c.role}</span>
                    <span className={styles.help}>
                      {hex}, {hex === c.hex ? c.detail : "chosen by you"}
                    </span>
                  </span>
                  {!open && (
                    <button
                      type="button"
                      className={styles.textAction}
                      onClick={() => setEditing(c.key)}
                      aria-label={`Change ${c.role.toLowerCase()} colour`}
                    >
                      Change
                    </button>
                  )}
                </div>
                {open && (
                  <ColourEditor
                    key={c.key}
                    initial={hex}
                    whiteText={c.whiteText}
                    panel={colours.panel}
                    label={c.role}
                    onCancel={() => setEditing(null)}
                    onSave={(v) => {
                      setColours({ ...colours, [c.key]: v });
                      setEditing(null);
                    }}
                  />
                )}
              </li>
            );
          })}
        </ul>
        <p className={styles.help}>Change any colour before you continue. We check each one stays easy to read.</p>
      </div>

      <div className={styles.block}>
        <p className={styles.label}>Preview</p>
        <div
          className={styles.preview}
          style={{ "--panel": colours.panel, "--button": colours.button } as CSSProperties}
          aria-label="Sign-in page preview"
          role="img"
        >
          <div className={styles.previewPanel}>
            <span className={styles.crestTile}>
              {/* eslint-disable-next-line @next/next/no-img-element -- local or uploaded file */}
              <img src={crest.src} alt="" />
            </span>
            <span className={styles.previewShort}>{shortName}</span>
            <span className={styles.previewName}>{name}</span>
          </div>
          <div className={styles.previewForm}>
            <p className={styles.previewTitle}>Sign in</p>
            <div className={styles.previewInput}>Email, matric or staff number</div>
            <div className={styles.previewActions}>
              <span className={styles.previewButton}>Sign in</span>
              <span className={styles.previewLink}>Forgot password?</span>
            </div>
          </div>
        </div>
        <p className={styles.help}>How your sign-in page looks with these colours.</p>
      </div>
    </>
  );
}

/**
 * O2b "Colour editor" (desktop): opens under the colour, inline.
 * OM2b (phone): the same editor as a bottom sheet over a scrim, with a title,
 * a short explanation and labelled fields. One component, restyled by CSS.
 */
function ColourEditor({
  initial,
  whiteText,
  panel,
  label,
  onSave,
  onCancel,
}: {
  initial: string;
  whiteText: boolean;
  panel: string;
  label: string;
  onSave: (hex: string) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const hex = normalise(draft);
  const score = hex ? contrast(hex, whiteText ? "#FFFFFF" : INK) : 0;
  const ok = !!hex && score >= 4.5;
  const what = whiteText ? "white text" : "dark text";

  return (
    <div
      className={styles.editor}
      style={{ "--panel": panel } as CSSProperties}
      onKeyDown={(e) => e.key === "Escape" && onCancel()}
    >
      <span className={styles.scrim} onClick={onCancel} aria-hidden="true" />
      <div className={styles.sheet} role="group" aria-label={`Change ${label.toLowerCase()} colour`}>
        <span className={styles.handle} aria-hidden="true" />
        <h2 className={styles.sheetTitle}>{label}</h2>
        <p className={styles.sheetText}>
          Pick a colour from your crest or type your own. We check that{" "}
          {whiteText ? "white text and links on it stay" : "dark text on it stays"} easy to read.
        </p>
        <div className={styles.pick}>
          <label className={styles.codeField}>
            <span className={styles.sheetLabel}>Colour code</span>
            <span className={styles.hexBox}>
              <span className={styles.hexSwatch} style={{ background: hex ?? "transparent" }} />
              <input
                className={styles.hexInput}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                aria-label={`${label} colour, as a hex code`}
                spellCheck={false}
                maxLength={7}
              />
            </span>
          </label>
          <div className={styles.chips} role="group" aria-label="From your crest">
            <span className={styles.chipsLabel}>From your crest</span>
            <span className={styles.chipRow}>
              {CREST_PALETTE.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`${styles.chip} ${hex === c ? styles.chipOn : ""}`}
                  onClick={() => setDraft(c)}
                  aria-label={c}
                  aria-pressed={hex === c}
                >
                  <span style={{ background: c }} />
                </button>
              ))}
            </span>
          </div>
        </div>

        <p className={`${styles.check} ${ok ? "" : styles.checkBad}`} role="status">
          <Icon name={ok ? "check" : "alert"} size={16} />
          {!hex
            ? "Enter a colour like #057D38."
            : ok
              ? `Easy to read: ${what} on it scores ${score.toFixed(1)} to 1 (needs 4.5).`
              : `Hard to read: ${what} on it scores ${score.toFixed(1)} to 1 (needs 4.5). Try a ${whiteText ? "darker" : "lighter"} shade.`}
        </p>

        <div className={styles.editorButtons}>
          <button type="button" className={styles.save} disabled={!ok} onClick={() => hex && onSave(hex)}>
            Save colour
          </button>
          <button type="button" className={styles.cancel} onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
