/**
 * Institution setup (O1–O4 desktop, OM1–OM4 phone). The first project-office
 * admin does this once; it sets the name, crest, colours and email domain
 * everyone else sees. components/auth/SetupFlow.tsx renders it.
 */
import type { FieldDef } from "./signup";

export type SetupStep = {
  title: string;
  intro: string;
  /** OM frames word some intros differently on phones. */
  phoneIntro?: string;
  fields?: FieldDef[];
};

export const SETUP_STORY = {
  headline: "Set up SPSEMS for your institution.",
  intro: "Do this once. Everyone who signs in after you sees your crest, your colours and your campus.",
  next: [
    "We pick three colours from your crest and check they are easy to read.",
    "Your photos play behind the sign-in page.",
    "Staff and students sign up with your university email.",
  ],
};

export const SETUP_STEP_COUNT = 3;

const STATES = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River",
  "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "FCT Abuja", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano",
  "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo",
  "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara",
];

/** Steps 2 (crest and colours) and 3 (sign-in photos) have their own layouts in SetupFlow. */
export const SETUP_STEPS: SetupStep[] = [
  {
    title: "About your institution",
    intro: "This is how your institution appears across SPSEMS.",
    phoneIntro: "This is how your institution appears across SPSEMS. You can change it later in Settings.",
    fields: [
      { name: "institution", label: "Institution name", kind: "text", required: true, autoComplete: "organization" },
      { name: "short", label: "Short name", kind: "text", help: "Shown where space is tight.", required: true },
      { name: "type", label: "Type", kind: "picker", options: ["University", "Polytechnic", "College of Education"] },
      { name: "state", label: "State", kind: "picker", options: STATES, initial: "Kwara" },
      { name: "website", label: "Website", kind: "text", help: "Optional." },
      {
        name: "domain",
        label: "University email domain",
        kind: "text",
        help: "Staff and students must sign up with an address ending in this.",
        required: true,
      },
      { name: "code", label: "Setup code", kind: "text", help: "From your SPSEMS welcome email. It works once.", required: true },
    ],
  },
  {
    title: "Your crest and colours",
    intro: "We show your crest on the sign-in page and take your colours from it.",
  },
  {
    title: "Sign-in photos",
    intro: "Five pictures that play behind your sign-in page. The first is your crest.",
  },
];

/** Shown in the previews when step 1 is left blank (opened with ?step=). */
export const SAMPLE_INSTITUTION = { name: "Kwara State University", short: "KWASU", domain: "kwasu.edu.ng", state: "Kwara" };

/**
 * O3 sample campus pictures (after the crest, which is always first).
 * Placeholders cropped from the O3 frame until the full-size exports arrive.
 */
export const SAMPLE_PHOTOS = [
  { id: "senate", src: "/brand/campus/senate.jpg", caption: "Senate building" },
  { id: "library", src: "/brand/campus/library.jpg", caption: "Library" },
  { id: "lecture", src: "/brand/campus/lecture-theatre.jpg", caption: "Lecture theatre" },
  { id: "convocation", src: "/brand/campus/convocation.jpg", caption: "Convocation" },
];

/** O4: the dark panel takes the institution's colours once setup is done. */
export const SETUP_DONE_STORY = {
  headline: "Your sign-in page is ready.",
  intro: "SPSEMS now uses your colours everywhere: buttons, links, panels and highlights.",
};

/** The sample crest shown in O2 until the admin uploads their own. */
export const SAMPLE_CREST = { src: "/brand/kwasu-crest.png", name: "kwasu-crest.png", details: "PNG · 459 × 415 px" };

export type ColourKey = "button" | "panel" | "highlight";

/** O2 "Colours from your crest". Buttons and panels carry white text, so they must pass 4.5 : 1. */
export const SETUP_COLOURS: { key: ColourKey; role: string; hex: string; detail: string; whiteText: boolean }[] = [
  {
    key: "button",
    role: "Buttons and links",
    hex: "#057D38",
    detail: "darkened from #069241 so white text and links stay readable",
    whiteText: true,
  },
  { key: "panel", role: "Panels and headings", hex: "#023618", detail: "a deep shade of your green, for white text on top", whiteText: true },
  { key: "highlight", role: "Highlights", hex: "#BF9F62", detail: "used as a soft tint behind selected items", whiteText: false },
];

/** Colours found in the crest, offered as chips in the colour editor (O2b). */
export const CREST_PALETTE = ["#069241", "#057D38", "#023618", "#BF9F62"];

/** The ink colour used for text on light highlights. */
export const INK = "#20252F";

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two #RRGGBB colours. */
export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
