import "server-only";
import { generateObject } from "ai";
import { aiModel, logAiError } from "./ai";
import { AiChipsSchema, CHIP_SYSTEM_PROMPT } from "./chip-prompt";
import { builtInChips, genericChips, normalizeJob } from "./chips";
import { GOOSE_CHIP, type ChipSet } from "./quiz";
import { supabaseAdmin } from "./supabase-admin";

const TASKS_TIMEOUT_MS = 7000;

/**
 * Chip set for a job title. Order: built-in keyword set → cached AI set → fresh AI set
 * (then cached) → generic set. Deterministic per job once cached, so the server can
 * recompute scores from chip ids instead of trusting the browser.
 *
 * `mayGenerate` runs only on a cache miss, right before the AI call, so rate limits are
 * charged for AI spend and not for cache hits. When it says no, the generic set is used
 * and nothing is cached.
 */
export async function chipSetFor(job: string, mayGenerate: () => Promise<boolean>): Promise<ChipSet> {
  const builtIn = builtInChips(job);
  if (builtIn) return builtIn;

  const key = normalizeJob(job);
  if (!key) return genericChips();

  const db = supabaseAdmin();
  const cached = await db.from("task_sets").select("chip_set").eq("job_key", key).maybeSingle();
  if (cached.data?.chip_set) return cached.data.chip_set as ChipSet;

  const model = aiModel();
  if (!model) return genericChips();
  if (!(await mayGenerate())) {
    console.warn(JSON.stringify({ event: "chips_rate_limited" }));
    return genericChips();
  }

  try {
    const { object } = await generateObject({
      model,
      schema: AiChipsSchema,
      system: CHIP_SYSTEM_PROMPT,
      prompt: `Job title: ${key}`,
      abortSignal: AbortSignal.timeout(TASKS_TIMEOUT_MS),
      maxOutputTokens: 700,
    });
    const set: ChipSet = {
      key: `ai:${key}`,
      chips: [
        ...object.chips.map((ch, i) => ({ id: `t${i}`, emoji: ch.emoji, label: ch.label, exposure: ch.exposure })),
        GOOSE_CHIP,
      ],
      rows: [],
      typicalPay: object.typicalPay,
    };
    // Ignore a duplicate-key race: whoever wrote first wins, and the next read uses it.
    await db.from("task_sets").insert({ job_key: key, chip_set: set });
    const winner = await db.from("task_sets").select("chip_set").eq("job_key", key).maybeSingle();
    return (winner.data?.chip_set as ChipSet) ?? set;
  } catch (err) {
    logAiError("chips_failed", err);
    return genericChips();
  }
}
