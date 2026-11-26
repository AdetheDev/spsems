// Sample data shown on the console until the Legend Labs backend exists.
// Everything here is copied from the Figma prototype; replace with API calls.

export type Role = "Owner" | "Admin" | "Developer";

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

export type Project = {
  id: string;
  name: string;
  /** Short line for the Projects table. */
  description: string;
  /** Longer line under the title on the project page. */
  summary: string;
  repoUrl?: string;
  stack: string[];
  parts: { name: string; tech: string }[];
  environments: Environment[];
  /** Who can work on it, and which environments each person can reach. */
  people: { memberId: string; reach: string }[];
  lastDeploy: { ago: string; short: string; detail: string };
};

// Figma also shows a "[Second project]" placeholder row; it's left out until there's a real one.
export const projects: Project[] = [
  {
    id: "spsems",
    name: "SPSEMS",
    description: "Project supervision and evaluation for universities",
    summary: "Smart project supervision and evaluation for universities.",
    repoUrl: "https://github.com/AdetheDev/spsems-staging",
    stack: ["Next.js", "Django", "Flutter"],
    parts: [
      { name: "Web app", tech: "Next.js" },
      { name: "API", tech: "Django" },
      { name: "Mobile app", tech: "Flutter" },
      { name: "ML service", tech: "Python" },
      { name: "Database", tech: "PostgreSQL on Supabase" },
    ],
    environments: [
      { id: "staging", name: "Staging", detail: "Last deploy 40 minutes ago", healthy: true },
      { id: "production", name: "Production", detail: "Last deploy 3 days ago", healthy: true },
    ],
    people: [
      { memberId: "ayo", reach: "Staging and production" },
      { memberId: "tolu", reach: "Staging and production" },
      { memberId: "kenji", reach: "Staging" },
      { memberId: "ife", reach: "Staging" },
    ],
    lastDeploy: { ago: "40 minutes ago", short: "40 min", detail: "Staging, by Kenji Mori" },
  },
];

export function getProject(id: string) {
  return projects.find((p) => p.id === id);
}

/** What each role can do, shown on Team and access and in the invite form. */
export const roleDescriptions: Record<Role, { summary: string; inviteHint: string }> = {
  Owner: {
    summary: "Everything, including adding owners and removing people.",
    inviteHint: "Only an owner can make someone an owner.",
  },
  Admin: {
    summary: "Production, team access and settings.",
    inviteHint: "Also production, team access and settings.",
  },
  Developer: { summary: "Projects and staging.", inviteHint: "Projects and staging." },
};

export const currentUser = { name: "Ayo", initials: "AY", role: "Owner" as Role };

export const members: Member[] = [
  { id: "ayo", name: "Ayo", role: "Owner", isYou: true, twoStep: true, lastActive: "Now" },
  { id: "tolu", name: "Tolu Adeyemi", role: "Admin", twoStep: true, lastActive: "2 hours ago" },
  { id: "kenji", name: "Kenji Mori", role: "Developer", twoStep: true, lastActive: "Yesterday" },
  { id: "ife", name: "Ife Bello", role: "Developer", twoStep: false, lastActive: "3 days ago" },
];

export const accessRequests: AccessRequest[] = [
  {
    id: "seun",
    name: "Seun Okafor",
    initials: "SO",
    email: "seun@example.com",
    summary: "Asked for Developer access: projects and staging. Today, 10:22.",
  },
];

export const environments: Environment[] = [
  { id: "staging", name: "Staging", detail: "Last deploy 40 minutes ago", healthy: true },
  { id: "production", name: "Production", detail: "Owners and admins only", healthy: true },
];

/** Extra detail for the Environments page, keyed by environment id. */
export const environmentDetails: Record<
  string,
  { lastDeploy: string; projectId: string; whoCanDeploy: string; rule: string }
> = {
  staging: {
    lastDeploy: "40 minutes ago, by Kenji Mori",
    projectId: "spsems",
    whoCanDeploy: "Owners, admins and developers",
    rule: "None",
  },
  production: {
    lastDeploy: "3 days ago, by Tolu Adeyemi",
    projectId: "spsems",
    whoCanDeploy: "Owners and admins",
    rule: "Two-step sign-in must be on",
  },
};

export type ConsoleSettings = {
  requireTwoStepForProduction: boolean;
  signOutAfterIdle: boolean;
  weeklyAccessSummary: boolean;
  workspaceName: string;
  allowedEmailDomain: string;
};

export const consoleSettings: ConsoleSettings = {
  requireTwoStepForProduction: true,
  signOutAfterIdle: true,
  weeklyAccessSummary: false,
  workspaceName: "LEGEND LABS",
  // Figma shows a "[legendlabs-domain]" placeholder; replace with the real domain.
  allowedEmailDomain: "example.com",
};

export type AuditEntry = {
  id: string;
  when: string;
  /** Days before "today", so the period filter can work on sample data. */
  daysAgo: number;
  who: string;
  what: string;
};

/** Newest first, as the page promises. */
export const auditLog: AuditEntry[] = [
  { id: "a5", when: "Today, 10:22", daysAgo: 0, who: "Seun Okafor", what: "Asked for Developer access" },
  { id: "a4", when: "Today, 10:05", daysAgo: 0, who: "Kenji Mori", what: "Deployed SPSEMS to staging" },
  { id: "a3", when: "Today, 09:40", daysAgo: 0, who: "Ayo", what: "Signed in" },
  { id: "a2", when: "Yesterday, 16:12", daysAgo: 1, who: "Tolu Adeyemi", what: "Deployed SPSEMS to staging" },
  { id: "a1", when: "19 Nov, 11:03", daysAgo: 6, who: "Tolu Adeyemi", what: "Deployed SPSEMS to production" },
];

export type Deploy = {
  id: string;
  when: string;
  environmentId: string;
  projectId: string;
  by: string;
  result: "Succeeded" | "Failed";
};

export const recentDeploys: Deploy[] = [
  { id: "d3", when: "Today, 10:05", environmentId: "staging", projectId: "spsems", by: "Kenji Mori", result: "Succeeded" },
  { id: "d2", when: "Yesterday, 16:12", environmentId: "staging", projectId: "spsems", by: "Tolu Adeyemi", result: "Succeeded" },
  { id: "d1", when: "19 Nov, 11:03", environmentId: "production", projectId: "spsems", by: "Tolu Adeyemi", result: "Succeeded" },
];
