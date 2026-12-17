// Server-side loaders: fetch from the backend and shape the answers for the console's
// components. Only used from server components (it reads the session cookies).

import { serverApi, serverGet } from "./api/server";
import { daysAgo, formatAgo, formatWhen } from "./format";
import { roleLabel, statusLabel, type AuditEntry, type CurrentUser, type Institution, type SupportRequest, type SessionInfo, type SetupCode, type TeamMember } from "./types";

type ApiRequestRow = {
  id: string;
  subject: string;
  status: string;
  openedAt: string;
  institutionId: string;
  institutionName: string;
  institutionShortName: string;
  assignedToName: string | null;
};

export async function getMe(): Promise<CurrentUser> {
  const me = await serverGet<{
    id: string;
    name: string;
    initials: string;
    role: string;
    labsAccess: boolean;
    username: string | null;
    avatarUrl: string | null;
  }>("/me");
  return { ...me, role: roleLabel(me.role), isLead: me.role === "team_lead" };
}

/** Your profile and your own activity in the console. */
export async function getProfile() {
  const data = await serverGet<{
    profile: { id: string; name: string; initials: string; role: string; username: string | null; bio: string; avatarUrl: string | null; joinedAt: string | null };
    activity: { signInsLast30: number; actionsLast30: number; actionsAllTime: number; daily: { day: string; count: number }[]; byKind: { days: string[]; series: { key: string; label: string; counts: number[] }[] }; recent: { at: string; action: string }[] };
    support: { replies: number; repliesLast30: number; solved: number; open: number };
  }>("/profile");
  return {
    ...data,
    profile: { ...data.profile, role: roleLabel(data.profile.role) },
    activity: { ...data.activity, recent: data.activity.recent.map((r) => ({ ...r, when: formatAgo(r.at) })) },
  };
}

/** Every support request, unsolved first. */
export async function getSupportRequests() {
  const { requests } = await serverGet<{ requests: ApiRequestRow[] }>("/support");
  return requests.map((r) => ({
    id: r.id,
    subject: r.subject,
    status: statusLabel(r.status),
    opened: formatAgo(r.openedAt),
    institution: r.institutionShortName,
    institutionName: r.institutionName,
    assignedTo: r.assignedToName,
  }));
}

export async function getSupportRequest(id: string): Promise<{ request: SupportRequest; institution: Institution }> {
  const { request: r, messages } = await serverGet<{
    request: ApiRequestRow & { assignedToId: string | null };
    messages: { id: string; authorName: string; body: string; sentAt: string }[];
  }>(`/support/${encodeURIComponent(id)}`);
  return {
    request: {
      id: r.id,
      subject: r.subject,
      openedAt: formatWhen(r.openedAt),
      openedAgo: formatAgo(r.openedAt).toLowerCase(),
      status: statusLabel(r.status),
      assignedToId: r.assignedToId,
      assignedTo: r.assignedToName,
      messages: messages.map((m) => ({ id: String(m.id), author: m.authorName, sentAt: formatWhen(m.sentAt), body: m.body })),
    },
    institution: { id: r.institutionId, name: r.institutionName, shortName: r.institutionShortName },
  };
}

export async function getTeam(): Promise<TeamMember[]> {
  const { members } = await serverGet<{
    members: { id: string; name: string; username: string | null; role: string; lastActiveAt: string | null; twoStepOn: boolean; isYou: boolean }[];
  }>("/team");
  return members.map((m) => ({
    id: m.id,
    name: m.name,
    username: m.username,
    isYou: m.isYou,
    role: roleLabel(m.role),
    twoStepOn: m.twoStepOn,
    lastActive: m.isYou ? "Now" : formatAgo(m.lastActiveAt),
  }));
}

export async function getAuditLog(): Promise<AuditEntry[]> {
  const { entries } = await serverGet<{
    entries: { id: string; at: string; who: string; action: string; subject: string | null; institution: string | null }[];
  }>("/audit-log");
  return entries.map((e) => ({
    id: e.id,
    when: formatWhen(e.at),
    daysAgo: daysAgo(e.at),
    who: e.who,
    action: e.action,
    subject: e.subject ?? undefined,
    institution: e.institution,
  }));
}

type ApiAudit = { id: string; at: string; who: string; action: string; subject: string | null; institution: string | null };

export async function getOverview() {
  const data = await serverGet<{
    support: { open: number; unassigned: number; mine: number };
    institutions: number;
    activeSetupCodes: number;
    team: { size: number; withoutTwoStep: number };
    recent: ApiAudit[];
  }>("/overview");
  return {
    ...data,
    recent: data.recent.map((e) => ({ ...e, when: formatWhen(e.at) })),
  };
}

export async function getInstitutions() {
  const { institutions } = await serverGet<{
    institutions: { id: string; name: string; shortName: string; createdAt: string; openSupport: number; activeSetupCodes: number }[];
  }>("/institutions");
  return institutions.map((i) => ({ ...i, added: formatWhen(i.createdAt) }));
}

export async function getInstitution(id: string) {
  const data = await serverGet<{
    institution: { id: string; name: string; shortName: string; createdAt: string };
    support: { id: string; subject: string; status: string; openedAt: string }[];
    setupCodes: SetupCode[];
  }>(`/institutions/${encodeURIComponent(id)}`);
  return {
    institution: { ...data.institution, added: formatWhen(data.institution.createdAt) },
    support: data.support.map((r) => ({ id: r.id, subject: r.subject, status: statusLabel(r.status), opened: formatAgo(r.openedAt) })),
    setupCodes: data.setupCodes,
  };
}

export async function getSetupCodes(): Promise<SetupCode[]> {
  return (await serverGet<{ setupCodes: SetupCode[] }>("/setup-codes")).setupCodes;
}

/** Waiting and recently decided console access requests, or null for support members. */
export async function getAccessRequests() {
  const data = await serverApi<{
    waiting: { id: string; name: string; email: string; createdAt: string }[];
    decided: { id: string; name: string; status: "approved" | "declined"; decidedAt: string }[];
  }>("/access-requests", { optional: true });
  if (!data) return null;
  return {
    waiting: data.waiting.map((r) => ({ ...r, asked: formatAgo(r.createdAt) })),
    decided: data.decided.map((d) => ({ ...d, when: formatAgo(d.decidedAt) })),
  };
}

export async function getSession(): Promise<SessionInfo> {
  return serverGet<SessionInfo>("/auth/session");
}

/** The team task sheet. */
export async function getTasks() {
  return serverGet<import("@/components/tasks/TaskSheet").TaskSheetData>("/tasks");
}
