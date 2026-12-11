import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { PUBLIC_COLUMNS } from "@/lib/supabase";
import { QUESTIONS, aiTag, isComplete, payLevel, scoreBreakdown, taskExposure, tierFor, JSON_WHO_LINE } from "@/lib/quiz";
import { MAX_CUSTOM_TASKS, mergeChips, splitCustomTasks } from "@/lib/custom-tasks";
import { scoreCustomTasks } from "@/lib/custom-task-scores";
import { aiMissLimits, withinLimits } from "@/lib/rate-limit";
import { chipSetFor } from "@/lib/task-sets";
import { fallbackRoast, roastFor } from "@/lib/roast";
import { clean } from "@/lib/clean";
import { entryFor } from "@/lib/entries";
import { RETAKES_PER_HOUR, defaultName, retakeName } from "@/lib/retake";
import { visitor, VISITOR_COOKIE, visitorCookieOptions } from "@/lib/visitor";

export const maxDuration = 30;

const MIN_QUIZ_MS = 5000;

const Body = z.object({
  job: z.string().max(120),
  chipIds: z.array(z.string().max(40)).max(20),
  // Optional so tabs opened before typed tasks existed can still submit.
  customTasks: z.array(z.string().max(120)).max(MAX_CUSTOM_TASKS).default([]),
  level: z.string().max(20).optional(),
  specialty: z.string().max(20).optional(),
  answers: z.record(z.string(), z.string()),
  elapsedMs: z.number().int().nonnegative(),
  // Set when the player chose to retake: their entry is overwritten instead of returned.
  retake: z.boolean().default(false),
  website: z.string().max(0).optional(), // honeypot: real people never fill this
});

