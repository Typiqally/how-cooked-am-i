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

type BuiltInSet = { key: string; match: RegExp; typicalPay: number; rows: ChipRow[]; chips: Chip[] };

/**
 * For players without a job title. Checked before the job sets, so "retired engineer"
 * or "CS student" gets the life they have now, not the job they had or will have.
 * Anchored where a real job shares the word ("student advisor", "parent coach").
 */
const NO_JOB_SETS: BuiltInSet[] = [
  {
    key: "student",
    match: /student$|^studying\b|^phd( candidate)?$|^undergrad/i,
    typicalPay: 0,
    rows: [],
    chips: [
      c("essays", "📝", "Writing essays", 95),
      c("readings", "📚", "Doing the readings", 85),
      c("problemsets", "🧮", "Problem sets", 85),
      c("slides", "📊", "Group project slides", 85),
      c("extensions", "📧", "Emailing for extensions", 95),
      c("citations", "🔍", "Research and citations", 85),
      c("cramming", "🧠", "Cramming for exams", 60),
      c("presenting", "🗣️", "Presenting to the class", 35),
      c("exams", "✍️", "Sitting exams in a hall", 15),
      c("lab", "🧪", "Lab work", 25),
      c("sidejob", "☕", "Part-time job at a café", 15),
      c("social", "🍻", "Student society nights", 5),
    ],
  },
  {
    key: "between-jobs",
    match: /\bunemployed\b|between jobs|^job.?(hunting|seeking|seeker|searching)$|looking for (a )?(job|work)|^laid off|out of work|jobless/i,
    typicalPay: 0,
    rows: [],
    chips: [
      c("coverletters", "📄", "Writing cover letters", 95),
      c("cv", "🧾", "Tailoring my CV for the 40th time", 90),
      c("applying", "🔁", "Mass-applying on LinkedIn", 95),
      c("boards", "📱", "Refreshing job boards", 85),
      c("assignments", "🧠", "Take-home assignments", 80),
      c("paperwork", "🏛️", "Benefits paperwork", 80),
      c("learning", "📚", "Learning a new skill", 60),
      c("freelance", "💼", "Freelance gigs on the side", 60),
      c("recruiters", "📞", "Calling recruiters back", 40),
      c("interviews", "🎤", "Job interviews", 35),
      c("networking", "🤝", "Networking coffees", 25),
      c("oddjobs", "🔧", "Odd jobs and fixing things", 10),
    ],
  },
  {
    key: "retired",
    match: /\bretired?\b|retiree|pensioner/i,
    typicalPay: 1,
    rows: [],
    chips: [
      c("forwarding", "📧", "Forwarding chain emails", 95),
      c("reviews", "💬", "Writing strongly worded reviews", 95),
      c("news", "📰", "Reading the news, having opinions", 85),
      c("trips", "✈️", "Planning trips", 85),
      c("admin", "🧾", "Taxes and pension admin", 80),
      c("techsupport", "📱", "Asking family to fix the phone", 70),
      c("volunteering", "🙋", "Volunteering", 20),
      c("doctor", "🩺", "Doctor's appointments", 20),
      c("diy", "🔨", "DIY projects", 10),
      c("sports", "⛳", "Golf, padel or the gym", 5),
      c("gardening", "🌱", "Gardening", 5),
      c("grandkids", "👶", "Watching the grandkids", 5),
    ],
  },
  {
    key: "parent",
    match: /^parent$|^(stay.?at.?home|full.?time) (parent|mom|mum|dad)$|homemaker|house(wife|husband)/i,
    typicalPay: 0,
    rows: [],
    chips: [
      c("mealplans", "🛒", "Meal plans and shopping lists", 90),
      c("calendar", "🗓️", "Family calendar and admin", 85),
      c("groupchat", "💬", "The class group chat", 85),
      c("homework", "📚", "Homework help", 80),
      c("budget", "🧾", "Household budget", 80),
      c("parties", "🎂", "Planning birthday parties", 70),
      c("taxi", "🚗", "Taxi service to every activity", 25),
      c("pretend", "🧸", "Playing pretend for hours", 15),
      c("cleaning", "🧹", "Cleaning, again", 15),
      c("cooking", "🍝", "Cooking dinner", 10),
      c("laundry", "🧺", "Laundry mountains", 10),
      c("meltdowns", "🩹", "Handling meltdowns", 5),
    ],
  },
];

const JOB_SETS: BuiltInSet[] = [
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

/** Built-in set for a job title, or null when no keyword matches. */
export function builtInChips(job: string): ChipSet | null {
  const title = job.trim();
  const set = [...NO_JOB_SETS, ...JOB_SETS].find((s) => s.match.test(title));
  if (!set) return null;
  return { key: set.key, chips: [...set.chips, GOOSE_CHIP], rows: set.rows, typicalPay: set.typicalPay };
}

export function genericChips(): ChipSet {
  return { key: "generic", chips: [...GENERIC, GOOSE_CHIP], rows: [], typicalPay: 1 };
}

const ENGINEER_REFERENCE = JOB_SETS[0].chips.map((x) => `${x.label} ${x.exposure}`).join(", ");

/** How every AI prompt scores a task, so AI-written and typed tasks share one scale. */
export const EXPOSURE_SCALE = `Exposure scale: 90-100 AI does it fully today; 60-89 AI does it with a human reviewing; 30-59 AI helps; 0-29 AI can't (physical, in-person, accountability).
Calibrate against this reference for software engineers: ${ENGINEER_REFERENCE}.`;
