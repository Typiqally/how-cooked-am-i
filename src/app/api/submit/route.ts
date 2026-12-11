import { createHash, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { PUBLIC_COLUMNS } from "@/lib/supabase";
import {
  QUESTIONS,
  aiTag,
  answerExposure,
  blendExposure,
  cookedScore,
  isComplete,
  payLevel,
  tierFor,
} from "@/lib/quiz";
import { fallbackRoast, roastFor } from "@/lib/roast";

export const maxDuration = 30;

const VISITOR_COOKIE = "hc_visitor";
const MIN_QUIZ_MS = 8000;

// Strip things that should never appear on a public board: links, emails, phone numbers.
function clean(s: string, max: number): string {
  return s
    .replace(/https?:\/\/\S+|www\.\S+/gi, "")
    .replace(/\S+@\S+\.\S+/g, "")
    .replace(/\+?\d[\d\s().-]{6,}\d/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

const Body = z.object({
  name: z.string().max(80),
  job: z.string().max(120),
  tasks: z.array(z.string().max(120)).max(3),
  answers: z.record(z.string(), z.string()),
  consent: z.literal(true),
  elapsedMs: z.number().int().nonnegative(),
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
    return NextResponse.json({ error: "Nobody reads that fast. Are you a bot?" }, { status: 429 });
  }

  const name = clean(body.name, 40);
  const job = clean(body.job, 60);
  const tasks = body.tasks.map((t) => clean(t, 80)).filter(Boolean);
  if (!name || !job) {
    return NextResponse.json({ error: "We need a name and a job to roast." }, { status: 400 });
  }

  const jar = await cookies();
  let visitor = jar.get(VISITOR_COOKIE)?.value;
  if (!visitor || !/^[0-9a-f-]{36}$/.test(visitor)) visitor = randomUUID();
  const visitorHash = createHash("sha256").update(visitor).digest("hex");

  const db = supabaseAdmin();
  const existing = await db.from("submissions").select(PUBLIC_COLUMNS).eq("visitor_hash", visitorHash).maybeSingle();
  if (existing.error) {
    console.error(JSON.stringify({ event: "lookup_failed", requestId, message: existing.error.message }));
    return NextResponse.json({ error: "The kitchen is on fire. Try again." }, { status: 503 });
  }
  if (existing.data) {
    return NextResponse.json({ submission: existing.data, alreadyCooked: true });
  }

  // Score first from the answers alone, so the AI only refines and never blocks.
  const { pay, hidden } = payLevel(answers);
  const firstExposure = answerExposure(answers);
  const firstScore = cookedScore(firstExposure, aiTag(answers, firstExposure));
  const ai = await roastFor({ job, tasks, answers, score: firstScore, tier: tierFor(firstScore).name });
  const roast = ai ?? fallbackRoast(job, firstScore);

  const exposure = blendExposure(answers, roast.tasks.map((t) => t.exposure));
  const tag = aiTag(answers, exposure);
  const score = cookedScore(exposure, tag);
  const tier = tierFor(score);

  const insert = await db
    .from("submissions")
    .insert({
      visitor_hash: visitorHash,
      display_name: name,
      job,
      tasks,
      answers,
      exposure,
      pay,
      pay_hidden: hidden,
      score,
      tier: tier.name,
      ai_tag: tag,
      escape_plan: answers.escape,
      roast: roast.roast,
      task_scores: roast.tasks,
      uncook: [
        { title: "Make AI your intern.", line: roast.intern },
        { title: "Touch grass. Professionally.", line: roast.grass },
        { title: "Learn one thing.", line: roast.learn },
      ],
    })
    .select(PUBLIC_COLUMNS)
    .single();

  if (insert.error) {
    // Unique violation: the same visitor submitted twice in parallel.
    if (insert.error.code === "23505") {
      const again = await db.from("submissions").select(PUBLIC_COLUMNS).eq("visitor_hash", visitorHash).single();
      if (again.data) return NextResponse.json({ submission: again.data, alreadyCooked: true });
    }
    console.error(JSON.stringify({ event: "insert_failed", requestId, code: insert.error.code, message: insert.error.message }));
    return NextResponse.json({ error: "The kitchen is on fire. Try again." }, { status: 503 });
  }

  console.log(JSON.stringify({ event: "submitted", requestId, score, tier: tier.name, ai: ai !== null }));
  const res = NextResponse.json({ submission: insert.data, alreadyCooked: false });
  res.cookies.set(VISITOR_COOKIE, visitor, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 30,
    path: "/",
  });
  return res;
}
