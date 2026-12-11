import { NextResponse } from "next/server";
import { z } from "zod";
import { ESCAPE_PLANS } from "@/lib/quiz";
import { PUBLIC_COLUMNS } from "@/lib/supabase";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { clean } from "@/lib/clean";
import { visitor } from "@/lib/visitor";

const Body = z.object({
  name: z.string().max(80).optional(),
  escape: z.string().max(20).optional(),
});

/** Lets a player put their name on their own entry and pick an escape plan. */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "That looks cooked." }, { status: 400 });

  const me = await visitor();
  if (me.isNew) return NextResponse.json({ error: "Take the quiz first." }, { status: 403 });

  const patch: Record<string, string> = {};
  if (parsed.data.name !== undefined) {
    const name = clean(parsed.data.name, 40);
    if (!name) return NextResponse.json({ error: "That name got filtered. Try another." }, { status: 400 });
    patch.display_name = name;
  }
  if (parsed.data.escape !== undefined) {
    if (!ESCAPE_PLANS.some((p) => p.id === parsed.data.escape)) {
      return NextResponse.json({ error: "Unknown escape plan." }, { status: 400 });
    }
    patch.escape_plan = parsed.data.escape;
  }
  if (Object.keys(patch).length === 0) return NextResponse.json({ error: "Nothing to change." }, { status: 400 });

  const { data, error } = await supabaseAdmin()
    .from("submissions")
    .update(patch)
    .eq("visitor_hash", me.hash)
    .select(PUBLIC_COLUMNS)
    .maybeSingle();
  if (error) {
    console.error(JSON.stringify({ event: "claim_failed", code: error.code, message: error.message }));
    return NextResponse.json({ error: "The kitchen is on fire. Try again." }, { status: 503 });
  }
  if (!data) return NextResponse.json({ error: "Take the quiz first." }, { status: 404 });
  return NextResponse.json({ submission: data });
}
