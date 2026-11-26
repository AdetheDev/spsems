// Sample audit entries until the SPSEMS API exists. The page shows a "Sample data" pill.
// Kept here rather than in lib/ because the root .gitignore's lib/ rule stops the dev
// server from picking up changes there.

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

export const auditEntries: AuditEntry[] = [
  { id: "a5", when: "Today, 09:14", daysAgo: 0, who: "Ayo", action: "Issued setup code", subject: "SPS-7730-PB2", institution: "[Pilot institution B]" },
  { id: "a4", when: "Today, 08:02", daysAgo: 0, who: "Ayo", action: "Signed in to the console", institution: null },
  { id: "a3", when: "12 Nov, 15:02", daysAgo: 14, who: "KWASU", action: "Finished institution setup", institution: "Kwara State University" },
  { id: "a2", when: "12 Nov, 14:40", daysAgo: 14, who: "KWASU", action: "Used setup code", subject: "SPS-4821-KWA", institution: "Kwara State University" },
  { id: "a1", when: "5 Nov, 10:30", daysAgo: 21, who: "Ayo", action: "Issued setup code", subject: "SPS-4821-KWA", institution: "Kwara State University" },
];
