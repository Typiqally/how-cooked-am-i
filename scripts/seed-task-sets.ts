// Pre-fills public.task_sets with chip sets for common jobs, so they load instantly
// and cost no AI calls during the event. Uses the app's own model (aiModel), prompt
// and schema, so seeded jobs look and score like ones looked up live.
//
//   pnpm seed:tasks generate   # resumable, writes supabase/seed/task-sets.json
//   pnpm seed:tasks apply      # upserts that file into Supabase
//
// Both read .env.local. Rows already in task_sets are never overwritten: someone may
// have been scored on them.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { generateText, Output } from "ai";
import { z } from "zod";
import { aiModel } from "../src/lib/ai.ts";
import { AiChipsSchema, CHIP_SYSTEM_PROMPT, toChips } from "../src/lib/chip-prompt.ts";
import { builtInChips, normalizeJob } from "../src/lib/chips.ts";
import { GOOSE_CHIP, type ChipSet } from "../src/lib/quiz.ts";

const ROOT = resolve(import.meta.dirname, "..");
const ENV_FILE = join(ROOT, ".env.local");
const JOBS_FILE = join(ROOT, "scripts/seed-jobs.txt");
const OUT_FILE = join(ROOT, "supabase/seed/task-sets.json");
const CONCURRENCY = 6;
const AI_TIMEOUT_MS = 30_000;

const Aliases = z.array(z.string().min(1).max(60)).max(6);
const SeedJob = AiChipsSchema.extend({ job: z.string().min(1).max(60), aliases: Aliases });
type SeedJob = z.infer<typeof SeedJob>;

// The live lookup's schema plus aliases, so typos of the title hit the same row.
const SeedOutput = AiChipsSchema.extend({
  aliases: Aliases.describe("Up to 4 other ways people type this job: abbreviations, common variants, plural. Not the title itself."),
});

function readJobs(): string[] {
  return readFileSync(JOBS_FILE, "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
}

function readSeed(): SeedJob[] {
  if (!existsSync(OUT_FILE)) return [];
  return z.array(SeedJob).parse(JSON.parse(readFileSync(OUT_FILE, "utf8")));
}

function writeSeed(rows: SeedJob[]): void {
  const sorted = [...rows].sort((a, b) => a.job.localeCompare(b.job));
  mkdirSync(dirname(OUT_FILE), { recursive: true });
  writeFileSync(OUT_FILE, JSON.stringify(sorted, null, 2) + "\n");
}

async function generateOne(model: NonNullable<ReturnType<typeof aiModel>>, job: string): Promise<SeedJob> {
  const { output } = await generateText({
    model,
    output: Output.object({ schema: SeedOutput }),
    system: CHIP_SYSTEM_PROMPT,
    prompt: `Job title: ${job}`,
    abortSignal: AbortSignal.timeout(AI_TIMEOUT_MS),
    maxOutputTokens: 900,
  });
  return SeedJob.parse({ ...output, job });
}

async function generate(): Promise<void> {
  if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);
  const model = aiModel();
  if (!model) throw new Error("No AI configured: set ANTHROPIC_API_KEY or AI_GATEWAY_API_KEY in .env.local");

  const done = readSeed();
  const doneKeys = new Set(done.map((r) => normalizeJob(r.job)));
  const todo = readJobs().filter((j) => !doneKeys.has(normalizeJob(j)) && !builtInChips(j));
  console.log(`${done.length} done, ${todo.length} to generate`);
  if (todo.length === 0) return;

  const results = [...done];
  const failed: string[] = [];
  let next = 0;
  async function worker(): Promise<void> {
    while (next < todo.length) {
      const job = todo[next++];
      try {
        results.push(await generateOne(model!, job));
        writeSeed(results); // after every job, so a crash loses only the calls in flight
        console.log(`${results.length - done.length}/${todo.length} ${job}`);
      } catch (err) {
        failed.push(job);
        console.error(`${job}: ${err instanceof Error ? err.message.slice(0, 300) : err}`);
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  writeSeed(results); // throws if the file can't be written, so the summary below is true
  console.log(`wrote ${results.length} jobs to ${OUT_FILE}${failed.length ? `; ${failed.length} failed, run again to retry` : ""}`);
  if (failed.length) process.exitCode = 1;
}

/** One task_sets row per title and alias; all of a job's rows share one chip set. */
function rowsFor(seed: SeedJob): { job_key: string; chip_set: ChipSet }[] {
  const canonical = normalizeJob(seed.job);
  const set: ChipSet = {
    key: `seed:${canonical}`,
    chips: [...toChips(seed.chips), GOOSE_CHIP],
    rows: [],
    typicalPay: seed.typicalPay,
  };
  const keys = new Set<string>();
  for (const title of [seed.job, ...seed.aliases]) {
    const key = normalizeJob(title);
    // Built-in sets win before the cache is read, so those rows would never be used.
    if (key && !builtInChips(title)) keys.add(key);
  }
  return [...keys].map((job_key) => ({ job_key, chip_set: set }));
}

async function apply(): Promise<void> {
  process.loadEnvFile(ENV_FILE);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env.local");

  // An alias can collide with another job's title: the first job listed keeps it.
  const byKey = new Map<string, { job_key: string; chip_set: ChipSet }>();
  for (const seed of readSeed()) for (const row of rowsFor(seed)) if (!byKey.has(row.job_key)) byKey.set(row.job_key, row);
  const rows = [...byKey.values()];

  const db = createClient(url, key, { auth: { persistSession: false } });
  const { error, count } = await db
    .from("task_sets")
    .upsert(rows, { onConflict: "job_key", ignoreDuplicates: true, count: "exact" });
  if (error) throw new Error(`upsert failed: ${error.code} ${error.message}`);
  console.log(`upserted ${count ?? "?"} new of ${rows.length} rows (existing rows left as they were)`);
}

async function main(): Promise<void> {
  const command = process.argv[2];
  if (command === "generate") return generate();
  if (command === "apply") return apply();
  console.error("usage: pnpm seed:tasks <generate|apply>");
  process.exitCode = 2;
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
