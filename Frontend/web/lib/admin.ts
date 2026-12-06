import type { AvatarTone } from "@/components/ui/badges";

/** Sample data for the project-office screens (C1 Cycle overview). */
export const CYCLE = {
  department: "Environmental Science",
  session: "2026/27",
  closes: "28 Nov",
  unassigned: 6,
  projects: 128,
  waiting7: 11,
  cleared: 0,
  cap: 45,
  /** Amber bar from this many students. */
  nearCap: 42,
};

export type Load = { initials: string; name: string; students: number; tone: AvatarTone; oldestDays: number };

export const SUPERVISOR_LOAD: Load[] = [
  { initials: "AO", name: "Dr. Adaeze Okoro", students: 42, tone: "amber", oldestDays: 9 },
  { initials: "SE", name: "Prof. Samuel Eze", students: 44, tone: "amber", oldestDays: 12 },
  { initials: "IA", name: "Dr. Ibrahim Abdullahi", students: 31, tone: "blue", oldestDays: 5 },
  { initials: "GO", name: "Dr. Grace Oyelaran", students: 18, tone: "blue", oldestDays: 1 },
  { initials: "YT", name: "Mr. Yusuf Tijani", students: 12, tone: "ink", oldestDays: 0 },
];

export type Unassigned = {
  id: string;
  title: string;
  student: string;
  area: string;
  /** The area written out, for the assign dialog (C2). */
  areaLong: string;
  /** Initials of the supervisor with spare capacity in this area (smart matching's pick). */
  suggested: string;
  /** Which supervisors' research areas match, and how (C2 "Area match: …"). */
  matches: Record<string, string>;
  /** Postgraduate (MSc, PhD…): needs a main supervisor and a co-supervisor (C2m). */
  degree?: string;
  /** Smart matching's co-supervisor pick (postgraduate only). */
  coSuggested?: string;
};

/** C1 lists the first four of the six unassigned projects. */
export const UNASSIGNED: Unassigned[] = [
  { id: "p1", title: "Solar dryer for cassava chips", student: "Bisi Adeyemi", area: "Agric. data", areaLong: "agricultural data", suggested: "GO", matches: { GO: "agricultural data", IA: "data" } },
  { id: "p2", title: "Hostel complaint tracker", student: "Musa Garba", area: "Web systems", areaLong: "web systems", suggested: "IA", matches: { IA: "web systems" } },
  { id: "p3", title: "Sign-language flashcard app", student: "Ngozi Eke", area: "Mobile, HCI", areaLong: "mobile and HCI", suggested: "GO", matches: { GO: "mobile" } },
  { id: "p4", title: "Bus fare price checker", student: "Femi Ojo", area: "Data", areaLong: "data", suggested: "YT", matches: { YT: "data", IA: "data" } },
];

export const CLEARED = [{ id: "c1", title: "Clinic appointment reminder study", student: "Amaka Obi", signed: "20 Oct" }];

/** The other unassigned projects (C1 shows four of six). C2m opens the postgraduate one. */
export const MORE_UNASSIGNED: Unassigned[] = [
  {
    id: "p5",
    title: "Rainfall runoff model for Asa River",
    student: "Ifeoma Nwosu",
    area: "Hydrology",
    areaLong: "hydrology",
    degree: "MSc",
    suggested: "IA",
    coSuggested: "GO",
    matches: { IA: "data", GO: "agricultural data" },
  },
];

