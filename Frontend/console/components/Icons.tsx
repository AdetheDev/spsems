// 20px line icons from the SPSEMS frames. Stroke follows currentColor.
import type { SVGProps } from "react";

const base: SVGProps<SVGSVGElement> = {
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
};

export const GridIcon = () => (
  <svg {...base}>
    <rect x="4" y="4" width="7" height="7" />
    <rect x="13" y="4" width="7" height="7" />
    <rect x="4" y="13" width="7" height="7" />
    <rect x="13" y="13" width="7" height="7" />
  </svg>
);

export const HomeIcon = () => (
  <svg {...base}>
    <path d="M4 21V9l8-6 8 6v12" />
    <path d="M9 21v-7h6v7" />
  </svg>
);

export const KeyIcon = () => (
  <svg {...base}>
    <circle cx="8" cy="15" r="4" />
    <path d="m11 12 9-8M17 7l3 3" />
  </svg>
);

export const ChatIcon = () => (
  <svg {...base}>
    <path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.5L4 20l1.2-4.4A8.4 8.4 0 1 1 21 11.5Z" />
  </svg>
);

export const DocIcon = () => (
  <svg {...base}>
    <path d="M14 3H6v18h12V7z" />
    <path d="M14 3v4h4M9 12h6M9 16h6" />
  </svg>
);

export const TeamIcon = () => (
  <svg {...base}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M15.5 4.6a3.5 3.5 0 0 1 0 6.8M18 14.3c1.8.9 3 2.9 3 5.7" />
  </svg>
);

export const LockIcon = () => (
  <svg {...base} width={18} height={18} strokeWidth={1.8}>
    <rect x="5" y="11" width="14" height="10" rx="1.5" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
);

export const CheckIcon = () => (
  <svg {...base} width={18} height={18} strokeWidth={2.2}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);

export const DotIcon = () => (
  <svg {...base} width={18} height={18}>
    <circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none" />
  </svg>
);

export const BackIcon = () => (
  <svg {...base} width={18} height={18} strokeWidth={2}>
    <path d="m15 5-7 7 7 7" />
  </svg>
);

export const MenuIcon = () => (
  <svg {...base} width={22} height={22}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </svg>
);

export const CloseIcon = () => (
  <svg {...base} width={22} height={22}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

export const SearchIcon = () => (
  <svg {...base} width={18} height={18}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-4.3-4.3" />
  </svg>
);

export const ChevronDownIcon = () => (
  <svg {...base} width={18} height={18}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

export const ChevronRightIcon = () => (
  <svg {...base} width={16} height={16} strokeWidth={1.6}>
    <path d="m9 5 7 7-7 7" />
  </svg>
);

export const TaskIcon = () => (
  <svg {...base}>
    <rect x="4" y="4" width="16" height="16" rx="1.5" />
    <path d="M4 10h16M4 15h16M10 4v16" />
  </svg>
);

export const SignOutIcon = () => (
  <svg {...base} width={18} height={18}>
    <path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9" />
  </svg>
);

export const SunIcon = () => (
  <svg {...base}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" />
  </svg>
);

export const MoonIcon = () => (
  <svg {...base}>
    <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" />
  </svg>
);

export const PaletteIcon = () => (
  <svg {...base} width={18} height={18}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="9.5" cy="9.5" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="14.5" cy="9.5" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="9.5" cy="14.5" r="1.2" fill="currentColor" stroke="none" />
    <path d="M14.5 14.5a2 2 0 1 0 3 1.7" />
  </svg>
);

export const PlusIcon = () => (
  <svg {...base} width={20} height={20} strokeWidth={2.2}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const SwapIcon = () => (
  <svg {...base} width={15} height={15}>
    <path d="M7 15l5 5 5-5M7 9l5-5 5 5" />
  </svg>
);
