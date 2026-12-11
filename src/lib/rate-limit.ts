import "server-only";
import { createHash } from "node:crypto";
import { supabaseAdmin } from "./supabase-admin";

export type Limit = { key: string; windowSeconds: number; max: number };

/**
 * Counts a hit against every limit and returns true only if all are within budget.
 * Fails closed: if the database can't answer, the caller must not spend.
 */
export async function withinLimits(limits: Limit[]): Promise<boolean> {
  const db = supabaseAdmin();
  const results = await Promise.all(
    limits.map((l) =>
      db.rpc("hit_rate_limit", { p_key: l.key, p_window_seconds: l.windowSeconds, p_max: l.max }),
    ),
  );
  for (const r of results) {
    if (r.error) {
      console.error(JSON.stringify({ event: "rate_limit_failed", code: r.error.code, message: r.error.message }));
      return false;
    }
  }
  return results.every((r) => r.data === true);
}

/**
 * Limits for one AI call on a cache miss. Per IP is generous because a whole event
 * room shares one Wi-Fi address; the global cap bounds the bill if that is bypassed.
 */
export function aiMissLimits(req: Request, scope: string): Limit[] {
  return [
    { key: `${scope}:ip:${ipHash(req)}`, windowSeconds: 600, max: 60 },
    { key: `${scope}:global`, windowSeconds: 3600, max: 1500 },
  ];
}

/** Client IP as Vercel reports it, hashed so raw IPs are never stored. */
export function ipHash(req: Request): string {
  const ip =
    req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  return createHash("sha256").update(ip).digest("hex");
}
