// Pre-fills public.task_sets with chip sets written by Codex (your ChatGPT plan's
// credits), so common jobs load instantly and cost no AI calls during the event.
//
//   pnpm seed:tasks generate   # asks Codex; resumable, writes supabase/seed/task-sets.json
//   pnpm seed:tasks apply      # upserts that file into Supabase (needs .env.local)
//
// Rows already in task_sets are never overwritten: someone may have been scored on them.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { AiChipsSchema, CHIP_SYSTEM_PROMPT, toChips } from "../src/lib/chip-prompt.ts";
import { builtInChips, normalizeJob } from "../src/lib/chips.ts";
import { GOOSE_CHIP, type ChipSet } from "../src/lib/quiz.ts";

const ROOT = resolve(import.meta.dirname, "..");
const JOBS_FILE = join(ROOT, "scripts/seed-jobs.txt");
const OUT_FILE = join(ROOT, "supabase/seed/task-sets.json");
const BATCH = 10;
const CONCURRENCY = 4;
const CODEX_TIMEOUT_MS = 10 * 60 * 1000;

const SeedJob = AiChipsSchema.extend({
  job: z.string().min(1).max(60),
  aliases: z.array(z.string().min(1).max(60)).max(6),
});
type SeedJob = z.infer<typeof SeedJob>;

// OpenAI structured output: strict, every property required, no extra keys.
const CODEX_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["jobs"],
  properties: {
    jobs: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["job", "aliases", "typicalPay", "chips"],
        properties: {
          job: { type: "string" },
          aliases: { type: "array", items: { type: "string" } },
          typicalPay: { type: "integer" },
          chips: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["emoji", "label", "exposure"],
              properties: {
                emoji: { type: "string" },
                label: { type: "string" },
                exposure: { type: "integer" },
              },
            },
          },
        },
      },
    },
  },
};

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

function codex(prompt: string, schemaPath: string, outPath: string, cwd: string): Promise<void> {
  return new Promise((ok, fail) => {
    const child = spawn(
      "codex",
      [
        "exec",
        "--ephemeral",
        "--ignore-user-config",
        "--skip-git-repo-check",
        "--sandbox", "read-only",
        "--color", "never",
        "-C", cwd,
        "--output-schema", schemaPath,
        "-o", outPath,
        "-",
      ],
      { stdio: ["pipe", "ignore", "pipe"] },
    );
    let stderr = "";
    child.stderr.on("data", (d) => (stderr = (stderr + d).slice(-2000)));
    const timer = setTimeout(() => child.kill("SIGTERM"), CODEX_TIMEOUT_MS);
    child.on("error", fail);
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) ok();
      else fail(new Error(`codex exited ${code}: ${stderr.trim()}`));
    });
    child.stdin.end(prompt);
  });
}

async function generateBatch(jobs: string[], work: string, n: number): Promise<SeedJob[]> {
  const schemaPath = join(work, "schema.json");
  const outPath = join(work, `out-${n}.json`);
  const prompt = `${CHIP_SYSTEM_PROMPT}

Do this for each job title below: exactly one entry per title, every title, in the same order.
job: the title exactly as given.
aliases: up to 4 other ways people type this job (abbreviations, common variants, plural). Not the title itself.
Do not run any commands or read any files; answer from what you know.

<jobs>
${jobs.join("\n")}
</jobs>`;
  await codex(prompt, schemaPath, outPath, work);
  const raw = JSON.parse(readFileSync(outPath, "utf8")) as { jobs: unknown[] };
  const valid: SeedJob[] = [];
  for (const entry of raw.jobs ?? []) {
    const parsed = SeedJob.safeParse(entry);
    if (parsed.success) valid.push(parsed.data);
    else console.warn(`batch ${n}: dropped invalid entry`, JSON.stringify(entry).slice(0, 120), parsed.error.issues[0]);
  }
  return valid;
}

async function generate(): Promise<void> {
  const done = readSeed();
  const doneKeys = new Set(done.map((r) => normalizeJob(r.job)));
  const todo = readJobs().filter((j) => !doneKeys.has(normalizeJob(j)) && !builtInChips(j));
  console.log(`${done.length} done, ${todo.length} to generate`);
  if (todo.length === 0) return;

  const work = mkdtempSync(join(tmpdir(), "seed-task-sets-"));
  writeFileSync(join(work, "schema.json"), JSON.stringify(CODEX_SCHEMA));
  const batches: string[][] = [];
  for (let i = 0; i < todo.length; i += BATCH) batches.push(todo.slice(i, i + BATCH));

  const results = [...done];
  let next = 0;
  let failed = 0;
  let authExpired = false;
  async function worker(): Promise<void> {
    while (next < batches.length && !authExpired) {
      const n = next++;
      const started = Date.now();
      try {
        const rows = await generateBatch(batches[n], work, n);
        results.push(...rows);
        writeSeed(results); // after every batch, so a crash loses at most the batches in flight
        console.log(`batch ${n + 1}/${batches.length}: ${rows.length}/${batches[n].length} jobs in ${Math.round((Date.now() - started) / 1000)}s`);
      } catch (err) {
        failed++;
        const message = err instanceof Error ? err.message : String(err);
        if (/sign in again|401 Unauthorized/i.test(message)) {
          authExpired = true;
          console.error("Codex is not signed in (token expired). Run `codex login`, then run this again.");
        } else {
          console.error(`batch ${n + 1}/${batches.length} failed: ${message.slice(-500)}`);
        }
      }
    }
  }
  try {
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  writeSeed(results); // throws if the file can't be written, so the summary below is true
  console.log(`wrote ${results.length} jobs to ${OUT_FILE}${failed ? `; ${failed} batches failed, run again to retry` : ""}`);
  if (failed) process.exitCode = 1;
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
  process.loadEnvFile(join(ROOT, ".env.local"));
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