/** C3 / AP6 Clearance record (last cycle's cleared project). */
export const CLEARANCE_RECORD = {
  title: "Clinic appointment reminder study",
  student: "Amaka Obi",
  department: "Environmental Science",
  session: "2025/26",
  signatures: [
    { stage: "Proposal", value: "Approved", phoneValue: "Proposal approved", who: "Prof. Samuel Eze, Supervisor", date: "22 Sep 2025" },
    { stage: "Supervision", value: "4 of 4 check-ins reviewed", phoneValue: "4 of 4 check-ins reviewed", who: "Prof. Samuel Eze, Supervisor", date: "2 Oct 2025" },
    { stage: "Final evaluation", value: "17 / 20, approved for defence", phoneValue: "Final evaluation, 17 / 20", who: "Prof. Samuel Eze, Supervisor", date: "12 Oct 2025" },
    { stage: "Defence", value: "Passed with minor corrections", phoneValue: "Defence passed, minor corrections", who: "Panel of 3, Department", date: "18 Oct 2025" },
    { stage: "Clearance", value: "Cleared for binding", phoneValue: "Cleared for binding", who: "Miriam Adebayo, Project office", date: "20 Oct 2025" },
  ],
  path: [
    { title: "Proposal", detail: "Approved 22 Sep" },
    { title: "Supervision", detail: "4 of 4 check-ins" },
    { title: "Final evaluation", detail: "17 / 20" },
    { title: "Clearance", detail: "Cleared 20 Oct" },
  ],
  data: [
    "Kept for 5 years after graduation, then deleted (department policy: to confirm).",
    "The student can download a copy at any time.",
    "Exports are logged with who downloaded and when.",
  ],
};

export type Hall = {
  name: string;
  building: string;
  seats: number;
  projector: boolean;
  notFree?: string;
  addedBy: string;
};

/** C4 / AP12 Hall register. */
export const HALLS: Hall[] = [
  { name: "Seminar room A", building: "Environmental Science", seats: 40, projector: true, addedBy: "Prof. Ade Lawal (HOD)" },
  { name: "Seminar room B", building: "Environmental Science", seats: 30, projector: true, addedBy: "Prof. Ade Lawal (HOD)" },
  { name: "Faculty lecture theatre 1", building: "Faculty building", seats: 120, projector: true, addedBy: "Project office" },
  { name: "Physical Sciences Hall 2", building: "Physical Sciences", seats: 80, projector: false, addedBy: "Project office" },
  { name: "ICT Centre lab 3", building: "ICT Centre", seats: 36, projector: true, notFree: "Wed 12 May", addedBy: "Project office" },
];

export const BUILDINGS = ["Environmental Science", "Faculty building", "Physical Sciences", "ICT Centre"];

export type PendingTopic = {
  id: string;
  title: string;
  /** Students and kind, as in the row: "Bisi Adeyemi (individual)". */
  who: string;
  sent: string;
  area: string;
  /** Detail panel (only the first topic is written out in C5). */
  detail?: {
    people: string;
    problem: string;
    match: { initials: string; name: string; reason: string; score: string; load: string };
    note: string;
    told: string;
  };
};

/** C5 Topics to approve, oldest first. */
export const PENDING_TOPICS: PendingTopic[] = [
  {
    id: "t1",
    title: "Neighbourhood flood risk map",
    who: "Kenechi Uche, Amaka Obi, Sadiq Lawal (group of 3)",
    sent: "13 Oct",
    area: "GIS, flood mapping",
    detail: {
      people: "Group of 3: Kenechi Uche, Amaka Obi, Sadiq Lawal. BSc Environmental Science. Sent 13 Oct.",
      problem:
        "Residents lose property to flash floods each rainy season, but there is no shared record of which streets flood.",
      match: { initials: "AO", name: "Dr. Adaeze Okoro", reason: "GIS and flood mapping", score: "0.92", load: "42 of 45 students" },
      note: "Good topic. Keep the study area small.",
      told: "Kenechi, Amaka and Sadiq were told by SMS.",
    },
  },
  { id: "t2", title: "Solar dryer for cassava chips", who: "Bisi Adeyemi (individual)", sent: "14 Oct", area: "Crop processing" },
  { id: "t3", title: "Crop disease image classifier", who: "Kunle Ade, MSc (individual)", sent: "14 Oct", area: "Machine learning" },
  { id: "t4", title: "Bus fare price checker", who: "Femi Ojo (individual)", sent: "15 Oct", area: "Price data, web" },
  { id: "t5", title: "Hostel complaint tracker", who: "Musa Garba, Tayo Ojo (group of 2)", sent: "15 Oct", area: "Web systems" },
  { id: "t6", title: "Sign-language flashcard app", who: "Ngozi Eke (individual)", sent: "16 Oct", area: "Mobile, accessibility" },
];

