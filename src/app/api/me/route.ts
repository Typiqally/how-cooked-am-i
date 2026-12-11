import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { entryFor } from "@/lib/entries";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { visitor } from "@/lib/visitor";

// Per visitor, so never cached by the CDN or shared between people.
const PRIVATE = { "Cache-Control": "private, no-store" };

/**
 * The caller's own entry, so a returning player lands on their result instead of a quiz
 * whose answers would be ignored. One indexed lookup per visit, and none without a cookie.
 */
export async function GET() {
  const me = await visitor();
  // No cookie means no entry. This route never sets one: only a submit does.
  if (me.isNew) return NextResponse.json({ submission: null }, { headers: PRIVATE });

  try {
    const submission = await entryFor(supabaseAdmin(), me.hash);
    return NextResponse.json({ submission }, { headers: PRIVATE });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(JSON.stringify({ event: "me_lookup_failed", requestId: randomUUID(), message }));
    return NextResponse.json({ error: "The kitchen is on fire. Try again." }, { status: 503, headers: PRIVATE });
  }
}
