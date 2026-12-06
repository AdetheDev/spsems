/**
 * Sign-up content per role, copied from the E2 (desktop) and R2 / SU / AD / CO
 * (phone) frames. The wizard in components/auth/SignUpFlow.tsx renders it.
 */
export type SignUpRole = "student" | "supervisor" | "admin" | "coordinator";

export type FieldDef = {
  name: string;
  label: string;
  kind: "text" | "email" | "tel" | "password" | "select" | "picker";
  options?: string[];
  help?: string;
  required?: boolean;
  /** Minimum length for passwords. */
  min?: number;
  autoComplete?: string;
  /** Narrow column next to the following field (Title + Full name). */
  narrow?: boolean;
  /** Shares a row, half and half, with the following field (O1 Short name + Type). */
  pair?: boolean;
  /** Starting value for a picker when it is not the first option. */
  initial?: string;
};

export type StepDef = {
  title: string;
  intro: string;
  fields: FieldDef[];
  /** The privacy checkbox (last step). */
  agree?: boolean;
  /** Small note above the button on the last step. */
  footnote?: string;
};

export type RoleFlow = {
  /** Words used in "You are creating a … account." */
  noun: string;
  story: { headline: string; intro: string; next: string[] };
  steps: StepDef[];
  /** Check-your-email text after the address. */
  done: string;
  /**
   * Where the circle drawing and the light sit in the dark panel (px from the
   * top), per the role's E2 frames. The drawing value is Figma's "Path art" top − 4.
   */
  artTop?: number;
  glowTop?: number;
};

const TITLES = ["Dr.", "Prof.", "Mr.", "Mrs.", "Ms."];
const DEPARTMENTS = ["Environmental Science", "Computer Science", "Electrical Engineering", "Civil Engineering"];

const email = (help: string): FieldDef => ({
  name: "email",
  label: "University email",
  kind: "email",
  help,
  required: true,
  autoComplete: "email",
});
const staffNumber: FieldDef = {
  name: "staff",
  label: "Staff number",
  kind: "text",
  help: "As printed on your staff ID.",
  required: true,
};
const secure = (min: number, passwordHelp: string, phoneHelp: string, footnote?: string): StepDef => ({
  title: "Secure your account",
  intro: "Last step. You can change these later in settings.",
  fields: [
    { name: "password", label: "Password", kind: "password", help: passwordHelp, required: true, min, autoComplete: "new-password" },
    { name: "phone", label: "Phone for text alerts", kind: "tel", help: phoneHelp, autoComplete: "tel" },
  ],
  agree: true,
  footnote,
});

export const PROGRAMMES = [
  { code: "BSc", name: "Bachelor of Science", postgraduate: false },
  { code: "PGD", name: "Postgraduate Diploma", postgraduate: false },
  { code: "MSc", name: "Master of Science", postgraduate: true },
  { code: "MBA", name: "Master of Business Administration", postgraduate: true },
  { code: "PhD", name: "Doctor of Philosophy", postgraduate: true },
];

