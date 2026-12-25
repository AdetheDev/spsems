/**
 * The SPSEMS dot-and-dash pipeline mark. Strokes follow currentColor; the final node uses the
 * active theme accent colour.
 */
export function SpsemsMark({ width = 22 }: { width?: number }) {
  return (
    <svg
      width={width}
      height={(width * 6.28) / 42}
      viewBox="0 0 42 6.28"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="3.14" cy="3.14" r="3.14" fill="currentColor" />
      <rect x="6.28" y="2.55" width="5.5" height="1.18" fill="currentColor" />
      <circle cx="14.92" cy="3.14" r="3.14" fill="currentColor" />
      <rect x="18.06" y="2.55" width="5.88" height="1.18" fill="currentColor" />
      <circle cx="27.08" cy="3.14" r="3.14" fill="currentColor" />
      <rect x="30.22" y="2.55" width="5.5" height="1.18" fill="currentColor" />
      <circle cx="38.86" cy="3.14" r="3.14" fill="var(--color-primary)" />
    </svg>
  );
}
