import { z } from "zod";
import { GOOSE_CHIP, type ChipSet } from "./quiz.ts";

export const MIN_AI_CHIPS = 6;
export const MAX_AI_CHIPS = 14;

/**
 * What the model returns. Deliberately loose (no ranges, lengths or counts): native
 * structured outputs don't enforce numeric or length constraints, and one stray value
 * must be fixed up by toAiChipSet, not throw the whole answer away.
 */
export const AiChips = z.object({
  chips: z
    .array(
      z.object({
        emoji: z.string().describe("A single emoji."),
        label: z.string().describe("Under 45 characters."),
        exposure: z.number().describe("0-100."),
      }),
    )
    .describe("About 12 tasks."),
  typicalPay: z.number().describe("0, 1, 2 or 3."),
});
export type AiChips = z.infer<typeof AiChips>;

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** First user-visible character, so multi-codepoint emoji like 🧑‍🍳 stay whole. */
function firstGrapheme(s: string): string | undefined {
  return graphemes.segment(s.trim())[Symbol.iterator]().next().value?.segment;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)));

/**
 * The model's answer as a playable chip set, or null when too few usable chips remain
 * (the caller then retries or falls back). Ids are positional, so the set must be
 * stored and reused as is for the server to re-score from chip ids.
 */
export function toAiChipSet(key: string, answer: AiChips): ChipSet | null {
  const chips = answer.chips
    .map((ch) => ({ emoji: firstGrapheme(ch.emoji) ?? "•", label: ch.label.trim().slice(0, 60), exposure: ch.exposure }))
    .filter((ch) => ch.label.length >= 2 && Number.isFinite(ch.exposure))
    .slice(0, MAX_AI_CHIPS);
  if (chips.length < MIN_AI_CHIPS) return null;
  return {
    key: `ai:${key}`,
    chips: [...chips.map((ch, i) => ({ id: `t${i}`, ...ch, exposure: clamp(ch.exposure, 0, 100) })), GOOSE_CHIP],
    rows: [],
    typicalPay: Number.isFinite(answer.typicalPay) ? clamp(answer.typicalPay, 0, 3) : 1,
  };
}
