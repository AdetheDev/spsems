/**
 * The Legend Labs interlocking double-L mark with its signature vermilion dot.
 * Uses currentColor for the strokes so it adapts seamlessly to light and dark modes without CSS filter hacks.
 */
export function LabsMark({ size = 14 }: { size?: number }) {
  const height = Math.round((size * 25) / 16);
  return (
    <svg width={size} height={height} viewBox="0 0 16 25" fill="none" aria-hidden="true">
      <path d="M6 0L8.8 2.8V14.3H6V0Z" fill="currentColor" />
      <path d="M6 18.5H8.8V22.2H16L13.2 25H6V18.5Z" fill="currentColor" />
      <path d="M0 5.8L2.8 3V15H13.2L10.4 17.8H0V5.8Z" fill="currentColor" />
      <circle cx="1.4" cy="23.6" r="1.4" fill="#e5432d" />
    </svg>
  );
}
