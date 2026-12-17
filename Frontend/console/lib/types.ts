// Shapes the console components render. lib/data.ts builds them from backend responses.

export type CurrentUser = {
  id?: string;
  name: string;
  initials: string;
  role: string;
  isLead?: boolean;
  labsAccess?: boolean;
  username?: string | null;
  avatarUrl?: string | null;
};

export type Institution = { id: string; name: string; shortName: string };

export type SupportStatus = "New" | "Open" | "Solved";

export type SupportMessage = { id: string; author: string; sentAt: string; body: string };

export type SupportRequest = {
  id: string;
  subject: string;
  openedAt: string;
  openedAgo: string;
  status: SupportStatus;
  assignedToId: string | null;
  assignedTo: string | null;
  messages: SupportMessage[];
};

export type TeamRole = "Team lead" | "Support";

export type TeamMember = {
  id: string;
  name: string;
  /** Set on their profile page; shown instead of the name (which may still be their email). */
  username?: string | null;
  isYou?: boolean;
  role: TeamRole;
  twoStepOn: boolean;
  lastActive: string;
};

export const roleDescriptions: { role: TeamRole; description: string }[] = [
  { role: "Team lead", description: "Sets up institutions, issues setup codes and manages the team." },
  { role: "Support", description: "Answers support requests. Can't issue setup codes or change institutions." },
];

export type AuditEntry = {
  id: string;
  /** Shown as-is in the When column. */
  when: string;
  /** Used by the date filter. */
  daysAgo: number;
  who: string;
  action: string;
  /** Shown in bold after the action, e.g. a setup code. */
  subject?: string;
  institution: string | null;
};

export const roleLabel = (role: string): TeamRole => (role === "team_lead" ? "Team lead" : "Support");

export const statusLabel = (status: string): SupportStatus =>
  status === "solved" ? "Solved" : status === "open" ? "Open" : "New";

export type SetupCodeStatus = "active" | "used" | "revoked" | "expired";

export type SetupCode = {
  id: string;
  institutionId: string;
  institutionName: string;
  lastFour: string;
  createdByName: string;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
  status: SetupCodeStatus;
};

export type SessionInfo = {
  email: string;
  twoStep: { required: boolean; done: boolean; enrolled: boolean; recoveryCodesLeft: number };
  member: { name: string; initials: string; role: string } | null;
};
