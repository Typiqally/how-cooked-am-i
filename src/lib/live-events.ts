import { storedAppeal } from "./appeal-rules.ts";

type Entry = {
  display_name: string;
  escape_plan: string | null;
  answers: Record<string, unknown>;
  score?: number;
  /** Reset on a retake, so a newer time on the same entry means the player played again. */
  created_at?: string;
};

export type LiveEvent =
  | { kind: "goose"; name: string }
  | { kind: "appeal"; name: string; penalty: number }
  | { kind: "retake"; name: string; score: number };

/**
 * True when `next` was saved after `prev`. Compared as instants, not strings: the board's
 * first load (REST) and Realtime may format the same timestamp differently.
 */
export function savedLater(prev: string | undefined, next: string | undefined): boolean {
  if (!prev || !next) return false;
  const a = Date.parse(prev);
  const b = Date.parse(next);
  return Number.isFinite(a) && Number.isFinite(b) && b > a;
}

/**
 * What a change to one entry is worth announcing. Realtime sends the whole new row on
 * every update (a rename, an escape plan, an appeal, a retake), so the news is the
 * difference from the copy we already had. With no earlier copy, anything present counts as new.
 */
export function liveEvents(prev: Entry | undefined, next: Entry): LiveEvent[] {
  // A retake replaces the whole result: its cleared escape plan and appeal aren't news.
  if (prev && savedLater(prev.created_at, next.created_at)) {
    return [{ kind: "retake", name: next.display_name, score: next.score ?? 0 }];
  }
  const events: LiveEvent[] = [];
  if (next.escape_plan === "goose" && prev?.escape_plan !== "goose") {
    events.push({ kind: "goose", name: next.display_name });
  }
  const appeal = storedAppeal(next.answers);
  if (appeal && !(prev && storedAppeal(prev.answers))) {
    events.push({ kind: "appeal", name: next.display_name, penalty: appeal.penalty });
  }
  return events;
}
