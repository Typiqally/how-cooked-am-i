import "server-only";
import { NoObjectGeneratedError, type LanguageModel } from "ai";
import { createAnthropic, type AnthropicLanguageModelOptions } from "@ai-sdk/anthropic";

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

/**
 * Provider options for the short, latency-bound JSON answers this app asks for.
 * Claude Haiku 5.5 thinks by default and thinking tokens count against maxOutputTokens,
 * so a tight cap could be spent entirely on thinking, leaving no JSON ("the model did
 * not return a response"). These answers need no reasoning, so thinking is off. On a
 * model that cannot turn it off, the provider drops this setting with a warning, which
 * is why callers still leave headroom in maxOutputTokens. The gateway forwards it as is.
 */
export const QUICK_ANSWER_OPTIONS = {
  anthropic: { thinking: { type: "disabled" } } satisfies AnthropicLanguageModelOptions,
};

export function logAiError(event: string, err: unknown, context: Record<string, unknown> = {}) {
  // Finish reason and token split tell a cap hit ("length", mostly reasoning tokens)
  // apart from a schema or parse failure.
  const detail = NoObjectGeneratedError.isInstance(err)
    ? {
        finishReason: err.finishReason,
        outputTokens: err.usage?.outputTokens,
        reasoningTokens: err.usage?.outputTokenDetails?.reasoningTokens,
        model: err.response?.modelId,
      }
    : {};
  console.error(JSON.stringify({ event, ...context, message: err instanceof Error ? err.message : String(err), ...detail }));
}
