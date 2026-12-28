// 20px line icons for the side panel, matching the SPSEMS console. Stroke follows currentColor.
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

export const TaskIcon = () => (
  <svg {...base}>
    <rect x="4" y="4" width="16" height="16" rx="1.5" />
    <path d="M4 10h16M4 15h16M10 4v16" />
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

export const FolderIcon = () => (
  <svg {...base}>
    <path d="M3.5 6.5v12a1 1 0 0 0 1 1h15a1 1 0 0 0 1-1v-10a1 1 0 0 0-1-1H12l-2-2.5H4.5a1 1 0 0 0-1 1Z" />
  </svg>
);

export const ServerIcon = () => (
  <svg {...base}>
    <rect x="4" y="4" width="16" height="7" rx="1.5" />
    <rect x="4" y="13" width="16" height="7" rx="1.5" />
    <path d="M7.5 7.5h.01M7.5 16.5h.01" />
  </svg>
);

export const PersonAddIcon = () => (
  <svg {...base}>
    <circle cx="10" cy="8" r="3.5" />
    <path d="M4 20c0-3.3 2.7-6 6-6 1.6 0 3 .6 4.1 1.6M18 14v6M15 17h6" />
  </svg>
);

export const SlidersIcon = () => (
  <svg {...base}>
    <path d="M4 8h8M18 8h2M4 16h2M12 16h8" />
    <circle cx="15" cy="8" r="2.5" />
    <circle cx="9" cy="16" r="2.5" />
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

export const SearchIcon = () => (
  <svg {...base} width={16} height={16}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-4.3-4.3" />
  </svg>
);

export const ChatIcon = () => (
  <svg {...base}>
    <path d="M21 12a8.5 8.5 0 0 1-12.4 7.5L3 21l1.5-5.6A8.5 8.5 0 1 1 21 12Z" />
  </svg>
);

export const SupportIcon = () => (
  <svg {...base}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="4" />
    <path d="m4.9 4.9 4.2 4.2M14.9 14.9l4.2 4.2M19.1 4.9l-4.2 4.2M9.1 14.9l-4.2 4.2" />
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

export const BriefcaseIcon = () => (
  <svg {...base}>
    <rect x="3" y="7" width="18" height="13" rx="2" />
    <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    <path d="M3 12h18" />
  </svg>
);

export const TrendIcon = () => (
  <svg {...base}>
    <path d="M3 17l6-6 4 4 8-8" />
    <path d="M15 7h6v6" />
  </svg>
);

export const ClockIcon = () => (
  <svg {...base}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3.5 2" />
  </svg>
);

export const CalendarGridIcon = () => (
  <svg {...base}>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M16 3v4M8 3v4M3 10h18M9 14h.01M15 14h.01M9 18h.01M15 18h.01" />
  </svg>
);

export const ReceiptIcon = () => (
  <svg {...base}>
    <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
    <path d="M9 8h6M9 12h6M9 16h4" />
  </svg>
);

export const WalletIcon = () => (
  <svg {...base}>
    <rect x="3" y="6" width="18" height="13" rx="2" />
    <path d="M3 10h18M16 14.5h2" />
  </svg>
);

export const ChartBarIcon = () => (
  <svg {...base}>
    <path d="M4 20h16M7 16v-5M12 16V8M17 16v-8" />
  </svg>
);

export const KeyIcon = () => (
  <svg {...base}>
    <circle cx="8" cy="15" r="4" />
    <path d="M11 12l9-9M17 6l3 3M14 9l2 2" />
  </svg>
);

export const UserMinusIcon = () => (
  <svg {...base}>
    <circle cx="10" cy="8" r="3.5" />
    <path d="M4 20c0-3.3 2.7-6 6-6 1.6 0 3 .6 4.1 1.6M15 17h6" />
  </svg>
);
