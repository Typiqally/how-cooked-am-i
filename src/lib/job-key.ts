/**
 * Job title as a grouping key: "Product Designer!" and "product-designer" both become "product designer".
 * The submissions.job_key generated column (supabase/migrations/20261211120000_room_stats.sql) applies the
 * same rule in SQL; change both together.
 */
export function normalizeJob(job: string): string {
  return job.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}
