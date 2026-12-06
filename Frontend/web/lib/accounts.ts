import type { Role } from "./nav";

/**
 * Sample accounts for the prototype. Sign-in "works out your role from your
 * account" by looking the identifier up here. Any password is accepted.
 */
export const SAMPLE_ACCOUNTS: { ids: string[]; role: Role }[] = [
  { ids: ["kenechi.uche@students.university.edu.ng", "19/66ke/01234"], role: "student" },
  { ids: ["adaeze.okoro@university.edu.ng", "sp/0417"], role: "supervisor" },
  { ids: ["miriam.adebayo@university.edu.ng"], role: "admin" },
  { ids: ["tunde.bakare@university.edu.ng"], role: "coordinator" },
];

export function roleFor(identifier: string): Role | null {
  const id = identifier.trim().toLowerCase();
  return SAMPLE_ACCOUNTS.find((a) => a.ids.includes(id))?.role ?? null;
}

/** Sign-up roles, in the order the screens show them. */
export const SIGN_UP_ROLES = [
  {
    role: "student",
    label: "Student",
    title: "Student",
    blurb: "Send your topic, proposal and reports.",
    icon: "user",
    buttonIcon: "proposal",
  },
  {
    role: "supervisor",
    label: "Lecturer",
    title: "Supervisor",
    blurb: "Approve topics, review work and send your student list.",
    icon: "people",
    buttonIcon: "evaluations",
  },
  {
    role: "admin",
    label: "Admin",
    title: "Project office or HOD",
    blurb: "Assign supervisors, register halls and issue clearance.",
    icon: "projects",
    buttonIcon: "people",
  },
  {
    role: "coordinator",
    label: "Coordinator",
    title: "Coordinator",
    blurb: "Allocate panels and publish presentation schedules.",
    icon: "present",
    buttonIcon: "present",
  },
] as const;
