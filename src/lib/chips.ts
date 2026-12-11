// Built-in task chip sets, matched by keywords in the job title. These work without AI,
// and their scores are the reference the AI is asked to stay consistent with.
import { GOOSE_CHIP, type Chip, type ChipRow, type ChipSet } from "./quiz.ts";

const c = (id: string, emoji: string, label: string, exposure: number): Chip => ({ id, emoji, label, exposure });

const ENGINEER_ROWS: ChipRow[] = [
  {
    id: "level",
    prompt: "Level",
    options: [
      { id: "junior", emoji: "🐣", label: "Junior", mod: 10 },
      { id: "mid", emoji: "🧑‍💻", label: "Mid", mod: 0 },
      { id: "senior", emoji: "🧓", label: "Senior", mod: -5 },
      { id: "staff", emoji: "👔", label: "Staff and up", mod: -15 },
    ],
  },
  {
    id: "specialty",
    prompt: "Specialty",
    options: [
      { id: "frontend", emoji: "⚛️", label: "Frontend" },
      { id: "backend", emoji: "🗄️", label: "Backend" },
      { id: "infra", emoji: "☁️", label: "Infra" },
      { id: "mobile", emoji: "📱", label: "Mobile" },
      { id: "ml", emoji: "🧠", label: "ML" },
    ],
  },
];

const SETS: { key: string; match: RegExp; typicalPay: number; rows: ChipRow[]; chips: Chip[] }[] = [
  {
    key: "engineer",
    match: /engineer|developer|\bdev\b|programmer|coder|swe|software|frontend|backend|full.?stack|devops|sre/i,
    typicalPay: 2,
    rows: ENGINEER_ROWS,
    chips: [
      c("crud", "🧱", "CRUD endpoints", 90),
      c("figma", "🎨", "Figma → React", 85),
      c("tests", "🧪", "Writing tests", 85),
      c("docs", "📝", "Docs nobody reads", 90),
      c("migrations", "🔁", "Migrations and upgrades", 75),
      c("bugs", "🐛", "Fixing bugs from tickets", 70),
      c("prs", "👀", "Reviewing PRs", 55),
      c("oncall", "🔥", "On call at 3am", 40),
      c("design", "🏗️", "System design", 35),
      c("meetings", "🗣️", "Meetings and pushing back on PMs", 25),
      c("customers", "🤝", "Talking to customers", 20),
      c("mentoring", "🧑‍🏫", "Mentoring", 20),
      c("hardware", "🔌", "Hardware and embedded", 15),
      c("security", "🔐", "Security and signing off", 30),
      c("prompting", "🤖", "Prompting Claude and reading diffs", 95),
    ],
  },
  {
    key: "designer",
    match: /design|ux|ui\b|product designer|illustrat|brand/i,
    typicalPay: 2,
    rows: [],
    chips: [
      c("mockups", "🖼️", "Pushing pixels in Figma", 80),
      c("icons", "✨", "Icons and illustrations", 85),
      c("variants", "🎛️", "Making 14 button variants", 90),
      c("research", "🔍", "User interviews", 25),
      c("workshops", "🧩", "Running workshops", 30),
      c("systems", "📐", "Design system upkeep", 70),
      c("defending", "🛡️", "Defending your choices to stakeholders", 25),
      c("copy", "✍️", "Writing UI copy", 85),
      c("handoff", "📦", "Dev handoff and redlines", 80),
      c("taste", "👁️", "Having taste", 30),
      c("moodboards", "🌈", "Moodboards", 85),
      c("prototyping", "🕹️", "Prototyping interactions", 65),
    ],
  },
  {
    key: "pm",
    match: /\bpm\b|product manager|product owner|program manager|project manager|scrum/i,
    typicalPay: 2,
    rows: [],
    chips: [
      c("prds", "📄", "Writing PRDs", 90),
      c("jira", "🎫", "Grooming Jira tickets", 85),
      c("roadmaps", "🗺️", "Roadmaps nobody follows", 80),
      c("status", "📊", "Status updates", 90),
      c("meetings", "📅", "Back-to-back meetings", 40),
      c("customers", "🤝", "Talking to customers", 25),
      c("prioritising", "⚖️", "Saying no to things", 35),
      c("alignment", "🔄", "\"Aligning stakeholders\"", 30),
      c("specs", "🧾", "Turning Slack threads into specs", 90),
      c("data", "📈", "Pulling numbers for the deck", 80),
      c("decisions", "🎯", "Making the call when it matters", 25),
      c("vibes", "✨", "Keeping the team's vibes up", 20),
    ],
  },
  {
    key: "founder",
    match: /founder|ceo|cto|co-?founder|entrepreneur|owner|startup/i,
    typicalPay: 0,
    rows: [],
    chips: [
      c("pitch", "📈", "Pitch decks", 85),
      c("fundraising", "💸", "Fundraising meetings", 30),
      c("hiring", "🧑‍🤝‍🧑", "Hiring", 35),
      c("sales", "🤝", "Selling to customers", 30),
      c("linkedin", "💼", "Posting on LinkedIn", 95),
      c("emails", "📧", "Investor update emails", 90),
      c("vision", "🔭", "\"Vision\"", 40),
      c("firefighting", "🧯", "Putting out fires", 35),
      c("coding", "⌨️", "Still writing the code yourself", 80),
      c("legal", "⚖️", "Signing things you didn't read", 30),
      c("pivoting", "🔄", "Pivoting", 50),
      c("crying", "😭", "Crying in the car", 5),
    ],
  },
];

const GENERIC: Chip[] = [
  c("emails", "📧", "Answering emails", 85),
  c("meetings", "📅", "Meetings", 30),
  c("slides", "📊", "Making slides", 80),
  c("reports", "📝", "Writing reports", 85),
  c("spreadsheets", "🧮", "Spreadsheets", 80),
  c("research", "🔍", "Research and summaries", 85),
  c("admin", "🗂️", "Scheduling and admin", 85),
  c("customers", "🤝", "Talking to customers", 25),
  c("managing", "🧑‍🤝‍🧑", "Managing people", 25),
  c("handson", "🔧", "Hands-on physical work", 10),
  c("signoff", "✍️", "Signing off on things", 25),
  c("fixing", "🧯", "Fixing things when they break", 45),
];

export function normalizeJob(job: string): string {
  return job.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}

/** Built-in set for a job title, or null when no keyword matches. */
export function builtInChips(job: string): ChipSet | null {
  const set = SETS.find((s) => s.match.test(job));
  if (!set) return null;
  return { key: set.key, chips: [...set.chips, GOOSE_CHIP], rows: set.rows, typicalPay: set.typicalPay };
}

export function genericChips(): ChipSet {
  return { key: "generic", chips: [...GENERIC, GOOSE_CHIP], rows: [], typicalPay: 1 };
}

export const ENGINEER_REFERENCE = SETS[0].chips.map((x) => `${x.label} ${x.exposure}`).join(", ");
