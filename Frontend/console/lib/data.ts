// Server-side loaders: fetch from the backend and shape the answers for the console's
// components. Only used from server components (it reads the session cookies).

import { serverGet } from "./api/server";
import { daysAgo, formatAgo, formatWhen } from "./format";
import { roleLabel, statusLabel, type AuditEntry, type CurrentUser, type Institution, type SupportRequest, type TeamMember } from "./types";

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
  const me = await serverGet<{ name: string; initials: string; role: string }>("/me");
  return { ...me, role: roleLabel(me.role) };
}

/** Every support request, unsolved first. */
export async function getSupportRequests() {
  const { requests } = await serverGet<{ requests: ApiRequestRow[] }>("/support");
  return requests.map((r) => ({ id: r.id, subject: r.subject, status: statusLabel(r.status) }));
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
    members: { id: string; name: string; role: string; lastActiveAt: string | null; twoStepOn: boolean; isYou: boolean }[];
  }>("/team");
  return members.map((m) => ({
    id: m.id,
    name: m.name,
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
