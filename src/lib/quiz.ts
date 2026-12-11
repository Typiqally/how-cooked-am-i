// Quiz content and scoring. Pure functions only: shared by the browser and the server,
// so the server recomputes the score instead of trusting the client.

import { storedAppeal, type Appeal } from "./appeal-rules.ts";

export type Option = { id: string; emoji: string; label: string; mod?: number };
export type QuestionId = "intern" | "blame" | "json" | "pay";
/** Questions no longer asked whose answers still sit in stored entries. */
export type RetiredQuestionId = "beach";
type ScoredQuestionId = QuestionId | RetiredQuestionId;
export type Question<Id extends string = QuestionId> = { id: Id; prompt: string; options: Option[] };
export type Answers = Record<QuestionId, string>;
type StoredAnswers = Partial<Record<ScoredQuestionId, string>>;

export type Chip = { id: string; emoji: string; label: string; exposure: number };
export type ChipRow = { id: "level" | "specialty"; prompt: string; options: Option[] };
export type ChipSet = { key: string; chips: Chip[]; rows: ChipRow[]; typicalPay: number };

export const QUESTIONS: Question[] = [
  {
    id: "intern",
    prompt: "Could an intern do what you do after a week of watching you?",
    options: [
      { id: "easily", emoji: "🫠", label: "Easily", mod: 15 },
      { id: "crying", emoji: "😭", label: "With a lot of crying", mod: 0 },
      { id: "fire", emoji: "🔥", label: "They'd burn the place down", mod: -15 },
    ],
  },
  {
    id: "blame",
    prompt: "When it goes wrong, who gets blamed?",
    options: [
      { id: "notme", emoji: "😎", label: "Not me", mod: 10 },
      { id: "me", emoji: "⚖️", label: "Literally me", mod: -15 },
    ],
  },
  {
    id: "json",
    prompt: "Do you know JSON?",
    options: [
      { id: "format", emoji: "🤓", label: "Yes, it's a data format", mod: -5 },
      { id: "guy", emoji: "🤝", label: "Personally? Great guy", mod: 10 },
      { id: "who", emoji: "🤔", label: "Who is JSON?", mod: 15 },
      { id: "iam", emoji: "🙋", label: "I am JSON", mod: 0 },
    ],
  },
  {
    id: "pay",
    prompt: "How's the money?",
    options: [
      { id: "0", emoji: "💸", label: "Broke" },
      { id: "1", emoji: "🏠", label: "Fine" },
      { id: "2", emoji: "💰💰", label: "Comfy" },
      { id: "3", emoji: "💰💰💰💰", label: "Loaded" },
      { id: "hidden", emoji: "🤐", label: "Trust me bro" },
    ],
  },
];

/**
 * Retired questions, never asked again. Kept so breakdowns of entries answered back then
 * still add up to their stored score. Remove only once no stored entry carries their id.
 */
const RETIRED_QUESTIONS: Question<RetiredQuestionId>[] = [
  {
    id: "beach",
    prompt: "Could you do your job from a beach with a laptop?",
    options: [
      { id: "yes", emoji: "🏖️", label: "Yes", mod: 15 },
      { id: "half", emoji: "🤷", label: "Half", mod: 0 },
      { id: "no", emoji: "🔧", label: "No, I touch real things", mod: -15 },
    ],
  },
];

const SCORED_QUESTIONS: Question<ScoredQuestionId>[] = [...QUESTIONS, ...RETIRED_QUESTIONS];

export const ESCAPE_PLANS: Option[] = [
  { id: "goose", emoji: "🪿", label: "Goose farm" },
  { id: "plumb", emoji: "🔧", label: "Learn to plumb" },
  { id: "podcast", emoji: "🎙️", label: "Start a podcast" },
  { id: "bakery", emoji: "🥐", label: "Open the bakery" },
  { id: "assistant", emoji: "🫡", label: "Apply to be its assistant" },
];

/** "denial" is no longer assigned (it came from the retired ChatGPT question) but stays for stored entries. */
export type AiTag = "cooking" | "denial" | "meat_proxy";
export type Tier = { name: string; min: number; emoji: string };

export const TIERS: Tier[] = [
  { name: "Raw", min: 0, emoji: "🥩" },
  { name: "Medium", min: 20, emoji: "🍳" },
  { name: "Well Done", min: 40, emoji: "🔥" },
  { name: "Burnt", min: 60, emoji: "💨" },
  { name: "Permanent Underclass", min: 80, emoji: "⚰️" },
];

