import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PUBLIC_COLUMNS, type Submission } from "./supabase";

/**
 * The one entry a visitor may have (visitor_hash is unique), or null when they have not
 * played. Throws on database errors so callers can't mistake an outage for "not played".
 */
export async function entryFor(db: SupabaseClient, visitorHash: string): Promise<Submission | null> {
  const { data, error } = await db.from("submissions").select(PUBLIC_COLUMNS).eq("visitor_hash", visitorHash).maybeSingle();
  if (error) throw new Error(error.message);
  return data as unknown as Submission | null;
}