export const SIGN_UP_FLOWS: Record<SignUpRole, RoleFlow> = {
  student: {
    noun: "student",
    story: {
      headline: "Start your project, dissertation or thesis here.",
      intro:
        "For BSc, MSc, PGD, MBA and PhD students. Submit your proposal, see your supervisor's feedback and keep every version in one place.",
      next: [
        "Your department confirms your matric number, usually within 2 working days.",
        "The project office assigns your supervisor.",
        "You submit your proposal and track each decision.",
      ],
    },
    steps: [
      {
        title: "About you",
        intro: "We use these to find your record at the university.",
        fields: [
          { name: "name", label: "Full name", kind: "text", required: true, autoComplete: "name" },
          { name: "matric", label: "Matric number", kind: "text", help: "As printed on your ID card.", required: true },
          email("We send your confirmation link here."),
        ],
      },
      {
        title: "Your programme",
        intro: "This sets your stages, deadlines and who reviews your work.",
        fields: [
          {
            name: "programme",
            label: "Programme",
            kind: "select",
            help: "Choose the degree your project, dissertation or thesis is for.",
          },
          { name: "department", label: "Department", kind: "picker", options: DEPARTMENTS },
          {
            name: "level",
            label: "Level or year",
            kind: "picker",
            options: ["400 level", "500 level", "Year 1", "Year 2", "Year 3"],
            help: "Level for BSc. Year of study for postgraduate programmes.",
          },
        ],
      },
      secure(8, "At least 8 characters.", "Optional. We text you when your supervisor replies, even with no data."),
    ],
    done: "Open it on this phone to finish setting up.",
  },
  supervisor: {
    noun: "supervisor",
    story: {
      headline: "Supervise without the paperwork.",
      intro: "See who has waited longest, review proposals and check-ins, and sign final evaluations in one place.",
      next: [
        "Your Head of Department approves your account.",
        "The project office assigns students, using your research areas and capacity.",
        "Your review queue fills as students submit.",
      ],
    },
    steps: [
      {
        title: "About you",
        intro: "We use these to confirm you teach at the university.",
        fields: [
          { name: "title", label: "Title", kind: "picker", options: TITLES, narrow: true },
          { name: "name", label: "Full name", kind: "text", required: true, autoComplete: "name" },
          staffNumber,
          email("We send your sign-in link here."),
        ],
      },
      {
        title: "How you supervise",
        intro: "The project office uses this when it assigns students to you.",
        fields: [
          { name: "department", label: "Department", kind: "picker", options: DEPARTMENTS },
          {
            name: "expertise",
            label: "Main area of expertise",
            kind: "picker",
            options: ["Geographic information systems", "Remote sensing", "Environmental modelling", "Climate science"],
            help: "The discipline you know best.",
          },
          { name: "other", label: "Other areas you can supervise", kind: "text", help: "Optional. Topics close to your expertise." },
          {
            name: "capacity",
            label: "How many students you can take",
            kind: "picker",
            options: ["45 students", "40 students", "30 students", "20 students", "10 students"],
            help: "The department cap. Your Head of Department can lower it.",
          },
        ],
      },
      secure(
        8,
        "At least 8 characters.",
        "Optional. We text you when something needs your action, even with no data.",
        "Your Head of Department approves lecturer accounts before students are assigned to you.",
      ),
    ],
    done: "After you confirm it, your Head of Department approves your account. We email you when it is ready.",
    artTop: 771,
    glowTop: 784,
  },
  admin: {
    noun: "project office",
    story: {
      headline: "Run the project office for your department.",
      intro: "Assign supervisors, watch workload and waiting times, and issue clearance for binding.",
      next: [
        "We check your invitation code.",
        "You set up the academic cycle and add or import students and lecturers.",
        "Supervisors get assigned and the cycle starts.",
      ],
    },
    steps: [
      {
        title: "About you",
        intro: "We use these to confirm you work in the department.",
        fields: [
          { name: "name", label: "Full name", kind: "text", required: true, autoComplete: "name" },
          staffNumber,
          email("We send your sign-in link here."),
        ],
      },
      {
        title: "Your office",
        intro: "This decides which records you can open.",
        fields: [
          {
            name: "office",
            label: "Your role",
            kind: "picker",
            options: ["Project office (department admin)", "Head of Department"],
            help: "Heads of Department choose Head of Department.",
          },
          {
            name: "department",
            label: "Department you manage",
            kind: "picker",
            options: DEPARTMENTS,
            help: "You only see records in this department.",
          },
          {
            name: "code",
            label: "Invitation code",
            kind: "text",
            help: "From your institution's SPSEMS owner. Ask your ICT unit if you do not have one.",
            required: true,
          },
        ],
      },
      secure(
        12,
        "At least 12 characters, because admin accounts see every record.",
        "Optional. We text you when something needs your action, even with no data.",
        "Every action you take on a record is logged with your name.",
      ),
    ],
    done: "Open it to finish setting up, then start the cycle and register your presentation halls.",
    artTop: 729,
    glowTop: 700,
  },
  coordinator: {
    noun: "coordinator",
    story: {
      headline: "Coordinate presentations across departments.",
      intro: "Schedule presentation sessions, set deadlines and send notices to students, supervisors and admins.",
      next: [
        "An admin confirms your invitation code.",
        "You choose the departments you coordinate.",
        "You publish presentation sessions and deadline reminders.",
      ],
    },
    steps: [
      {
        title: "About you",
        intro: "We use these to confirm you work in the faculty.",
        fields: [
          // Coordinator frames (E2 / CO1) show "Mr." as the sample title
          { name: "title", label: "Title", kind: "picker", options: ["Mr.", "Mrs.", "Ms.", "Dr.", "Prof."], narrow: true },
          { name: "name", label: "Full name", kind: "text", required: true, autoComplete: "name" },
          staffNumber,
          email("We send your sign-in link here."),
        ],
      },
      {
        title: "What you coordinate",
        intro: "You allocate panels and publish schedules for these departments.",
        fields: [
          {
            name: "faculty",
            label: "Faculty",
            kind: "picker",
            options: ["Faculty of Science", "Faculty of Engineering"],
          },
          {
            name: "departments",
            label: "Departments",
            kind: "picker",
            options: ["Environmental Science and 2 more", "Environmental Science", "All departments in the faculty"],
            help: "You only see students in these departments.",
          },
          {
            name: "code",
            label: "Invitation code",
            kind: "text",
            help: "Issued by an admin. Coordinator accounts are invitation-only.",
            required: true,
          },
        ],
      },
      secure(
        12,
        "At least 12 characters.",
        "Optional. We text you when something needs your action, even with no data.",
        "Notices you send are one-way. Students reply to their supervisor or the project office.",
      ),
    ],
    done: "Open it to finish setting up, then you can allocate panels and publish presentation schedules.",
    artTop: 714,
    glowTop: 670,
  },
};
