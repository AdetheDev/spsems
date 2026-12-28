// Server-side loaders: fetch from the backend and shape the answers for the console's
// components. Only used from server components (it reads the session cookies).

import type { AlertRow, UptimeEnvironment } from "@/components/console/Monitoring";
import { serverApi, serverGet } from "./api/server";
import { daysAgo, formatAgo, formatAgoShort, formatWhen } from "./format";
import {
  roleDescriptions,
  roleLabel,
  type AccessRequest,
  type AuditEntry,
  type ConsoleSettings,
  type CurrentUser,
  type Environment,
  type Member,
  type ProjectRow,
  type ProjectTeam,
  type Stage,
  type Role,
  type TeamChoices,
} from "./types";

type ApiMember = { id: string; name: string; role: string; lastActiveAt: string | null; twoStepOn: boolean; isYou: boolean };
type ApiRequest = { id: string; name: string; email: string; requestedRole: string; createdAt: string };
type ApiDecided = {
  id: string;
  name: string;
  email: string;
  requestedRole: string;
  status: "approved" | "declined";
  decidedAt: string;
};
type ApiEnv = {
  id: string;
  name: string;
  kind: "staging" | "production";
  healthy: boolean;
  url: string | null;
  projectId: string;
  projectName: string;
  lastDeployAt: string | null;
  lastDeployBy: string | null;
  siteUp: boolean | null;
  canDeploy: string[];
  requiresTwoStep: boolean;
  youCanDeploy: boolean;
  deployBlocker: string | null;
};

const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

const lastDeployLine = (at: string | null) => (at ? `Last deploy ${formatAgo(at)}` : "No deploys yet");

