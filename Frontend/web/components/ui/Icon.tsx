import type { CSSProperties } from "react";

/** Names match the SVG files in public/icons (exported from the Figma icon row). */
export type IconName =
  | "alert" | "announce" | "attach" | "back" | "bell" | "calendar" | "check"
  | "chevron" | "chevron-down" | "clock" | "cycles" | "evaluations" | "eye" | "file" | "home"
  | "lock" | "mail" | "menu" | "message" | "offline" | "people" | "phone"
  | "plus" | "present" | "progress" | "projects" | "proposal" | "reports"
  | "risk" | "search" | "send" | "sign" | "spark" | "upload" | "user";

type Props = {
  name: IconName;
  /** Rendered size in px. The source icons are 20px. */
  size?: number;
  /** Accessible name. Leave out for decorative icons next to a text label. */
  label?: string;
  className?: string;
};

/**
 * Draws an icon in the current text colour, using the SVG as a mask,
 * so icons follow the theme and their parent's colour.
 */
export function Icon({ name, size = 20, label, className }: Props) {
  const style = {
    width: size,
    height: size,
    flex: "none",
    display: "inline-block",
    backgroundColor: "currentColor",
    mask: `url(/icons/${name}.svg) center / contain no-repeat`,
    WebkitMask: `url(/icons/${name}.svg) center / contain no-repeat`,
  } satisfies CSSProperties;

  return label ? (
    <span role="img" aria-label={label} className={className} style={style} />
  ) : (
    <span aria-hidden="true" className={className} style={style} />
  );
}
