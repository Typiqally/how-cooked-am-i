import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizeJob } from "@/lib/job-key";
import { toRoomStats, type RoomStats } from "@/lib/room";
import { browserSupabase } from "@/lib/supabase";

const RPC_TIMEOUT_MS = 5000;

// The counts don't depend on who asks, only on the job and pay band, so the CDN serves one copy
// per URL to everyone: about one database query per distinct URL per 15 s. Callers choose the job
// string, so many distinct jobs (or direct room_stats RPC calls with the public key) still reach the
// database; past ~100k rows, move the counts to a trigger-maintained table.
const CACHED = "public, max-age=0, s-maxage=15, stale-while-revalidate=60";

const Query = z.object({
  job: z.string().max(120).default(""),
  pay: z.coerce.number().int().min(0).max(4),
});

const count = z.number().int().nonnegative();
const Wire = z.object({
  as_of: z.string(),
  scores: z.array(z.tuple([z.number().int(), count, count, count])),
  answers: z.record(z.string(), z.record(z.string(), count)),
});

/** Score and answer counts for "You vs the room". Public data: the same rows the board already shows. */
export async function GET(req: Request) {
  const params = Object.fromEntries(new URL(req.url).searchParams);
  const parsed = Query.safeParse(params);
  if (!parsed.success) {
    return NextResponse.json({ error: "Bad room query." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const jobKey = normalizeJob(parsed.data.job) || null;

  const requestId = randomUUID();
  const started = Date.now();
  // Publishable key on purpose: room_stats runs as anon, so row-level security hides flagged entries.
  const { data, error } = await browserSupabase()
    .rpc("room_stats", { p_job_key: jobKey, p_pay: parsed.data.pay })
    .abortSignal(AbortSignal.timeout(RPC_TIMEOUT_MS));
  const wire = error ? null : Wire.safeParse(data);

  if (!wire?.success) {
    console.error(JSON.stringify({
      event: "room_stats_failed",
      requestId,
      ms: Date.now() - started,
      code: error?.code ?? "bad_shape",
      message: error?.message ?? wire?.error.message,
    }));
    return NextResponse.json({ error: "Couldn't load the room." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  const stats: RoomStats = toRoomStats(wire.data.as_of, wire.data.scores, wire.data.answers);
  return NextResponse.json(stats, { headers: { "Cache-Control": CACHED } });
}