/** "Owners, admins and developers" from ["owner", "admin", "developer"]. */
function listRoles(roles: string[]): string {
  const words = roles.map((r) => `${r}s`);
  const text = words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : (words[0] ?? "Nobody");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export async function getMe(): Promise<CurrentUser> {
  const me = await serverGet<{
    id: string;
    name: string;
    initials: string;
    role: string;
    consoleAccess: boolean;
    username: string | null;
    avatarUrl: string | null;
    alerts: "none" | "production" | "all";
    chooseTeams: boolean;
  }>("/me");
  return { ...me, role: roleLabel(me.role) };
}

/** Your profile and your own activity in Legend Labs. */
export async function getProfile() {
  const data = await serverGet<{
    profile: { id: string; name: string; initials: string; role: string; username: string | null; bio: string; avatarUrl: string | null; joinedAt: string | null };
    activity: { signInsLast30: number; actionsLast30: number; actionsAllTime: number; daily: { day: string; count: number }[]; byKind: { days: string[]; series: { key: string; label: string; counts: number[] }[] }; recent: { at: string; action: string }[] };
    deploys: { total: number; succeeded: number; failed: number; last30: number };
    projects: { id: string; name: string; stage: Stage | null; yourDeploys: number; yourLastDeployAt: string | null }[];
  }>("/profile");
  return {
    ...data,
    profile: { ...data.profile, role: roleLabel(data.profile.role) },
    activity: { ...data.activity, recent: data.activity.recent.map((r) => ({ ...r, when: formatAgo(r.at) })) },
    projects: data.projects.map((p) => ({ ...p, lastDeploy: p.yourLastDeployAt ? formatAgo(p.yourLastDeployAt) : "Never" })),
  };
}

/** Who is signed in and their two-step state, for the account page. */
export async function getSession() {
  return serverGet<{
    email: string;
    twoStep: { required: boolean; done: boolean; enrolled: boolean; recoveryCodesLeft: number };
  }>("/auth/session");
}

export async function getMembers(): Promise<Member[]> {
  const { members } = await serverGet<{ members: ApiMember[] }>("/members");
  return members.map((m) => ({
    id: m.id,
    name: m.name,
    role: roleLabel(m.role),
    isYou: m.isYou,
    twoStep: m.twoStepOn,
    lastActive: m.isYou ? "Now" : formatAgo(m.lastActiveAt),
  }));
}

export type Decision = {
  id: string;
  name: string;
  initials: string;
  email: string;
  outcome: "Approved" | "Declined";
  detail: string;
};

/** Waiting and recently decided requests, or null when the viewer's role can't see them. */
export async function getAccessRequests(): Promise<{
  waiting: AccessRequest[];
  decided: Decision[];
} | null> {
  const data = await serverApi<{ waiting: ApiRequest[]; decided: ApiDecided[] }>("/access-requests", { optional: true });
  if (!data) return null;
  return {
    waiting: data.waiting.map((r) => {
      const role = roleLabel(r.requestedRole);
      const scope = roleDescriptions[role].summary.replace(/\.$/, "").toLowerCase();
      return {
        id: r.id,
        name: r.name,
        initials: initialsOf(r.name),
        email: r.email,
        summary: `Asked for ${role} access: ${scope}. ${formatWhen(r.createdAt)}.`,
      };
    }),
    decided: data.decided.map((d) => ({
      id: d.id,
      name: d.name,
      initials: initialsOf(d.name),
      email: d.email,
      outcome: d.status === "approved" ? "Approved" : "Declined",
      detail: `Asked for ${roleLabel(d.requestedRole)} access. Decided ${formatAgo(d.decidedAt).toLowerCase()}.`,
    })),
  };
}

async function getApiEnvironments() {
  return (await serverGet<{ environments: ApiEnv[] }>("/environments")).environments;
}

export async function getEnvironments(): Promise<Environment[]> {
  return (await getApiEnvironments()).map((e) => ({
    id: e.id,
    name: e.name,
    detail: lastDeployLine(e.lastDeployAt),
    healthy: e.healthy,
    siteDown: e.siteUp === false,
  }));
}

/** Environment cards with their deploy rules, for the Environments page. */
export async function getEnvironmentCards() {
  return (await getApiEnvironments()).map((e) => ({
    id: e.id,
    name: e.name,
    healthy: e.healthy,
    url: e.url,
    siteDown: e.siteUp === false,
    project: { id: e.projectId, name: e.projectName },
    lastDeploy: e.lastDeployAt ? `${formatAgo(e.lastDeployAt)}, by ${e.lastDeployBy}` : "No deploys yet",
    whoCanDeploy: listRoles(e.canDeploy),
    rule: e.requiresTwoStep ? "Two-step sign-in must be on" : "None",
    youCanDeploy: e.youCanDeploy,
    deployBlocker: e.deployBlocker,
  }));
}

export async function getRecentDeploys() {
  const { deploys } = await serverGet<{
    deploys: {
      id: string;
      at: string;
      result: "succeeded" | "failed";
      byName: string;
      source?: DeploySource;
      link?: string | null;
      log?: string | null;
      environmentName: string;
      projectId?: string;
      projectName: string;
    }[];
  }>("/deploys");
  return deploys.map((d) => ({
    id: d.id,
    when: formatWhen(d.at),
    environment: d.environmentName,
    projectId: d.projectId ?? null,
    project: d.projectName,
    by: d.byName,
    source: d.source ?? ("manual" as DeploySource),
    link: d.link ?? null,
    log: d.log ?? null,
    result: d.result === "succeeded" ? ("Succeeded" as const) : ("Failed" as const),
  }));
}

export async function getProjects(): Promise<ProjectRow[]> {
  const { projects } = await serverGet<{
    projects: (Omit<ProjectRow, "lastDeployAgo"> & { lastDeployAt: string | null })[];
  }>("/projects");
  return projects.map(({ lastDeployAt, ...p }) => ({ ...p, lastDeployAgo: lastDeployAt ? formatAgo(lastDeployAt) : "No deploys yet" }));
}

export async function getProject(id: string) {
  const data = await serverGet<{
    project: { id: string; name: string; description: string; summary: string; stage: Stage | null; repoUrl: string | null; consoleUrl: string | null; consoleSignIn: boolean; stack: string[]; parts: { name: string; tech: string }[] };
    environments: ApiProjectEnvironment[];
    alerts: ApiAlert[];
    people: { id: string; name: string; role: string; twoStepOn: boolean; canReachProduction: boolean; isYou: boolean }[];
    teams: ProjectTeam[];
    consoleChanges: { date: string; text: string }[];
    lastDeploy: { at: string; byName: string; environmentName: string } | null;
    recentDeploys: ApiProjectDeploy[];
    hosting: HostingConnection[];
  }>(`/projects/${encodeURIComponent(id)}`);

  return {
    ...data.project,
    environments: data.environments.map((e) => ({
      id: e.id,
      name: e.name,
      healthy: e.healthy,
      siteDown: e.siteUp === false,
      detail: lastDeployLine(e.lastDeployAt),
    })),
    uptime: data.environments.map(
      (e): UptimeEnvironment => ({
        id: e.id,
        name: e.name,
        url: e.url,
        siteUp: e.siteUp,
        lastCheck: e.checkedAt ? formatAgo(e.checkedAt) : null,
        downFor: e.downSince ? formatAgoShort(e.downSince) : null,
        day: e.uptime.day,
        week: e.uptime.week,
        recent: e.uptime.recent.map((c) => ({ ...c, when: formatWhen(c.at) })),
      }),
    ),
    alerts: data.alerts.map(toAlert),
    teams: data.teams,
    consoleChanges: data.consoleChanges.map((c) => ({
      ...c,
      date: new Date(c.date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }),
    })),
    people: data.people.map((p) => ({
      id: p.id,
      name: p.name,
      role: roleLabel(p.role) as Role,
      twoStep: p.twoStepOn,
      isYou: p.isYou,
      reach: p.canReachProduction ? "Staging and production" : "Staging",
    })),
    lastDeploy: data.lastDeploy
      ? { short: formatAgoShort(data.lastDeploy.at), detail: `${data.lastDeploy.environmentName}, by ${data.lastDeploy.byName}` }
      : { short: "None", detail: "No deploys yet" },
    recentDeploys: data.recentDeploys.map(
      (d): ProjectDeploy => ({
        id: d.id,
        when: formatWhen(d.at),
        environment: d.environmentName,
        by: d.byName,
        failed: d.result === "failed",
        source: d.source,
        link: d.link,
        log: d.log,
      }),
    ),
    hosting: data.hosting.map((h) => ({
      ...h,
      lastReport: h.lastReportAt ? `Last report ${formatAgo(h.lastReportAt).toLowerCase()}` : "No reports yet",
    })),
  };
}

