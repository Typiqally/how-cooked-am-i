// Quiz content and scoring. Pure functions only: shared by the browser and the server,
// so the server can recompute the score instead of trusting the client.

export type Option = { id: string; emoji: string; label: string };
export type Question = {
  id: QuestionId;
  prompt: string;
  options: Option[];
};

export type QuestionId = "beach" | "ghost" | "blame" | "repeat" | "ai" | "pay" | "escape";
export type Answers = Record<QuestionId, string>;

export const QUESTIONS: Question[] = [
  {
    id: "beach",
    prompt: "Could you do your job from a beach with just a laptop?",
    options: [
      { id: "yes", emoji: "🏖️", label: "Yes, and I have" },
      { id: "half", emoji: "🤷", label: "Half of it" },
      { id: "no", emoji: "🔧", label: "No, I touch real things" },
    ],
  },
  {
    id: "ghost",
    prompt: "If you ghosted your inbox for a week, who'd notice?",
    options: [
      { id: "nobody", emoji: "👻", label: "Nobody" },
      { id: "manager", emoji: "📬", label: "My manager, eventually" },
      { id: "humans", emoji: "🚨", label: "Real humans, immediately" },
    ],
  },
  {
    id: "blame",
    prompt: "When it goes wrong, who gets blamed?",
    options: [
      { id: "notme", emoji: "😎", label: "Not me lol" },
      { id: "email", emoji: "📧", label: "I get a stern email" },
      { id: "me", emoji: "⚖️", label: "Literally me" },
    ],
  },
  {
    id: "repeat",
    prompt: "How much of this week was a copy of last week?",
    options: [
      { id: "copy", emoji: "🔁", label: "Copy, paste, repeat" },
      { id: "some", emoji: "🌀", label: "Some of it" },
      { id: "chaos", emoji: "🎲", label: "Every day is chaos" },
    ],
  },
  {
    id: "ai",
    prompt: "How much of your job does ChatGPT already do?",
    options: [
      { id: "coworker", emoji: "🤖", label: "It's my coworker" },
      { id: "emails", emoji: "💌", label: "Just my emails" },
      { id: "never", emoji: "🙅", label: "I don't trust it" },
    ],
  },
  {
    id: "pay",
    prompt: "Be honest. How paid are you?",
    options: [
      { id: "0", emoji: "💸", label: "Paid in exposure" },
      { id: "1", emoji: "🏠", label: "Rent's covered" },
      { id: "2", emoji: "💰", label: "Comfy" },
      { id: "3", emoji: "💰💰", label: "I don't check prices" },
      { id: "hidden", emoji: "🤐", label: "Trust me bro" },
    ],
  },
  {
    id: "escape",
    prompt: "If AI took your job tomorrow, you'd…",
    options: [
      { id: "goose", emoji: "🪿", label: "Become a goose farmer" },
      { id: "bakery", emoji: "🥐", label: "Finally open the bakery" },
      { id: "prompt", emoji: "🧠", label: "Become a \"prompt engineer\"" },
      { id: "sue", emoji: "⚖️", label: "Sue it" },
      { id: "assistant", emoji: "🫡", label: "Apply to be its assistant" },
    ],
  },
];

// How much each answer pushes exposure: 100 = AI-shaped work, 0 = very human work.
const EXPOSURE: Partial<Record<QuestionId, Record<string, number>>> = {
  beach: { yes: 90, half: 55, no: 10 },
  ghost: { nobody: 90, manager: 55, humans: 15 },
  blame: { notme: 85, email: 55, me: 15 },
  repeat: { copy: 95, some: 55, chaos: 20 },
};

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

/** Landmarks drawn on every chart. x = exposure (0..100), y = pay (0..4). */
export const LANDMARKS = [
  { id: "plumber", emoji: "🔧", name: "The Plumber", caption: "Undefeated.", x: 8, y: 2.6 },
  { id: "goose", emoji: "🪿", name: "The Goose Farm", caption: "Legend status: the guy who did it.", x: 2, y: 0.2 },
] as const;

export function isComplete(a: Partial<Answers>): a is Answers {
  return QUESTIONS.every((q) => q.options.some((o) => o.id === a[q.id]));
}

/** Exposure from the tap answers alone, 0..100. */
export function answerExposure(a: Answers): number {
  const parts = (Object.keys(EXPOSURE) as QuestionId[]).map((k) => EXPOSURE[k]![a[k]] ?? 50);
  return Math.round(parts.reduce((s, v) => s + v, 0) / parts.length);
}

/** Blend tap answers with the AI's task scores when we have them. */
export function blendExposure(a: Answers, taskExposures: number[]): number {
  const fromAnswers = answerExposure(a);
  if (taskExposures.length === 0) return fromAnswers;
  const fromTasks = taskExposures.reduce((s, v) => s + v, 0) / taskExposures.length;
  return clamp(Math.round(fromAnswers * 0.5 + fromTasks * 0.5), 0, 100);
}

export function aiTag(a: Answers, exposure: number): AiTag {
  if (a.ai === "never") return "denial";
  if (a.ai === "coworker" && exposure >= 65) return "meat_proxy";
  return "cooking";
}

/** Final "% cooked". AI use shifts it: denial cooks you more, cooking pulls you out. */
export function cookedScore(exposure: number, tag: AiTag): number {
  const shift = tag === "denial" ? 8 : tag === "meat_proxy" ? 5 : -8;
  return clamp(exposure + shift, 0, 100);
}

export function payLevel(a: Answers): { pay: number; hidden: boolean } {
  if (a.pay === "hidden") return { pay: 2, hidden: true };
  return { pay: clamp(Number(a.pay) || 0, 0, 4), hidden: false };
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

export function optionFor(q: QuestionId, id: string | null | undefined): Option | undefined {
  return QUESTIONS.find((x) => x.id === q)?.options.find((o) => o.id === id);
}
