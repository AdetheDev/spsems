/**
 * Institutions with their own sign-in page (E1k / R1k). Colours come from
 * institution setup (O2); these are the KWASU sample values.
 */
export type Brand = {
  slug: string;
  name: string;
  short: string;
  /** Small crest for tiles (white background). */
  crest: string;
  /** Large crest for the dark panel's first slide. */
  hero: string;
  /** Panels and headings. */
  panel: string;
  /** Buttons and links. */
  accent: string;
  /** Sign-in photos 2–5 (O3); slide 1 is always the crest. */
  photos: string[];
};

export const INSTITUTIONS: Record<string, Brand> = {
  kwasu: {
    slug: "kwasu",
    name: "Kwara State University",
    short: "KWASU",
    crest: "/brand/kwasu-crest.png",
    hero: "/brand/kwasu-crest-large.png",
    panel: "#023618",
    accent: "#057D38",
    photos: [
      "/brand/campus/senate.jpg",
      "/brand/campus/library.jpg",
      "/brand/campus/lecture-theatre.jpg",
      "/brand/campus/convocation.jpg",
    ],
  },
};

/**
 * The design tokens re-pointed at an institution's colours. Ink becomes the
 * panel colour and the greys become tints of it, matching E1k exactly:
 * muted 75% (#416852), strong border 22% (#C7D3CC), border 11% (#E3E9E6),
 * ground 5% (#F2F5F3).
 */
export function brandTokens({ panel, accent }: { panel: string; accent: string }) {
  const tint = (p: number) => `color-mix(in srgb, ${panel} ${p}%, white)`;
  return {
    "--night": panel,
    "--glow": accent,
    "--color-ink": panel,
    "--color-ink-muted": tint(75),
    "--color-border-strong": tint(22),
    "--color-border": tint(11),
    "--color-ground": tint(5),
    "--color-accent": accent,
    "--color-accent-soft": `color-mix(in srgb, ${accent} 10%, white)`,
  };
}