type ApiProjectEnvironment = {
  id: string;
  name: string;
  healthy: boolean;
  lastDeployAt: string | null;
  url: string | null;
  siteUp: boolean | null;
  checkedAt: string | null;
  downSince: string | null;
  uptime: {
    day: number | null;
    week: number | null;
    recent: { at: string; up: boolean; status: number | null; ms: number | null; error: string | null }[];
  };
};

type ApiAlert = Omit<AlertRow, "when"> & { at: string };

const toAlert = (a: ApiAlert): AlertRow => ({ ...a, when: formatWhen(a.at) });

/** Recent alerts across every project, for the Overview. */
export async function getAlerts(): Promise<AlertRow[]> {
  const { alerts } = await serverGet<{ alerts: ApiAlert[] }>("/alerts");
  return alerts.map(toAlert);
}

type DeploySource = "manual" | "vercel" | "github";

type ApiProjectDeploy = {
  id: number;
  at: string;
  result: "succeeded" | "failed";
  byName: string;
  source: DeploySource;
  link: string | null;
  log: string | null;
  environmentName: string;
};

export type ProjectDeploy = {
  id: number;
  when: string;
  environment: string;
  by: string;
  failed: boolean;
  source: DeploySource;
  link: string | null;
  log: string | null;
};

/** A hosting platform reporting this project's deploys. `id` and the links are for owners and admins only. */
export type HostingConnection = {
  provider: "vercel" | "github";
  label: string;
  ready: boolean;
  lastReportAt: string | null;
  id?: string;
  webhookUrl?: string;
  hasAccessKey?: boolean;
  createdAt?: string;
  createdBy?: string;
};

/** Null when the viewer's role can't see settings. */
export async function getSettings(): Promise<ConsoleSettings | null> {
  return (await serverApi<{ settings: ConsoleSettings }>("/settings", { optional: true }))?.settings ?? null;
}

/** Null when the viewer's role can't see the audit log. */
export async function getAuditLog(): Promise<AuditEntry[] | null> {
  const data = await serverApi<{ entries: { id: string; at: string; who: string; what: string }[] }>("/audit-log", { optional: true });
  if (!data) return null;
  return data.entries.map((e) => ({ id: e.id, when: formatWhen(e.at), daysAgo: daysAgo(e.at), who: e.who, what: e.what }));
}

export type Analytics =
  | { active: false; stage: Stage }
  | {
      active: true;
      stage: Stage;
      days: string[];
      tracking: { key: string; snippet: string; lastHitAt: string | null } | null;
      traffic: {
        views: number[];
        visitors: number[];
        totalViews: number;
        mobileShare: number;
        topPages: { path: string; views: number }[];
        topReferrers: { referrer: string; views: number }[];
      };
      health: {
        errors: number[];
        failedDeploys: number[];
        alerts: number[];
        topErrors: { message: string; count: number; lastAt: string }[];
      };
      deploys: { succeeded: number[]; failed: number[]; total: number; successRate: number | null };
      uptime: { percent: number | null; responseTimes: { key: string; label: string; values: (number | null)[] }[] };
      feed: { at: string; kind: string; text: string; detail: string | null }[];
    };