export const AI_TAGS: Record<AiTag, { emoji: string; label: string; line: string }> = {
  cooking: { emoji: "🧑‍🍳", label: "cooking", line: "Uses AI instead of being replaced by it." },
  denial: { emoji: "🙈", label: "in denial", line: "Won't touch AI. AI will touch them." },
  meat_proxy: { emoji: "🥩", label: "meat proxy", line: "Forwards what AI says. Adds nothing but latency." },
};

/** Landmarks drawn on every chart. x = exposure (0..100), y = pay (0..3). */
export const LANDMARKS = [
  { id: "plumber", emoji: "🔧", name: "The Plumber", caption: "Undefeated.", x: 8, y: 2.4 },
  { id: "goose", emoji: "🪿", name: "The Goose Farm", caption: "Legend status: the guy who did it.", x: 2, y: 0.2 },
] as const;

export const GOOSE_CHIP: Chip = { id: "goose", emoji: "🪿", label: "Researching goose farms", exposure: 0 };

export const JSON_WHO_LINE = "JSON is not coming to save you.";

export function optionFor(q: ScoredQuestionId, id: string | null | undefined): Option | undefined {
  return SCORED_QUESTIONS.find((x) => x.id === q)?.options.find((o) => o.id === id);
}

export function escapeFor(id: string | null | undefined): Option | undefined {
  return ESCAPE_PLANS.find((o) => o.id === id);
}

export function isComplete(a: Partial<Answers>): a is Answers {
  return QUESTIONS.every((q) => q.options.some((o) => o.id === a[q.id]));
}

/** Average exposure of the tapped chips; 50 when nothing was tapped. */
export function taskExposure(chips: Chip[]): number {
  if (chips.length === 0) return 50;
  return chips.reduce((s, c) => s + c.exposure, 0) / chips.length;
}

export type ScorePart = {
  id: "tasks" | ScoredQuestionId | "level" | "appeal";
  emoji: string;
  label: string;
  detail: string;
  /** Why the AI gave these points, when it judged this answer. */
  reason?: string;
  points: number;
};
/** `parts` always add up to `raw`; `score` is `raw` clamped to 0..100. */
export type ScoreBreakdown = { parts: ScorePart[]; raw: number; score: number; /** True when the AI set the answer points. */ judged: boolean };

/** The most points the AI may add or take off for one answer. The server enforces it. */
export const ANSWER_POINTS_LIMIT = 20;
/** Points the AI gave one answer, and why. */
export type AnswerPoints = { points: number; reason: string };
/** AI points per answer, stored as `answers.points`. Entries scored by the formula have none. */
export type JudgedPoints = Partial<Record<ScoredQuestionId, AnswerPoints>>;

/** Current questions whose answer moves the score. The rest (pay) never do. */
export const JUDGED_QUESTIONS = QUESTIONS.filter((q) => q.options.some((o) => o.mod !== undefined));

const REASON_MAX = 120;

/**
 * Validates AI points, from the model or from a stored entry: unknown questions and
 * malformed values are dropped, points are rounded and clamped to ±ANSWER_POINTS_LIMIT.
 * The model's output is never trusted as is, because the job title it reads is player
 * text and the score ranks a public board. Null when nothing usable is left.
 */
export function judgedPoints(raw: unknown): JudgedPoints | null {
  if (!raw || typeof raw !== "object") return null;
  const out: JudgedPoints = {};
  for (const { id } of MOD_PARTS) {
    const v: unknown = (raw as Record<string, unknown>)[id];
    if (!v || typeof v !== "object") continue;
    const { points, reason } = v as Record<string, unknown>;
    if (typeof points !== "number" || !Number.isFinite(points)) continue;
    out[id] = {
      points: clamp(Math.round(points), -ANSWER_POINTS_LIMIT, ANSWER_POINTS_LIMIT),
      reason: typeof reason === "string" ? reason.trim().slice(0, REASON_MAX) : "",
    };
  }
  return Object.keys(out).length > 0 ? out : null;
}

export type BreakdownInput = {
  /** Rounded average exposure of the tapped chips (50 when none). */
  exposure: number;
  taskCount: number;
  answers: StoredAnswers;
  /** The level picked on the tasks screen, for jobs that have one. */
  level: { id: string; mod: number } | null;
  /** AI points per answer; an answer without them gets the option's fixed `mod`. */
  points?: JudgedPoints | null;
  /** A denied appeal adds its penalty on top. */
  appeal?: Appeal | null;
};

