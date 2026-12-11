// Tasks players type in themselves, for when the checklist misses what they actually do.
// Pure: the browser uses it to tidy input, the server to decide what gets scored.
import { clean } from "./clean.ts";
import type { Chip } from "./quiz.ts";

export const MAX_CUSTOM_TASKS = 5;
/** Same length the AI is asked to keep chip labels under. */
export const CUSTOM_TASK_MAX_LENGTH = 45;
export const CUSTOM_TASK_EMOJI = "✍️";
/** Used when a typed task can't be scored by AI; the same guess as tapping nothing. */
export const UNSCORED_EXPOSURE = 50;

/** Comparison key, so "Writing tests!" and "writing  tests" count as one task. */
export function taskKey(label: string): string {
  return label.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/**
 * One typed task as it may appear on the public board and inside AI prompts: no links,
 * emails or phone numbers, and no angle brackets that could close a prompt's data tag.
 */
export function cleanTaskLabel(raw: string): string {
  return clean(raw.replace(/[<>]/g, " "), CUSTOM_TASK_MAX_LENGTH);
}

/**
 * Splits typed tasks into ones the checklist already has (scored as that chip) and new
 * ones that still need a score. Empty and repeated entries are dropped, and at most
 * MAX_CUSTOM_TASKS new ones are kept.
 */
export function splitCustomTasks(raw: readonly string[], chips: readonly Chip[]): { matched: Chip[]; fresh: string[] } {
  const byKey = new Map(chips.map((c) => [taskKey(c.label), c]));
  const seen = new Set<string>();
  const matched: Chip[] = [];
  const fresh: string[] = [];
  for (const r of raw) {
    const label = cleanTaskLabel(r);
    const key = taskKey(label);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const chip = byKey.get(key);
    if (chip) matched.push(chip);
    else if (fresh.length < MAX_CUSTOM_TASKS) fresh.push(label);
  }
  return { matched, fresh };
}

/** A typed task as a chip. Ids start with "custom:", which no chip set uses. */
export function customChip(label: string, index: number, score?: { emoji: string; exposure: number }): Chip {
  return {
    id: `custom:${index}`,
    emoji: score?.emoji ?? CUSTOM_TASK_EMOJI,
    label,
    exposure: score?.exposure ?? UNSCORED_EXPOSURE,
  };
}

/** Tapped chips plus the ones typed tasks matched, each once, in tap order. */
export function mergeChips(picked: readonly Chip[], extra: readonly Chip[]): Chip[] {
  const out = [...picked];
  for (const c of extra) if (!out.some((x) => x.id === c.id)) out.push(c);
  return out;
}
