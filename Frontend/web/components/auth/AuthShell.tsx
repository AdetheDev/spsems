import Link from "next/link";
import type { ReactNode } from "react";
import { brandTokens, type Brand } from "@/lib/institutions";
import { BrandSlides } from "./BrandSlides";
import styles from "./AuthShell.module.css";

/** Four stage circles from the E1 frame (centres and radius in px). */
const ART_R = 47;
const ART_NODES = [
  [76, 64],
  [250, 120],
  [424, 177],
  [598, 234],
] as const;
/** Links run from the edge of one circle to the edge of the next. */
const ART_LINKS = ART_NODES.slice(1).map(([x2, y2], i) => {
  const [x1, y1] = ART_NODES[i];
  const len = Math.hypot(x2 - x1, y2 - y1);
  const dx = ((x2 - x1) / len) * ART_R;
  const dy = ((y2 - y1) / len) * ART_R;
  return [x1 + dx, y1 + dy, x2 - dx, y2 - dy] as const;
});

/** White-on-dark version of the SPSEMS mark used on the sign-in panels. */
function NightLogo() {
  return (
    <Link href="/sign-in" className={styles.logo} aria-label="SPSEMS">
      {/* E1 "Path mark": four 16px nodes joined by 14.4 × 3.2 links (107.2 × 16) */}
      <svg className={styles.desktopMark} width="107.2" height="16" viewBox="0 0 107.2 16" aria-hidden="true">
        <g className={styles.logoStages}>
          <rect x="16" y="6.4" width="14.4" height="3.2" />
          <rect x="46.4" y="6.4" width="14.4" height="3.2" />
          <rect x="76.8" y="6.4" width="14.4" height="3.2" />
          <circle cx="8" cy="8" r="8" />
          <circle cx="38.4" cy="8" r="8" />
          <circle cx="68.8" cy="8" r="8" />
        </g>
        <circle cx="99.2" cy="8" r="8" fill="currentColor" />
      </svg>
      {/* R1 phone mark: 8px nodes 16px apart, 8 × 2 links, first three blue */}
      <svg className={styles.phoneMark} width="56" height="8" viewBox="0 0 56 8" aria-hidden="true">
        <g fill="#1d5fbf">
          <rect x="8" y="3" width="8" height="2" />
          <rect x="24" y="3" width="8" height="2" />
          <rect x="40" y="3" width="8" height="2" />
          <circle cx="4" cy="4" r="4" />
          <circle cx="20" cy="4" r="4" />
          <circle cx="36" cy="4" r="4" />
        </g>
        <circle cx="52" cy="4" r="4" fill="currentColor" />
      </svg>
      <span>SPSEMS</span>
    </Link>
  );
}

/** E1k: the institution's crest tile and name in place of the SPSEMS mark. */
function BrandLogo({ brand }: { brand: Brand }) {
  return (
    <Link href={`/sign-in/${brand.slug}`} className={`${styles.logo} ${styles.brandLogo}`}>
      <span className={styles.brandTile}>
        {/* eslint-disable-next-line @next/next/no-img-element -- small local image */}
        <img src={brand.crest} alt="" />
      </span>
      <span>{brand.name}</span>
    </Link>
  );
}

/**
 * Two-panel layout for sign-in and sign-up (E1, E2).
 * Desktop: dark story panel on the left, form on the right.
 * Phone (R1): short dark header, then the form on a sheet.
 */
export function AuthShell({
  headline,
  intro,
  aside,
  art = "top",
  wide,
  plainOnPhone,
  staff,
  artTop,
  glowTop,
  colours,
  brand,
  children,
}: {
  headline: string;
  intro?: string;
  /** Extra content at the bottom of the dark panel (desktop only). */
  aside?: ReactNode;
  /**
   * Where the stage-circle drawing sits in the dark panel. "foot" keeps it a
   * fixed distance from the bottom, for panels that grow with a long form (O1–O4).
   */
  art?: "top" | "bottom" | "foot";
  /** Wider form column for the sign-up forms. */
  wide?: boolean;
  /** Phones show only the form, full screen (R0, R2): no dark header. */
  plainOnPhone?: boolean;
  /** Staff sign-up frames place the drawing slightly differently from the student one. */
  staff?: boolean;
  /** Per-role drawing and light positions (px from the top of the panel). */
  artTop?: number;
  glowTop?: number;
  /** Institution colours for the dark panel (O4): panel background, and the light and last circle. */
  colours?: { panel: string; accent: string };
  /**
   * Institution sign-in (E1k): its colours on every token, its crest and name
   * in the logo, the large crest as the panel's first slide, no SPSEMS art.
   */
  brand?: Brand;
  children: ReactNode;
}) {
  return (
    <div
      className={`theme-light ${styles.shell} ${wide ? styles.wide : ""} ${plainOnPhone ? styles.plainOnPhone : ""} ${brand ? styles.branded : ""}`}
      style={
        (brand
          ? brandTokens(brand)
          : colours && {
              "--night": colours.panel,
              "--glow": colours.accent,
              // OM4: the phone page takes a 5% tint of the panel colour
              "--color-ground": `color-mix(in srgb, ${colours.panel} 5%, white)`,
            }) as React.CSSProperties | undefined
      }
    >
      <section
        className={`${styles.story} ${art !== "top" ? styles.artBottom : ""} ${art === "foot" ? styles.artFoot : ""} ${staff ? styles.staffArt : ""}`}
        style={
          {
            ...(artTop !== undefined && { "--art-top": `${artTop}px` }),
            ...(glowTop !== undefined && { "--glow-top": `${glowTop}px` }),
          } as React.CSSProperties
        }
      >
        <span className={styles.glow} aria-hidden="true" />
        {brand && <BrandSlides brand={brand} />}
        {brand ? <BrandLogo brand={brand} /> : <NightLogo />}
        <svg className={styles.art} viewBox="0 0 560 260" aria-hidden="true">
          {ART_LINKS.map(([x1, y1, x2, y2]) => (
            <line key={x1} x1={x1} y1={y1} x2={x2} y2={y2} />
          ))}
          {ART_NODES.map(([cx, cy], i) => (
            <circle key={cx} cx={cx} cy={cy} r={ART_R} className={i === 3 ? styles.artLast : undefined} />
          ))}
        </svg>
        <div className={styles.storyText}>
          <h1 className={styles.headline}>{headline}</h1>
          {intro && <p className={styles.intro}>{intro}</p>}
        </div>
        {aside && <div className={styles.aside}>{aside}</div>}
      </section>
      <main className={styles.formSide}>
        <div className={styles.formColumn}>{children}</div>
      </main>
    </div>
  );
}

/** Numbered list in the dark panel (the four stages, or what happens next). */
export function StoryList({ items, title }: { items: string[]; title?: string }) {
  return (
    <div className={styles.storyList}>
      {title && <p className={styles.storyListTitle}>{title}</p>}
      <ol>
        {items.map((item, i) => (
          <li key={item}>
            <span className={styles.storyNum}>{i + 1}</span>
            {item}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** E1k panel footer: room for the slide marks (drawn by BrandSlides), and "Powered by SPSEMS". */
export function BrandFooter() {
  return (
    <div className={styles.brandFooter}>
      <span className={styles.poweredBy}>Powered by SPSEMS</span>
    </div>
  );
}
