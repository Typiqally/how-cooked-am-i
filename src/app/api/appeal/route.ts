import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { appealRuling } from "@/lib/appeal";
import { APPEAL_PENALTY, PLEA_MAX_LENGTH, fallbackRuling, storedAppeal, type Appeal } from "@/lib/appeal-rules";
import { clean } from "@/lib/clean";
import { storedBreakdown, tierFor } from "@/lib/quiz";
import { aiMissLimits, withinLimits } from "@/lib/rate-limit";
import { PUBLIC_COLUMNS, type Submission } from "@/lib/supabase";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { visitor } from "@/lib/visitor";

export const maxDuration = 30;

const Body = z.object({ plea: z.string().max(400) });

/**
 * One appeal per player. The AI writes the ruling; the penalty is fixed in code and the
 * score is recomputed from the stored breakdown, so the AI never sets a number.
 */
export async function POST(req: Request) {
  const requestId = randomUUID();
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "The court can't read that." }, { status: 400 });
  const plea = clean(parsed.data.plea, PLEA_MAX_LENGTH);
  if (!plea) return NextResponse.json({ error: "Say something in your defence." }, { status: 400 });

  const me = await visitor();
  if (me.isNew) return NextResponse.json({ error: "Take the quiz first." }, { status: 403 });

  const db = supabaseAdmin();
  const found = await db.from("submissions").select(PUBLIC_COLUMNS).eq("visitor_hash", me.hash).maybeSingle();
  if (found.error) return kitchenFire(requestId, "appeal_lookup_failed", found.error);
  const row = found.data as unknown as Submission | null;
  if (!row) return NextResponse.json({ error: "Take the quiz first." }, { status: 404 });
  // Already appealed: answer with the entry as it stands, so a double tap is harmless.
  if (storedAppeal(row.answers)) return NextResponse.json({ submission: row });

  // No AI budget left still gets a ruling: appeals never block on AI.
  const ai = (await withinLimits(aiMissLimits(req, "appeal")))
    ? await appealRuling({ job: row.job, score: row.score, roast: row.roast, plea })
    : null;
  const appeal: Appeal = { plea, ruling: ai ?? fallbackRuling(plea), penalty: APPEAL_PENALTY };
  const answers = { ...row.answers, appeal };
  const { score } = storedBreakdown({
    exposure: row.exposure,
    // Older entries recover their level from the score, which now includes the penalty.
    score: row.score + APPEAL_PENALTY,
    taskCount: row.task_scores.length,
    answers,
  });

  // `appeal is null` makes the write happen once, even when two taps race past the check above.
  const updated = await db
    .from("submissions")
    .update({ answers, score, tier: tierFor(score).name })
    .eq("visitor_hash", me.hash)
    .is("answers->appeal", null)
    .select(PUBLIC_COLUMNS)
    .maybeSingle();
  if (updated.error) return kitchenFire(requestId, "appeal_update_failed", updated.error);
  if (!updated.data) {
    const again = await db.from("submissions").select(PUBLIC_COLUMNS).eq("visitor_hash", me.hash).maybeSingle();
    if (again.error || !again.data) return kitchenFire(requestId, "appeal_reread_failed", again.error);
    return NextResponse.json({ submission: again.data });
  }

  console.log(JSON.stringify({ event: "appealed", requestId, from: row.score, to: score, ai: ai !== null }));
  return NextResponse.json({ submission: updated.data });
}

function kitchenFire(requestId: string, event: string, error: { code?: string; message?: string } | null) {
  console.error(JSON.stringify({ event, requestId, code: error?.code, message: error?.message }));
  return NextResponse.json({ error: "The kitchen is on fire. Try again." }, { status: 503 });
}