/** C6 Students without a topic: random groups of up to 5, topics from lecturers' banks. */
export const NO_TOPIC = {
  closed: "17 Oct",
  students: [
    "Tolu Adewale", "Chioma Eze", "Ibrahim Sani", "Grace Ola", "Femi Ade",
    "Zara Musa", "Peter Obi", "Aisha Bello", "Dayo Ige", "Kemi Ajayi",
    "Yemi Olu", "Bayo Lawal",
  ],
  seed: 7310,
  bank: [
    { title: "Rainwater harvesting sizing tool", supervisor: "Dr. Grace Oyelaran" },
    { title: "Air quality sensor dashboard", supervisor: "Mr. Yusuf Tijani" },
    { title: "Groundwater quality log app", supervisor: "Dr. Adaeze Okoro" },
    { title: "Campus waste sorting study", supervisor: "Prof. Samuel Eze" },
  ],
};

/** C7 Student lists from supervisors (Excel files). */
export const STUDENT_LISTS = {
  expected: 6,
  files: [
    { file: "okoro-students.xlsx", supervisor: "Dr. Adaeze Okoro", students: 8, date: "28 Apr" },
    { file: "oyelaran-students.xlsx", supervisor: "Dr. Grace Oyelaran", students: 11, date: "27 Apr" },
    { file: "tijani-students.xlsx", supervisor: "Mr. Yusuf Tijani", students: 6, date: "29 Apr" },
    { file: "abdullahi-students.xlsx", supervisor: "Dr. Ibrahim Abdullahi", students: 9, date: "30 Apr" },
    { file: "eze-students.xlsx", supervisor: "Prof. Chukwuma Eze", students: 5, date: "26 Apr" },
  ],
  missing: { supervisor: "Dr. Funke Adewale", due: "2 May" },
  header: ["Matric number", "Name", "Group or individual", "Programme", "Topic", "Status"],
  /** okoro-students.xlsx, as the preview shows it. */
  rows: [
    ["19/66KE/01234", "Kenechi Uche", "Group: flood risk map (3)", "BSc", "Neighbourhood flood risk map", "Ready"],
    ["19/66KE/01241", "Amaka Obi", "Group: flood risk map (3)", "BSc", "Neighbourhood flood risk map", "Ready"],
    ["19/66KE/01258", "Sadiq Lawal", "Group: flood risk map (3)", "BSc", "Neighbourhood flood risk map", "Ready"],
    ["19/66KE/01302", "Halima Sule", "Individual", "BSc", "Campus shuttle tracker", "Ready"],
    ["19/66KE/01319", "Zainab Bello", "Individual", "BSc", "Exam timetable clash checker", "Ready"],
    ["19/66KE/01377", "Chidi Nwosu", "Individual", "BSc", "Market price SMS bot", "Ready"],
    ["19/66KE/01290", "Ayo Bello", "Individual", "BSc", "Solar irrigation controller", "Ready"],
    ["19/66KE/01345", "Favour Daniel", "Individual", "BSc", "Clinic queue SMS reminders", "Ready"],
  ],
};

