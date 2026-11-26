// Sample team until the SPSEMS API exists. The page shows a "Sample data" pill.
// Kept out of lib/ for the same reason as components/audit/sample-entries.ts.

export type TeamRole = "Team lead" | "Support";

export type TeamMember = {
  id: string;
  name: string;
  isYou?: boolean;
  role: TeamRole;
  twoStepOn: boolean;
  lastActive: string;
};

export const teamMembers: TeamMember[] = [
  { id: "ayo", name: "Ayo", isYou: true, role: "Team lead", twoStepOn: true, lastActive: "Now" },
  { id: "teammate", name: "[Teammate name]", role: "Support", twoStepOn: true, lastActive: "Yesterday" },
];

export const roleDescriptions: { role: TeamRole; description: string }[] = [
  { role: "Team lead", description: "Sets up institutions, issues setup codes and manages the team." },
  { role: "Support", description: "Answers support requests. Can't issue setup codes or change institutions." },
];
