"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import type { Brand } from "@/lib/institutions";
import styles from "./BrandSlides.module.css";

/** Each picture shows for 6 seconds (O3). */
const SLIDE_MS = 6000;

/** E1k slideshow behind the dark panel. ?slide=N holds slide N still (review links). */
export function BrandSlides({ brand }: { brand: Brand }) {
  return (
    <Suspense fallback={<Slides brand={brand} start={0} />}>
      <SlidesFromUrl brand={brand} />
    </Suspense>
  );
}

function SlidesFromUrl({ brand }: { brand: Brand }) {
  const param = Number(useSearchParams().get("slide"));
  const held = param >= 1 && param <= brand.photos.length + 1;
  return <Slides key={param} brand={brand} start={held ? param - 1 : 0} held={held} />;
}

function Slides({ brand, start, held }: { brand: Brand; start: number; held?: boolean }) {
  const count = brand.photos.length + 1;
  const [shown, setShown] = useState(start);
  const [paused, setPaused] = useState(!!held);

  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setInterval(() => setShown((s) => (s + 1) % count), SLIDE_MS);
    return () => window.clearInterval(t);
  }, [paused, count]);

  return (
    <>
      <div className={styles.slides} aria-hidden="true">
        <div className={`${styles.slide} ${shown === 0 ? styles.on : ""}`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- local image */}
          <img className={styles.hero} src={brand.hero} alt="" />
        </div>
        {brand.photos.map((src, i) => (
          <div key={src} className={`${styles.slide} ${shown === i + 1 ? styles.on : ""}`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- local image */}
            <img className={styles.photo} src={src} alt="" />
            <span className={styles.tint} />
          </div>
        ))}
      </div>
      <div className={styles.marks} role="group" aria-label="Sign-in pictures">
        {Array.from({ length: count }, (_, i) => (
          <button
            key={i}
            type="button"
            aria-label={`Show picture ${i + 1} of ${count}`}
            aria-current={i === shown}
            onClick={() => {
              setShown(i);
              setPaused(true);
            }}
          />
        ))}
      </div>
    </>
  );
}
