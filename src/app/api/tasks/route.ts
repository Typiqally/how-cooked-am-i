import { NextResponse } from "next/server";
import { aiMissLimits, withinLimits } from "@/lib/rate-limit";
import { chipSetFor } from "@/lib/task-sets";
import { clean } from "@/lib/visitor";

export const maxDuration = 15;

/** Task chips for a job title: built-in, cached or freshly written by AI. */
export async function GET(req: Request) {
  const job = clean(new URL(req.url).searchParams.get("job") ?? "", 60);
  if (!job) return NextResponse.json({ error: "Tell us your job first." }, { status: 400 });
  const set = await chipSetFor(job, () => withinLimits(aiMissLimits(req, "tasks")));
  return NextResponse.json(set);
}
