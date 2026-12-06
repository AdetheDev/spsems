import type { IconName } from "@/components/ui/Icon";

export type Role = "student" | "supervisor" | "admin" | "coordinator";

export type NavItem = {
  href: string;
  label: string;
  icon: IconName;
  /** Sample unread count until messaging is wired up. */
  badge?: number;
  /** Other pages that belong under this item (C7 Student lists sits under Home). */
  also?: string[];
};

export type RoleShell = {
  /** Sidebar items on desktop, in Figma order. */
  sidebar: NavItem[];
  /** Phone tab bar (four tabs; Profile is always last). */
  tabs: NavItem[];
  user: { name: string; detail: string; initials: string; email: string };
};

/** Sidebar and tab bar per role, from the B1, C1, K1 and D3 frames and the M Tab bar components. */
export const SHELLS: Record<Role, RoleShell> = {
  student: {
    sidebar: [
      { href: "/student", label: "Home", icon: "home" },
      { href: "/student/project", label: "Project", icon: "progress" },
      { href: "/student/messages", label: "Messages", icon: "message", badge: 1 },
    ],
    tabs: [
      { href: "/student", label: "Home", icon: "home" },
      { href: "/student/project", label: "Project", icon: "progress" },
      { href: "/student/messages", label: "Messages", icon: "message", badge: 1 },
      { href: "/student/profile", label: "Profile", icon: "user" },
    ],
    user: {
      name: "Kenechi Uche",
      detail: "BSc Environmental Science",
      initials: "KU",
      email: "kenechi.uche@students.university.edu.ng",
    },
  },
  supervisor: {
    sidebar: [
      { href: "/supervisor", label: "Home", icon: "home" },
      { href: "/supervisor/students", label: "Students", icon: "people" },
      { href: "/supervisor/topics", label: "Topic bank", icon: "proposal" },
      { href: "/supervisor/messages", label: "Messages", icon: "message", badge: 1 },
    ],
    tabs: [
      { href: "/supervisor", label: "Home", icon: "home" },
      { href: "/supervisor/students", label: "Students", icon: "people" },
      { href: "/supervisor/messages", label: "Messages", icon: "message", badge: 1 },
      { href: "/supervisor/profile", label: "Profile", icon: "user" },
    ],
    user: {
      name: "Dr. Adaeze Okoro",
      detail: "Supervisor",
      initials: "AO",
      email: "adaeze.okoro@university.edu.ng",
    },
  },
  admin: {
    sidebar: [
      { href: "/admin", label: "Home", icon: "home", also: ["/admin/students"] },
      { href: "/admin/topics", label: "Topics", icon: "proposal" },
      { href: "/admin/matching", label: "Matching", icon: "spark" },
      { href: "/admin/clearance", label: "Clearance", icon: "sign" },
      { href: "/admin/halls", label: "Halls", icon: "present" },
      { href: "/admin/messages", label: "Messages", icon: "message", badge: 1 },
    ],
    tabs: [
      { href: "/admin", label: "Home", icon: "home" },
      { href: "/admin/matching", label: "Matching", icon: "spark" },
      { href: "/admin/messages", label: "Messages", icon: "message", badge: 1 },
      { href: "/admin/profile", label: "Profile", icon: "user" },
    ],
    user: {
      name: "Miriam Adebayo",
      detail: "Project office",
      initials: "MA",
      email: "miriam.adebayo@university.edu.ng",
    },
  },
  coordinator: {
    sidebar: [
      { href: "/coordinator", label: "Home", icon: "home" },
      { href: "/coordinator/panels", label: "Panels", icon: "present" },
      { href: "/coordinator/scores", label: "Scores", icon: "reports" },
      { href: "/coordinator/notices", label: "Notices", icon: "announce" },
    ],
    tabs: [
      { href: "/coordinator", label: "Home", icon: "home" },
      { href: "/coordinator/panels", label: "Panels", icon: "present" },
      { href: "/coordinator/notices", label: "Notices", icon: "announce" },
      { href: "/coordinator/profile", label: "Profile", icon: "user" },
    ],
    user: {
      name: "Mr. Tunde Bakare",
      detail: "Project coordinator",
      initials: "TB",
      email: "tunde.bakare@university.edu.ng",
    },
  },
};

/** Home is active only on its exact path; other items also match their sub-pages. */
export function isActive(pathname: string, href: string, isHome: boolean, also: string[] = []) {
  if (also.some((a) => pathname === a || pathname.startsWith(`${a}/`))) return true;
  return isHome ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}