/** L1–L3 / AP7–AP9 Smart matching. */
export const MATCHING = {
  model: "Model v3, trained 2 Nov 2026 on 412 past assignments from 3 cycles",
  phoneModel: "Model v3, trained 2 Nov on 412 past assignments.",
  uses: [
    { wide: "Each student's approved topic and proposal summary", phone: "Each student's approved topic and summary" },
    { wide: "Each supervisor's main area of expertise and other areas (from sign-up)", phone: "Each supervisor's areas of expertise" },
    { wide: "Current load against the cap of 45", phone: "Current load against the cap of 45" },
    { wide: "Past assignments and how those projects went (for training)", phone: "Past assignments and how they went" },
  ],
  neverUses: ["Names, gender, age or state of origin", "Grades, fees or attendance", "Messages between students and supervisors"],
  steps: [
    { name: "Collect", detail: "6 approved topics, 5 supervisor profiles" },
    { name: "Read", detail: "Turns topics and expertise into comparable text features" },
    { name: "Train", detail: "Learns from 412 past assignments" },
    { name: "Assign", detail: "Best match within each supervisor's capacity" },
    { name: "You approve", detail: "Review, change or reject each one" },
  ],
  waiting: [
    { initials: "BA", tone: "ink", name: "Bisi Adeyemi", topic: "Solar dryer for cassava chips" },
    { initials: "CO", tone: "blue", name: "Chika Obi", topic: "Flood early-warning by SMS" },
    { initials: "KA", tone: "amber", name: "Kunle Ade", topic: "Crop disease image classifier" },
    { initials: "FO", tone: "green", name: "Femi Ojo", topic: "Bus fare price checker" },
    { initials: "MG", tone: "amber", name: "Musa Garba", topic: "Hostel complaint tracker" },
    { initials: "NE", tone: "ink", name: "Ngozi Eke", topic: "Sign-language flashcard app" },
  ] as { initials: string; tone: AvatarTone; name: string; topic: string }[],
  atRisk: { flagged: 4, detail: "1 high, 3 medium" },
};

export type Suggestion = {
  id: string;
  student: string;
  topic: string;
  /** Desktop supervisor line and the one under it. */
  supervisor: string;
  sub: string;
  /** Phone card: supervisor as one line. */
  phoneSupervisor: string;
  score: number;
  why: string;
  alternative: string;
  low?: boolean;
  /** Initials for the load after approval (main first). */
  initials: string[];
};

/** L3 / AP9: six suggestions, low confidence left unticked. */
export const SUGGESTIONS: Suggestion[] = [
  { id: "s1", student: "Bisi Adeyemi", topic: "Solar dryer for cassava chips", supervisor: "Dr. Grace Oyelaran", sub: "19 of 45 after", phoneSupervisor: "Dr. Grace Oyelaran", score: 0.91, why: "Drying, crop processing ↔ agricultural data", alternative: "Mr. Tijani, 0.62", initials: ["GO"] },
  { id: "s2", student: "Chika Obi", topic: "Flood early-warning by SMS", supervisor: "Dr. Adaeze Okoro", sub: "43 of 45 after", phoneSupervisor: "Dr. Adaeze Okoro", score: 0.88, why: "Flood mapping ↔ GIS, remote sensing", alternative: "Dr. Abdullahi, 0.71", initials: ["AO"] },
  { id: "s3", student: "Kunle Ade, MSc", topic: "Crop disease image classifier", supervisor: "Dr. Grace Oyelaran, main", sub: "Co: Dr. Ibrahim Abdullahi", phoneSupervisor: "Dr. Oyelaran (main), Dr. Abdullahi (co)", score: 0.84, why: "Image classification ↔ machine learning", alternative: "Dr. Oyelaran, 0.77", initials: ["GO", "IA"] },
  { id: "s4", student: "Femi Ojo", topic: "Bus fare price checker", supervisor: "Mr. Yusuf Tijani", sub: "13 of 45 after", phoneSupervisor: "Mr. Yusuf Tijani", score: 0.79, why: "Price data, web app ↔ web systems", alternative: "Dr. Abdullahi, 0.66", initials: ["YT"] },
  { id: "s5", student: "Musa Garba", topic: "Hostel complaint tracker", supervisor: "Mr. Yusuf Tijani", sub: "14 of 45 after", phoneSupervisor: "Mr. Yusuf Tijani", score: 0.74, why: "Ticketing, web forms ↔ web systems", alternative: "Dr. Oyelaran, 0.52", initials: ["YT"] },
  { id: "s6", student: "Ngozi Eke", topic: "Sign-language flashcard app", supervisor: "Dr. Ibrahim Abdullahi", sub: "33 of 45 after", phoneSupervisor: "No good match. Choose yourself.", score: 0.41, why: "Low confidence: no supervisor lists sign language or accessibility. Choose manually.", alternative: "Choose…", low: true, initials: ["IA"] },
];