// An entry holds either "intern" or the retired "beach", never both.
const MOD_PARTS: { id: ScoredQuestionId; emoji: string; label: string }[] = [
  { id: "intern", emoji: "🧑‍🎓", label: "Intern test" },
  { id: "beach", emoji: "🏖️", label: "Laptop job" },
  { id: "blame", emoji: "⚖️", label: "Blame shield" },
  { id: "json", emoji: "🤝", label: "JSON" },
];

/**
 * The score split into the parts that move it: the tasks set the base, the answers add or
 * subtract. Answer points come from the AI when it judged them, else from the fixed
 * formula. All points are whole numbers, so rounding the base first gives the same total
 * as rounding the sum.
 */
export function scoreBreakdown({ exposure, taskCount, answers, level, points, appeal }: BreakdownInput): ScoreBreakdown {
  const parts: ScorePart[] = [
    {
      id: "tasks",
      emoji: "🧠",
      label: "Your tasks",
      detail: taskCount === 0 ? "None tapped, so we guessed" : `Average AI exposure of ${taskCount} task${taskCount === 1 ? "" : "s"}`,
      points: exposure,
    },
  ];
  let judged = false;
  for (const m of MOD_PARTS) {
    const o = optionFor(m.id, answers[m.id]);
    if (!o) continue;
    const ai = points?.[m.id];
    if (ai) judged = true;
    parts.push({ ...m, detail: o.label, points: ai ? ai.points : (o.mod ?? 0), ...(ai?.reason ? { reason: ai.reason } : {}) });
  }
  if (level) {
    parts.push({ id: "level", emoji: "🎓", label: "Seniority", detail: titleCase(level.id), points: level.mod });
  }
  if (appeal) {
    parts.push({ id: "appeal", emoji: "🧑‍⚖️", label: "Appeal denied", detail: `“${appeal.plea}”`, points: appeal.penalty });
  }
  const raw = parts.reduce((s, p) => s + p.points, 0);
  return { parts, raw, score: clamp(raw, 0, 100), judged };
}

/**
 * The fixed formula on its own: average exposure of tapped chips + the options' fixed
 * modifiers and level, with no AI points. scoreBreakdown without `points` gives the same.
 */
export function cookedScore(chips: Chip[], a: Partial<Answers>, levelMod = 0): number {
  return scoreBreakdown({
    exposure: Math.round(taskExposure(chips)),
    taskCount: chips.length,
    answers: a,
    level: levelMod ? { id: "level", mod: levelMod } : null,
  }).score;
}

/**
 * Rebuilds the breakdown of a stored entry, with the AI points it was scored with, if any.
 * Entries saved before `level_mod` was stored get the level back from the score, which is
 * exact unless the score was clamped.
 */
export function storedBreakdown(s: {
  exposure: number;
  score: number;
  taskCount: number;
  answers: Record<string, unknown>;
}): ScoreBreakdown {
  const answers: StoredAnswers = {};
  for (const q of SCORED_QUESTIONS) {
    const v = s.answers[q.id];
    if (typeof v === "string") answers[q.id] = v;
  }
  const base = { exposure: s.exposure, taskCount: s.taskCount, answers, points: judgedPoints(s.answers.points), appeal: storedAppeal(s.answers) };
  const levelId = typeof s.answers.level === "string" ? s.answers.level : null;
  if (!levelId) return scoreBreakdown({ ...base, level: null });
  const stored = s.answers.level_mod;
  const mod = typeof stored === "number" ? stored : s.score - scoreBreakdown({ ...base, level: null }).raw;
  return scoreBreakdown({ ...base, level: { id: levelId, mod } });
}

function titleCase(id: string): string {
  return id.charAt(0).toUpperCase() + id.slice(1);
}

export function aiTag(a: Answers): AiTag {
  return a.json === "guy" ? "meat_proxy" : "cooking";
}

export function payLevel(a: Answers, typicalPay: number): { pay: number; hidden: boolean } {
  if (a.pay === "hidden") return { pay: typicalPay, hidden: true };
  return { pay: clamp(Number(a.pay) || 0, 0, 3), hidden: false };
}

export function tierFor(score: number): Tier {
  return [...TIERS].reverse().find((t) => score >= t.min) ?? TIERS[0];
}

/** Distance on the chart to the goose farm, reported in "km" for the joke. */
export function gooseKm(exposure: number, pay: number): string {
  const g = LANDMARKS[1];
  const dx = (exposure - g.x) / 10;
  const dy = (pay - g.y) * 2;
  return Math.sqrt(dx * dx + dy * dy).toFixed(1);
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}
