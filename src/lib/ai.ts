import "server-only";
import type { LanguageModel } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";

/**
 * Picks the model from the first configured provider: a direct Anthropic key, a direct
 * OpenAI key, then Vercel AI Gateway (OIDC on Vercel). Null when none is configured.
 */
export function aiModel(): LanguageModel | null {
  if (process.env.ANTHROPIC_API_KEY) {
    return createAnthropic({ apiKey: process.env.ANTHROPIC_API_KEY })(
      process.env.ANTHROPIC_MODEL ?? "claude-haiku-5-5",
    );
  }
  // gpt-4.1-mini is a non-reasoning model: reasoning models spend output tokens on
  // thinking, which would exhaust the small maxOutputTokens caps of our structured calls.
  if (process.env.OPENAI_API_KEY) {
    return createOpenAI({ apiKey: process.env.OPENAI_API_KEY })(
      process.env.OPENAI_MODEL ?? "gpt-4.1-mini",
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
