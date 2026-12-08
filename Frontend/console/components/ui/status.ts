import type { SetupCodeStatus, SupportStatus } from "@/lib/types";
import ui from "./ui.module.css";

export const SUPPORT_PILL: Record<SupportStatus, string> = {
  New: `${ui.pill} ${ui.pillPrimary}`,
  Open: `${ui.pill} ${ui.pillWarning}`,
  Solved: `${ui.pill} ${ui.pillMuted}`,
};

export const CODE_PILL: Record<SetupCodeStatus, string> = {
  active: `${ui.pill} ${ui.pillSuccess}`,
  used: `${ui.pill} ${ui.pillPrimary}`,
  revoked: `${ui.pill} ${ui.pillMuted}`,
  expired: `${ui.pill} ${ui.pillMuted}`,
};

export const CODE_LABEL: Record<SetupCodeStatus, string> = {
  active: "Active",
  used: "Used",
  revoked: "Revoked",
  expired: "Expired",
};
