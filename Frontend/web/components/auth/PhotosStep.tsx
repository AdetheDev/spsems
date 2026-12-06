"use client";

import { useRef, useState, type CSSProperties } from "react";
import styles from "./setup.module.css";

export type Photo = { id: string; src: string; caption: string };

/**
 * O3: the sign-in slideshow preview and the five pictures. The crest is always
 * first; the four photos can be dragged into a new order. Choosing a picture
 * shows it in the preview; choosing the one already shown replaces it (OM3:
 * "Tap a picture to replace it").
 */
export function PhotosStep({
  crest,
  name,
  panel,
  photos,
  setPhotos,
  agreed,
  setAgreed,
  error,
}: {
  crest: string;
  name: string;
  panel: string;
  photos: Photo[];
  setPhotos: (p: Photo[]) => void;
  agreed: boolean;
  setAgreed: (v: boolean) => void;
  error?: string;
}) {
  // 0 is the crest; O3 shows picture 2 selected.
  const [shown, setShown] = useState(1);
  const [dragging, setDragging] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const photo = shown > 0 ? photos[shown - 1] : null;

  function choose(i: number) {
    if (i === shown && i > 0) fileRef.current?.click();
    else setShown(i);
  }

  function replace(file: File | undefined) {
    if (!file || shown === 0) return;
    const next = [...photos];
    next[shown - 1] = { ...next[shown - 1], id: `${next[shown - 1].id}-${Date.now()}`, src: URL.createObjectURL(file) };
    setPhotos(next);
  }

  function drop(to: number) {
    if (dragging === null || dragging === to) return;
    const next = [...photos];
    const [moved] = next.splice(dragging, 1);
    next.splice(to, 0, moved);
    setPhotos(next);
    setShown(to + 1);
    setDragging(null);
  }

  return (
    <>
      <div className={styles.block}>
        <p className={styles.label}>Preview</p>
        <div className={styles.slide} style={{ "--panel": panel } as CSSProperties}>
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- local or uploaded file
            <img className={styles.slideImage} src={photo.src} alt="" />
          ) : (
            <span className={styles.slideCrest}>
              {/* eslint-disable-next-line @next/next/no-img-element -- local or uploaded file */}
              <img src={crest} alt="" />
            </span>
          )}
          <span className={styles.slideTint} />
          <div className={styles.slideContent}>
            <p className={styles.slideInstitution}>
              <span className={styles.slideCrestTile}>
                {/* eslint-disable-next-line @next/next/no-img-element -- local or uploaded file */}
                <img src={crest} alt="" />
              </span>
              {name}
            </p>
            <p className={styles.slideHeadline}>Every final-year project, from proposal to clearance.</p>
            <span className={styles.slideDots}>
              {[0, 1, 2, 3, 4].map((i) => (
                <span key={i} className={i === shown ? styles.dotOn : undefined} />
              ))}
            </span>
          </div>
        </div>
        <p className={`${styles.help} ${styles.wideOnly}`}>
          Each picture shows for 6 seconds. We darken them so the sign-in text stays readable.
        </p>
        <p className={`${styles.help} ${styles.narrowOnly}`}>
          Photo {shown + 1} of 5: {photo ? photo.caption : "Crest"}. Each shows for 6 seconds, darkened so text stays
          readable.
        </p>
      </div>

      <div className={styles.block}>
        <p className={styles.label}>Your five pictures</p>
        <ol className={styles.thumbs}>
          <li>
            <button
              type="button"
              className={`${styles.thumb} ${styles.thumbCrest} ${shown === 0 ? styles.thumbOn : ""}`}
              style={{ background: panel }}
              onClick={() => choose(0)}
              aria-pressed={shown === 0}
              aria-label="Show 1, crest, in the preview"
            >
              <span className={styles.thumbNumber}>1</span>
              {/* eslint-disable-next-line @next/next/no-img-element -- local or uploaded file */}
              <img src={crest} alt="" />
            </button>
            <span className={`${styles.help} ${styles.thumbCaption}`}>1 Crest</span>
          </li>
          {photos.map((p, i) => (
            <li
              key={p.id}
              draggable
              onDragStart={() => setDragging(i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => drop(i)}
              onDragEnd={() => setDragging(null)}
              className={dragging === i ? styles.thumbDragging : undefined}
            >
              <button
                type="button"
                className={`${styles.thumb} ${shown === i + 1 ? styles.thumbOn : ""}`}
                onClick={() => choose(i + 1)}
                aria-pressed={shown === i + 1}
                aria-label={
                  shown === i + 1
                    ? `Replace ${i + 2}, ${p.caption.toLowerCase()}`
                    : `Show ${i + 2}, ${p.caption.toLowerCase()}, in the preview`
                }
              >
                <span className={styles.thumbNumber}>{i + 2}</span>
                {/* eslint-disable-next-line @next/next/no-img-element -- local or uploaded file */}
                <img src={p.src} alt="" />
              </button>
              <span className={`${styles.help} ${styles.thumbCaption}`}>
                {i + 2} {p.caption}
              </span>
            </li>
          ))}
        </ol>
        <p className={`${styles.help} ${styles.wideOnly}`}>
          JPG or PNG, landscape, at least 1600 pixels wide, up to 5 MB each. Drag to change the order.
        </p>
        <p className={`${styles.help} ${styles.narrowOnly}`}>
          JPG or PNG, landscape, at least 1600 pixels wide, up to 5 MB each. Tap a picture to replace it; hold and drag
          to reorder.
        </p>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png"
          className={styles.hidden}
          onChange={(e) => {
            replace(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>

      <div className={styles.block}>
        <label className={styles.permission}>
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "permission-note" : undefined}
          />
          We own these pictures, or have permission to use them.
        </label>
        {error && (
          <p id="permission-note" className={styles.error}>
            {error}
          </p>
        )}
      </div>
    </>
  );
}
