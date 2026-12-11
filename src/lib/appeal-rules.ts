// Pure, so the browser and the server read a stored appeal the same way.

/** Points every appeal adds. Fixed in code: the AI only writes the ruling, never the score. */
export const APPEAL_PENALTY = 2;
export const PLEA_MAX_LENGTH = 140;
const RULING_MAX_LENGTH = 240;

/** One appeal per entry, stored as `answers.appeal`. */
export type Appeal = { plea: string; ruling: string; penalty: number };

/** The stored appeal, or null when there is none or it doesn't look like one. */
export function storedAppeal(answers: Record<string, unknown>): Appeal | null {
  const a = answers.appeal;
  if (!a || typeof a !== "object") return null;
  const { plea, ruling, penalty } = a as Record<string, unknown>;
  if (typeof plea !== "string" || typeof ruling !== "string" || typeof penalty !== "number" || !Number.isFinite(penalty)) {
    return null;
  }
  return {
    plea: plea.slice(0, PLEA_MAX_LENGTH),
    ruling: ruling.slice(0, RULING_MAX_LENGTH),
    // A tampered row can't buy points back or burn someone to a crisp.
    penalty: Math.min(APPEAL_PENALTY, Math.max(0, Math.round(penalty))),
  };
}

const FALLBACK_RULINGS = [
  "The court has read your plea and would like those 30 seconds back.",
  "The judge asked an AI to summarise your argument. It took less time than you did.",
  "The oven has been informed of your appeal and is pre-heating.",
  "The geese have also reviewed your case. They remain hostile.",
  "The court finds your plea moving, in the sense that it moved you closer to done.",
];

/** Used when no AI is configured, it fails, or the AI budget is spent: appeals never block. */
export function fallbackRuling(plea: string): string {
  return FALLBACK_RULINGS[plea.length % FALLBACK_RULINGS.length];
}

/** Tidies a model reply: one line, no wrapping quotes or bold, capped in length. */
export function trimRuling(s: string): string {
  const t = s
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\*\*(.*)\*\*$/, "$1")
    .replace(/^["“]([^"“”]*)["”]$/, "$1")
    .trim();
  return t.length <= RULING_MAX_LENGTH ? t : `${t.slice(0, RULING_MAX_LENGTH - 1).trimEnd()}…`;
}
