// The SPSEMS dot-and-dash mark. Fill follows currentColor; height scales with width.
export function SpsemsMark({ width = 42 }: { width?: number }) {
  return (
    <svg
      width={width}
      height={(width * 6.28) / 42}
      viewBox="0 0 42 6.28"
      fill="currentColor"
      aria-hidden="true"
    >
      <circle cx="3.14" cy="3.14" r="3.14" />
      <rect x="6.28" y="2.55" width="5.5" height="1.18" />
      <circle cx="14.92" cy="3.14" r="3.14" />
      <rect x="18.06" y="2.55" width="5.88" height="1.18" />
      <circle cx="27.08" cy="3.14" r="3.14" />
      <rect x="30.22" y="2.55" width="5.5" height="1.18" />
      <circle cx="38.86" cy="3.14" r="3.14" />
    </svg>
  );
}