export type RiskFlag = {
  initials: string;
  /** Desktop and phone frames tone the avatars differently. */
  tone: AvatarTone;
  phoneTone: AvatarTone;
  name: string;
  topic: string;
  level: "high" | "medium";
  reasons: { text: string; phone?: string; supervisorSide?: boolean }[];
  /** Phone shows the first reason only for medium flags. */
  phoneReasons: number;
  action: string;
  message?: string;
};

/** L4 / AP11 At-risk students, sorted by risk, then how long it has lasted. */
export const AT_RISK: RiskFlag[] = [
  {
    initials: "AB", tone: "green", phoneTone: "amber", name: "Ayo Bello", topic: "Solar irrigation controller", level: "high",
    reasons: [
      { text: "Waiting 8 days for supervisor reply", phone: "Waiting 8 days for a supervisor reply", supervisorSide: true },
      { text: "Proposal not approved; window closes in 21 days", phone: "Proposal window closes in 21 days" },
    ],
    phoneReasons: 2, action: "Nudge supervisor", message: "Message Ayo",
  },
  {
    initials: "HS", tone: "ink", phoneTone: "blue", name: "Halima Sule", topic: "Campus shuttle tracker", level: "medium",
    reasons: [{ text: "Check-in 2 is 9 days late" }, { text: "Two revisions requested on check-in 1" }],
    phoneReasons: 1, action: "Message Halima",
  },
  {
    initials: "TO", tone: "ink", phoneTone: "blue", name: "Tunde Okafor", topic: "Library seat booking app", level: "medium",
    reasons: [{ text: "No activity for 21 days" }],
    phoneReasons: 1, action: "Message Tunde",
  },
  {
    initials: "ZB", tone: "blue", phoneTone: "blue", name: "Zainab Bello", topic: "Exam timetable clash checker", level: "medium",
    reasons: [{ text: "Proposal revised 3 times" }, { text: "Topic changed once" }],
    phoneReasons: 1, action: "Suggest a meeting",
  },
];

export const RISK_MODEL = {
  signals: [
    "Days since the last submission",
    "Check-ins late against the cycle plan",
    "Number of revisions requested",
    "How long the student has waited for the supervisor",
    "Time in the current stage, compared with the cohort",
  ],
  never: "Grades, fees, demographics, or the content of messages.",
  quality: { title: "On the 2025/26 cycle", text: "Flagged 7 of the 9 students who later finished late, with 4 false alarms (sample figures; to be measured)." },
  note: "\"Supervisor-side\" marks delays the student does not control, so support goes to the right person.",
};

export type PhoneQueueItem = {
  id: string;
  initials: string;
  title: string;
  student: string;
  first: string;
  degree: "BSc" | "MSc";
  /** "BSc, web systems" in the list; "BSc. Area: web systems." on the card. */
  area: string;
  /** AP2: choices for one supervisor (best first); disabled ones are at the cap. */
  options?: { initials: string; detail: string; disabled?: boolean }[];
  /** AP4: main and co-supervisor picks for postgraduates. */
  pair?: { main: string; co: string };
};

