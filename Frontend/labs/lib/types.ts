// Shapes the console components render. lib/data.ts builds them from backend responses.

export type Role = "Owner" | "Admin" | "Finance" | "Developer";

export type Member = {
  id: string;
  name: string;
  role: Role;
  isYou?: boolean;
  twoStep: boolean;
  lastActive: string;
};

export type AccessRequest = {
  id: string;
  name: string;
  initials: string;
  email: string;
  summary: string;
};

export type Environment = {
  id: string;
  name: string;
  detail: string;
  healthy: boolean;
};

/** How far along a project is, in order. The backend accepts exactly these (labs/models.py). */
export const STAGES = [
  { value: "planning", label: "Planning", hint: "Working out what to build. Nothing designed yet." },
  { value: "design_system", label: "Design system", hint: "Colours, type and components are ready. Screens aren't." },
  { value: "design", label: "Screen design", hint: "Screens are being designed." },
  { value: "development", label: "Development", hint: "It's being built." },
  { value: "testing", label: "Testing", hint: "Built, and being checked before launch." },
  { value: "live", label: "Live", hint: "People are using it." },
] as const;

export type Stage = (typeof STAGES)[number]["value"];

/** Projects added before stages existed have none until someone picks one. */
export const stageLabel = (stage: Stage | null) => STAGES.find((s) => s.value === stage)?.label ?? "Not set";

/** A row in the Projects table. */
export type ProjectRow = {
  id: string;
  name: string;
  description: string;
  stage: Stage | null;
  stack: string[];
  environments: { id: string; name: string }[];
  peopleCount: number;
  lastDeployAgo: string;
};

export type ConsoleSettings = {
  requireTwoStepForProduction: boolean;
  signOutAfterIdle: boolean;
  weeklyAccessSummary: boolean;
  workspaceName: string;
  allowedEmailDomain: string;
};

export type AuditEntry = {
  id: string;
  when: string;
  /** Whole days before today, for the period filter. */
  daysAgo: number;
  who: string;
  what: string;
};

export type CurrentUser = {
  id?: string;
  name: string;
  initials: string;
  role: Role;
  consoleAccess?: boolean;
  username?: string | null;
  avatarUrl?: string | null;
  alerts?: AlertLevel;
  /** New here, with teams to pick from and none picked yet. */
  chooseTeams?: boolean;
};

/** A team on one project. */
export type ProjectTeam = {
  id: string;
  name: string;
  people: { id: string; name: string; isLead: boolean; isYou: boolean }[];
};

/** The teams a new person can pick from, by project. */
export type TeamChoices = {
  chooseTeams: boolean;
  projects: { id: string; name: string; teams: { id: string; name: string }[] }[];
};

export type AlertLevel = "none" | "production" | "all";

/** What each role can do, shown on Team and access and in the invite form. */
export const roleDescriptions: Record<Role, { summary: string; inviteHint: string }> = {
  Owner: {
    summary: "Everything, including adding owners, finance, and removing people.",
    inviteHint: "Only an owner can make someone an owner.",
  },
  Admin: {
    summary: "Production, commercial delivery, team access and settings.",
    inviteHint: "Production, clients, deals, team access and settings.",
  },
  Finance: {
    summary: "Invoices, payments, expenses, rate cards, and project P&L.",
    inviteHint: "Full finance, invoicing, expenses, and P&L access.",
  },
  Developer: { summary: "Projects, tasks, timesheets, and staging.", inviteHint: "Projects and staging." },
};

/** Backend roles are lower-case; the console shows them capitalised. */
export const roleLabel = (role: string): Role =>
  role === "owner"
    ? "Owner"
    : role === "admin"
      ? "Admin"
      : role === "finance"
        ? "Finance"
        : "Developer";
