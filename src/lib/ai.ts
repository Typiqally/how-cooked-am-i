import "server-only";
import type { LanguageModel } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";

/** Anthropic key if set, otherwise Vercel AI Gateway (OIDC on Vercel). Null when neither is configured. */
export function aiModel(): LanguageModel | null {
  if (process.env.ANTHROPIC_API_KEY) {
    return createAnthropic({ apiKey: process.env.ANTHROPIC_API_KEY })(
      process.env.ANTHROPIC_MODEL ?? "claude-haiku-5-5",
    );
  }
  // On Vercel the gateway authenticates with the deployment's OIDC token, which is
  // injected per request, so "running on Vercel" is the signal, not an env var we set.
  if (process.env.AI_GATEWAY_API_KEY || process.env.VERCEL) {
    return process.env.AI_GATEWAY_MODEL ?? "anthropic/claude-haiku-5.5";
  }
  return null;
}

export function logAiError(event: string, err: unknown) {
  console.error(JSON.stringify({ event, message: err instanceof Error ? err.message : String(err) }));
}
