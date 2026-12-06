import type { IconName } from "@/components/ui/Icon";
import type { Role } from "./nav";

/** One line in a details group: label on the left, value on the right (BP "Your supervision"). */
export type DetailRow = { label: string; value: string };

/** A notification switch (BP "Notifications"). */
export type ToggleRow = {
  id: string;
  icon: IconName;
  title: string;
  detail: string;
  /** Phone wording where it differs ("tap" for "click"). */
  phoneDetail?: string;
  on: boolean;
};

export type Profile = {
  initials: string;
  name: string;
  /** "SP/4471. adaeze.okoro@university.edu.ng" */
  idLine: string;
  /** Phone version where it is shorter (R15 drops the email). */
  phoneIdLine?: string;
  /** Blue chip under the name. */
  chip: string;
  details: { title: string; rows: DetailRow[]; note: string };
  notifications: ToggleRow[];
  /** R15 (phone only): "Get help from the project office" in Account. */
  help?: boolean;
};

const LOW_DATA: ToggleRow = {
  id: "lowData",
  icon: "offline",
  title: "Low-data mode",
  detail: "Loads text first and holds images until you click",
  phoneDetail: "Loads text first and holds images until you tap",
  on: false,
};

/** Sample profiles per role, copied from the profile frames (BP supervisor, R15 student, …). */
export const PROFILES: Partial<Record<Role, Profile>> = {
  student: {
    initials: "KU",
    name: "Kenechi Uche",
    idLine: "19/66KE/01234. kenechi.uche@students.university.edu.ng",
    phoneIdLine: "19/66KE/01234",
    chip: "BSc Environmental Science",
    details: {
      title: "Your programme",
      rows: [
        { label: "Department", value: "Environmental Science" },
        { label: "Level", value: "400 level" },
        { label: "Session", value: "2026/27" },
        { label: "Supervisor", value: "Dr. Adaeze Okoro" },
      ],
      note: "Something wrong here? The project office can correct it.",
    },
    notifications: [
      { id: "sms", icon: "phone", title: "Text me when my supervisor replies", detail: "0803 000 0000. Works without data.", on: true },
      { id: "deadlines", icon: "mail", title: "Email me before deadlines", detail: "Three days and one day before", on: true },
      LOW_DATA,
    ],
    help: true,
  },
  supervisor: {
    initials: "AO",
    name: "Dr. Adaeze Okoro",
    idLine: "SP/4471. adaeze.okoro@university.edu.ng",
    chip: "Supervisor, Environmental Science",
    details: {
      title: "Your supervision",
      rows: [
        { label: "Department", value: "Environmental Science" },
        { label: "Main area", value: "GIS" },
        { label: "Session", value: "2026/27" },
        { label: "Students", value: "42 of 45" },
      ],
      note: "Something wrong here? The project office can correct it.",
    },
    notifications: [
      { id: "sms", icon: "phone", title: "Text me when a student sends work", detail: "0803 000 0000. Works without data.", on: true },
      { id: "summary", icon: "mail", title: "Email me a morning summary", detail: "Only on days something is waiting", on: true },
      LOW_DATA,
    ],
  },
};
