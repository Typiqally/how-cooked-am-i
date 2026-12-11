// Quiz content and scoring. Pure functions only: shared by the browser and the server,
// so the server recomputes the score instead of trusting the client.

export type Option = { id: string; emoji: string; label: string; mod?: number };
export type QuestionId = "beach" | "blame" | "ai" | "json" | "pay";
export type Question = { id: QuestionId; prompt: string; options: Option[] };
export type Answers = Record<QuestionId, string>;

export type Chip = { id: string; emoji: string; label: string; exposure: number };
export type ChipRow = { id: "level" | "specialty"; prompt: string; options: Option[] };
export type ChipSet = { key: string; chips: Chip[]; rows: ChipRow[]; typicalPay: number };

export const QUESTIONS: Question[] = [
  {
    id: "beach",
    prompt: "Could you do your job from a beach with a laptop?",
    options: [
      { id: "yes", emoji: "🏖️", label: "Yes", mod: 15 },
      { id: "half", emoji: "🤷", label: "Half", mod: 0 },
      { id: "no", emoji: "🔧", label: "No, I touch real things", mod: -15 },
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
    id: "ai",
    prompt: "How much of your job does ChatGPT already do?",
    options: [
      { id: "most", emoji: "🤖", label: "Most of it" },
      { id: "some", emoji: "💌", label: "Some" },
      { id: "none", emoji: "🙅", label: "None" },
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
    prompt: "How paid are you?",
    options: [
      { id: "0", emoji: "💸", label: "Broke" },
      { id: "1", emoji: "🏠", label: "Fine" },
      { id: "2", emoji: "💰💰", label: "Comfy" },
      { id: "3", emoji: "💰💰💰💰", label: "Loaded" },
      { id: "hidden", emoji: "🤐", label: "Trust me bro" },
    ],
  },
];

export const ESCAPE_PLANS: Option[] = [
  { id: "goose", emoji: "🪿", label: "Goose farm" },
  { id: "plumb", emoji: "🔧", label: "Learn to plumb" },
  { id: "podcast", emoji: "🎙️", label: "Start a podcast" },
  { id: "bakery", emoji: "🥐", label: "Open the bakery" },
  { id: "assistant", emoji: "🫡", label: "Apply to be its assistant" },
];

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

export function optionFor(q: QuestionId, id: string | null | undefined): Option | undefined {
  return QUESTIONS.find((x) => x.id === q)?.options.find((o) => o.id === id);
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

/**
 * Score = average exposure of tapped chips + modifiers from beach, blame, JSON and level.
 * Works on partial answers too, so the live meter uses the same formula as the server.
 */
export function cookedScore(chips: Chip[], a: Partial<Answers>, levelMod = 0): number {
  const mods = (["beach", "blame", "json"] as QuestionId[]).reduce((s, q) => s + (optionFor(q, a[q])?.mod ?? 0), 0);
  return clamp(Math.round(taskExposure(chips) + mods + levelMod), 0, 100);
}

export function aiTag(chips: Chip[], a: Answers): AiTag {
  if (a.json === "guy") return "meat_proxy";
  if (a.ai === "none") return "denial";
  if (a.ai === "most" && taskExposure(chips) >= 75) return "meat_proxy";
  return "cooking";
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