/** A project's analytics dashboard, over the last 7, 30 or 90 days. */
export async function getAnalytics(id: string, days: number) {
  return serverGet<Analytics>(`/projects/${encodeURIComponent(id)}/analytics?days=${days}`);
}

/** The teams a new person can put themselves on, and whether to ask them. */
export async function getTeamChoices() {
  return serverGet<TeamChoices>("/teams/choices");
}

/** The team task sheet (optionally filtered to one project). */
export async function getTasks(project?: string) {
  const qs = project ? `?project=${encodeURIComponent(project)}` : "";
  return serverGet<import("@/components/tasks/TaskSheet").TaskSheetData>(`/tasks${qs}`);
}

/** Commercial client directory (null when the viewer's role can't open it). */
export async function getClients() {
  return serverApi<import("./erp").ClientsListResponse>("/erp/clients", { optional: true });
}

/** Single client profile with contacts, projects, deals, and contracts (null when forbidden). */
export async function getClientDetail(id: string) {
  return serverApi<import("./erp").ClientDetailResponse>(`/erp/clients/${encodeURIComponent(id)}`, {
    optional: true,
  });
}

/** Deals & scoping pipeline (null when the viewer's role can't open it). */
export async function getDeals() {
  return serverApi<import("./erp").DealsListResponse>("/erp/deals", { optional: true });
}

/** Commercial hub for a project (client link, contracts, milestones, change requests). */
export async function getProjectCommercial(projectId: string) {
  return serverApi<import("./erp").ProjectCommercialResponse>(
    `/erp/projects/${encodeURIComponent(projectId)}`,
    { optional: true },
  );
}

/** Weekly timesheets & approval queue. */
export async function getTimesheets(week?: string, scope?: string) {
  const params = new URLSearchParams();
  if (week) params.set("week", week);
  if (scope) params.set("scope", scope);
  const qs = params.toString() ? `?${params.toString()}` : "";
  return serverGet<import("./erp").TimesheetsResponse>(`/erp/timesheets${qs}`);
}

/** 8-week resource capacity matrix & leave requests. */
export async function getCapacity(start?: string) {
  const qs = start ? `?start=${encodeURIComponent(start)}` : "";
  return serverGet<import("./erp").CapacityResponse>(`/erp/capacity${qs}`);
}

/** Role-aware ERP command deck snapshot for /overview. */
export async function getErpOverview() {
  return serverGet<import("./erp").ErpOverviewResponse>("/erp/overview");
}

/** Multi-currency invoices list & ready-to-bill milestones/timesheets (Owner & Finance). */
export async function getInvoices() {
  return serverApi<import("./erp").InvoicesListResponse>("/erp/invoices", { optional: true });
}

/** Single invoice full detail for branded print/PDF view (Owner & Finance). */
export async function getInvoiceDetail(id: string) {
  return serverApi<import("./erp").InvoiceDetailResponse>(`/erp/invoices/${encodeURIComponent(id)}`, {
    optional: true,
  });
}

/** Cloud, AI API, domain, contractor & seat expenses (Owner, Finance & Admin). */
export async function getExpenses() {
  return serverApi<import("./erp").ExpensesListResponse>("/erp/expenses", { optional: true });
}

/** Project P&L, margin dashboard & internal rate cards (Owner & Finance). */
export async function getFinancePnl() {
  return serverApi<import("./erp").FinancePnlResponse>("/erp/finance/pnl", { optional: true });
}

/** Hardware, software seats, domains/SSLs & 30-day renewals (Owner, Admin, Finance). */
export async function getAssets() {
  return serverApi<import("./erp").AssetsListResponse>("/erp/assets", { optional: true });
}

/** One-click teammate offboarding runbook (Owner only). */
export async function getOffboarding() {
  return serverApi<import("./erp").OffboardingResponse>("/erp/offboarding", { optional: true });
}

/** Project SLA policies & 30-day live uptime compliance. */
export async function getProjectSla(projectId: string) {
  return serverApi<import("./erp").ProjectSlaResponse>(
    `/erp/projects/${encodeURIComponent(projectId)}/sla`,
    { optional: true },
  );
}

/** Shareable external client portal links for one client (Owner & Admin). */
export async function getClientPortalLinks(clientId: string) {
  return serverApi<import("./erp").ClientPortalLinksResponse>(
    `/erp/clients/${encodeURIComponent(clientId)}/portal-links`,
    { optional: true },
  );
}