/** AP1 phone home: the six unassigned projects, oldest first (the card is the first). */
export const PHONE_QUEUE: PhoneQueueItem[] = [
  {
    id: "q1", initials: "BA", title: "Solar dryer for cassava chips", student: "Bisi Adeyemi", first: "Bisi", degree: "BSc", area: "agricultural data",
    options: [
      { initials: "GO", detail: "Best match: crop processing. 19 of 45 after." },
      { initials: "YT", detail: "Good match. 13 of 45 after." },
      { initials: "SE", detail: "At 44 of 45. Asked for no more this cycle.", disabled: true },
    ],
  },
  { id: "q2", initials: "KA", title: "Crop disease image classifier", student: "Kunle Ade", first: "Kunle", degree: "MSc", area: "machine learning", pair: { main: "IA", co: "GO" } },
  {
    id: "q3", initials: "MG", title: "Hostel complaint tracker", student: "Musa Garba", first: "Musa", degree: "BSc", area: "web systems",
    options: [
      { initials: "YT", detail: "Best match: web systems. 13 of 45 after." },
      { initials: "IA", detail: "Good match. 32 of 45 after." },
      { initials: "SE", detail: "At 44 of 45. Asked for no more this cycle.", disabled: true },
    ],
  },
  {
    id: "q4", initials: "NE", title: "Sign-language flashcard app", student: "Ngozi Eke", first: "Ngozi", degree: "BSc", area: "mobile and HCI",
    options: [
      { initials: "IA", detail: "Closest: mobile. 32 of 45 after." },
      { initials: "GO", detail: "Some overlap. 19 of 45 after." },
      { initials: "SE", detail: "At 44 of 45. Asked for no more this cycle.", disabled: true },
    ],
  },
  {
    id: "q5", initials: "FO", title: "Bus fare price checker", student: "Femi Ojo", first: "Femi", degree: "BSc", area: "data",
    options: [
      { initials: "YT", detail: "Best match: data. 13 of 45 after." },
      { initials: "IA", detail: "Good match. 32 of 45 after." },
      { initials: "SE", detail: "At 44 of 45. Asked for no more this cycle.", disabled: true },
    ],
  },
  {
    id: "q6", initials: "CO", title: "Flood early-warning by SMS", student: "Chika Obi", first: "Chika", degree: "BSc", area: "GIS",
    options: [
      { initials: "AO", detail: "Best match: GIS. 43 of 45 after." },
      { initials: "IA", detail: "Good match. 32 of 45 after." },
      { initials: "SE", detail: "At 44 of 45. Asked for no more this cycle.", disabled: true },
    ],
  },
];

/** AP4: what each supervisor's line says when picked as main or co. */
export const PAIR_DETAIL: Record<string, string> = {
  IA: "Machine learning. 32 of 45 after.",
  GO: "Crop processing. 20 of 45 after.",
  YT: "Data and web. 13 of 45 after.",
  AO: "GIS. 43 of 45 after.",
};

export type Thread = {
  id: string;
  initials: string;
  tone: AvatarTone;
  name: string;
  role: string;
  preview: string;
  time: string;
  unread?: boolean;
  firstName: string;
};

/** AP15 Admin messages: help requests; group notices come from the coordinator. */
export const THREADS: Thread[] = [
  { id: "eze", initials: "SE", tone: "ink", name: "Prof. Samuel Eze", firstName: "Prof. Eze", role: "Supervisor, 44 of 45 students", preview: "I am at 44 students. Please do not assign more to me this cycle; two of my students need extra time on data collection.", time: "09:30" },
  { id: "bisi", initials: "BA", tone: "amber", name: "Bisi Adeyemi", firstName: "Bisi", role: "Student, BSc Environmental Science", preview: "I still do not have a supervisor. What should I do?", time: "Yesterday", unread: true },
  { id: "musa", initials: "MG", tone: "amber", name: "Musa Garba", firstName: "Musa", role: "Student, BSc Environmental Science", preview: "Can I change my project topic?", time: "Yesterday", unread: true },
  { id: "okoro", initials: "AO", tone: "blue", name: "Dr. Adaeze Okoro", firstName: "Dr. Okoro", role: "Supervisor, 42 of 45 students", preview: "Thanks for the reminder.", time: "Mon" },
];

/** AP16: Prof. Eze's thread. */
export const THREAD_EZE = {
  day: "Today",
  messages: [
    { from: "them" as const, text: "Good morning. I am at 44 students. Please do not assign more to me this cycle; two of my students need extra time on data collection.", meta: "09:30" },
    { from: "me" as const, text: "Understood. I will route new projects to Dr. Oyelaran and Mr. Tijani, who have spare capacity.", meta: "09:41, read" },
  ],
  system: "Bisi Adeyemi was assigned to Dr. Grace Oyelaran. Added to the cycle log.",
};
