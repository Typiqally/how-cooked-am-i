/**
 * Job title as a grouping key: "Product Designer!" and "product-designer" both become "product designer".
 * The submissions.job_key generated column (supabase/migrations/20261211120000_room_stats.sql) applies the
 * same rule in SQL; change both together.
 */
export function normalizeJob(job: string): string {
  return job.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}

/**
 * Cache key for a job's AI task chips. Same as normalizeJob for plain ASCII titles, so
 * existing task_sets rows keep matching, but keeps letters and their combining marks from
 * any script ("médecin", "医生", "डॉक्टर") and falls back to the trimmed title for entries
 * with no letters at all ("🧑‍🍳"), so every entry gets its own chips instead of an empty key.
 * Not used for room grouping: that rule lives in SQL too (see normalizeJob).
 */
export function taskSetKey(job: string): string {
  const lower = job.normalize("NFC").toLowerCase();
  const words = lower.replace(/[^\p{L}\p{M}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();
  return [...(words || lower.replace(/\s+/g, " ").trim())].slice(0, 60).join("");
}