export async function POST(req: Request) {
  const requestId = randomUUID();
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "That form looks cooked. Try again." }, { status: 400 });
  }
  const body = parsed.data;

  const answers = Object.fromEntries(QUESTIONS.map((q) => [q.id, body.answers[q.id]]));
  if (!isComplete(answers)) {
    return NextResponse.json({ error: "Answer every question first." }, { status: 400 });
  }
  if (body.elapsedMs < MIN_QUIZ_MS) {
    return NextResponse.json({ error: "Nobody taps that fast. Are you a bot?" }, { status: 429 });
  }
  const job = clean(body.job, 60);
  if (!job) return NextResponse.json({ error: "We need a job to roast." }, { status: 400 });

  const me = await visitor();
  const db = supabaseAdmin();
  // One entry per player. A retake overwrites it; any other replay (a stale tab) gets the
  // stored entry back, flagged so the page says so.
  let existing;
  try {
    existing = await entryFor(db, me.hash);
  } catch (err) {
    console.error(JSON.stringify({ event: "lookup_failed", requestId, message: err instanceof Error ? err.message : String(err) }));
    return NextResponse.json({ error: "The kitchen is on fire. Try again." }, { status: 503 });
  }
  if (existing && !body.retake) return NextResponse.json({ submission: existing, alreadyCooked: true });
  /** The entry this go replaces, or null for a first go. */
  const retake = body.retake ? existing : null;
  if (retake) {
    const allowed = await withinLimits([
      { key: `retake:visitor:${me.hash}`, windowSeconds: 3600, max: RETAKES_PER_HOUR },
      ...aiMissLimits(req, "retake"),
    ]);
    if (!allowed) {
      console.warn(JSON.stringify({ event: "retake_limited", requestId }));
      return NextResponse.json({ error: "Your egg needs to cool down. Try again in a bit." }, { status: 429 });
    }
  }

  // Scores come from the server's own chip set, never from the browser.
  // The quiz already fetched this set, so this is normally a cache read; a miss here
  // shares the same AI budget as /api/tasks.
  const set = await chipSetFor(job, () => withinLimits(aiMissLimits(req, "tasks")));
  // Typed tasks that match a chip count as that chip; the rest are scored by AI here,
  // so every score still comes from the server.
  const typed = splitCustomTasks(body.customTasks, set.chips);
  const custom = await scoreCustomTasks(job, typed.fresh, () => withinLimits(aiMissLimits(req, "custom-tasks")));
  const chips = [...mergeChips(set.chips.filter((c) => body.chipIds.includes(c.id)), typed.matched), ...custom.chips];
  const levelRow = set.rows.find((r) => r.id === "level");
  const level = levelRow?.options.find((o) => o.id === body.level);
  const specialty = set.rows.find((r) => r.id === "specialty")?.options.find((o) => o.id === body.specialty);

  const exposure = Math.round(taskExposure(chips));
  const tag = aiTag(answers);
  const { pay, hidden } = payLevel(answers, set.typicalPay);

  // The AI judges the answers for this job; the server sums and clamps the points, and
  // falls back to the fixed formula when the AI is missing, fails or times out.
  const ai = await roastFor({ job, level: level?.label, chips, answers, exposure });
  const points = ai?.points ?? null;
  const { score } = scoreBreakdown({
    exposure,
    taskCount: chips.length,
    answers,
    level: level ? { id: level.id, mod: level.mod ?? 0 } : null,
    points,
  });
  const tier = tierFor(score);
  const roast = ai ?? fallbackRoast(job, score, chips);
  const roastLine = answers.json === "who" ? `${roast.roast} ${JSON_WHO_LINE}` : roast.roast;

  // Every column a result sets, shared by a first go and a retake so the two can't drift.
  // A retake clears the escape plan and, by replacing answers, any appeal: both were about the old verdict.
  const result = {
    job,
    tasks: chips.map((c) => c.label),
    answers: {
      ...answers,
      level: level?.id ?? null,
      level_mod: level?.mod ?? 0,
      specialty: specialty?.label ?? null,
      // The breakdown on the result page reads these back, so its parts add up to the score.
      ...(points ? { points } : {}),
    },
    exposure: Math.min(100, Math.max(0, exposure)),
    pay,
    pay_hidden: hidden,
    score,
    tier: tier.name,
    ai_tag: tag,
    escape_plan: null,
    roast: roastLine.slice(0, 300),
    task_scores: chips.map((c) => ({ task: `${c.emoji} ${c.label}`, exposure: c.exposure, reason: "" })),
    uncook: roast.uncook,
  };

  if (retake) {
    // A claimed name stays and `hidden` is never touched, so a moderated entry stays hidden.
    // created_at moves to now: the room comparison and the job countdown anchor on it.
    const updated = await db
      .from("submissions")
      .update({
        ...result,
        display_name: retakeName(retake.display_name, retake.job, job),
        created_at: new Date().toISOString(),
      })
      .eq("visitor_hash", me.hash)
      .select(PUBLIC_COLUMNS)
      .maybeSingle();
    if (updated.error) {
      console.error(JSON.stringify({ event: "retake_failed", requestId, code: updated.error.code, message: updated.error.message }));
      return NextResponse.json({ error: "The kitchen is on fire. Try again." }, { status: 503 });
    }
    if (updated.data) {
      console.log(JSON.stringify({ event: "submitted", requestId, retake: true, from: retake.score, score, tier: tier.name, set: set.key, ai: ai !== null, scoredBy: points ? "ai" : "formula", customTasks: custom.chips.length, customAi: custom.ai }));
      const res = NextResponse.json({ submission: updated.data, alreadyCooked: false });
      res.cookies.set(VISITOR_COOKIE, me.id, visitorCookieOptions);
      return res;
    }
    // The entry was removed since the lookup: save this go as a new one.
  }

  const insert = await db
    .from("submissions")
    .insert({ visitor_hash: me.hash, display_name: defaultName(job), ...result })
    .select(PUBLIC_COLUMNS)
    .single();

  if (insert.error) {
    if (insert.error.code === "23505") {
      // Lost a race with another tab of the same player: return the entry that won.
      const again = await entryFor(db, me.hash).catch(() => null);
      if (again) return NextResponse.json({ submission: again, alreadyCooked: true });
    }
    console.error(JSON.stringify({ event: "insert_failed", requestId, code: insert.error.code, message: insert.error.message }));
    return NextResponse.json({ error: "The kitchen is on fire. Try again." }, { status: 503 });
  }

  console.log(JSON.stringify({ event: "submitted", requestId, retake: false, score, tier: tier.name, set: set.key, ai: ai !== null, scoredBy: points ? "ai" : "formula", customTasks: custom.chips.length, customAi: custom.ai }));
  const res = NextResponse.json({ submission: insert.data, alreadyCooked: false });
  res.cookies.set(VISITOR_COOKIE, me.id, visitorCookieOptions);
  return res;
}
