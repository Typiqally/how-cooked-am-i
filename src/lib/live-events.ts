import { storedAppeal } from "./appeal-rules.ts";

type Entry = { display_name: string; escape_plan: string | null; answers: Record<string, unknown> };

export type LiveEvent =
  | { kind: "goose"; name: string }
  | { kind: "appeal"; name: string; penalty: number };

/**
 * What a change to one entry is worth announcing. Realtime sends the whole new row on
 * every update (a rename, an escape plan, an appeal), so the news is the difference from
 * the copy we already had. With no earlier copy, anything present counts as new.
 */
export function liveEvents(prev: Entry | undefined, next: Entry): LiveEvent[] {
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
