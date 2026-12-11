import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type Submission = {
  id: string;
  display_name: string;
  job: string;
  tasks: string[];
  /** Quiz answers by question id, plus level, level_mod, specialty and the AI's points. */
  answers: Record<string, unknown>;
  exposure: number;
  pay: number;
  pay_hidden: boolean;
  score: number;
  tier: string;
  ai_tag: "cooking" | "denial" | "meat_proxy";
  escape_plan: string | null;
  roast: string;
  task_scores: { task: string; exposure: number; reason: string }[];
  uncook: { title: string; line: string }[];
  created_at: string;
};

// Every column except visitor_hash, which stays server-side.
export const PUBLIC_COLUMNS =
  "id,display_name,job,tasks,answers,exposure,pay,pay_hidden,score,tier,ai_tag,escape_plan,roast,task_scores,uncook,created_at";

let browserClient: SupabaseClient | null = null;

/** Read-only client for the browser (publishable key; RLS allows select only). */
export function browserSupabase(): SupabaseClient {
  if (!browserClient) {
    browserClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    );
  }
  return browserClient;
}
