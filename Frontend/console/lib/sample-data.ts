// Sample data until the SPSEMS API exists. Pages that read from here show a "Sample data" pill.

export const currentUser = { name: "Ayo", initials: "AY", role: "Team lead" };
export type Institution = { id: string; name: string; shortName: string };

export const institutions: Institution[] = [
  { id: "kwasu", name: "Kwara State University", shortName: "KWASU" },
];

export type SupportStatus = "New" | "Open" | "Solved";

export type SupportMessage = { author: string; sentAt: string; body: string };

export type SupportRequest = {
  id: string;
  subject: string;
  institutionId: string;
  openedAt: string;
  openedAgo: string;
  status: SupportStatus;
  assignedTo: string | null;
  messages: SupportMessage[];
};

export const supportRequests: SupportRequest[] = [
  {
    id: "sign-in-link-not-arriving",
    subject: "Sign-in link not arriving",
    institutionId: "kwasu",
    openedAt: "Today, 07:12",
    openedAgo: "2 hours ago",
    status: "New",
    assignedTo: null,
    messages: [
      {
        author: "[Project office lead], KWASU",
        sentAt: "Today, 07:12",
        body: "Several final-year students say the sign-in link never reaches their inbox. It happens most with school email addresses. Can you check?",
      },
    ],
  },
  {
    id: "supervisor-list-out-of-date",
    subject: "Supervisor list out of date",
    institutionId: "kwasu",
    openedAt: "Yesterday, 16:40",
    openedAgo: "yesterday",
    status: "New",
    assignedTo: null,
    messages: [
      {
        author: "[Project office lead], KWASU",
        sentAt: "Yesterday, 16:40",
        body: "Two supervisors who left last session still show up when students pick a supervisor.",
      },
    ],
  },
];

export const getSupportRequest = (id: string) => supportRequests.find((r) => r.id === id);
export const getInstitution = (id: string) => institutions.find((i) => i.id === id);
export const openSupportCount = supportRequests.filter((r) => r.status !== "Solved").length;
