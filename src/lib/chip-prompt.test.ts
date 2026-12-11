import assert from "node:assert/strict";
import { test } from "node:test";
import { AiChipsSchema, toChips } from "./chip-prompt.ts";

const chip = (label: string, emoji = "🧪", exposure = 50) => ({ emoji, label, exposure });

test("toChips gives stable positional ids", () => {
  assert.deepEqual(toChips([chip("A task"), chip("B task")]).map((c) => c.id), ["t0", "t1"]);
});

test("toChips trims long labels instead of rejecting them", () => {
  const [c] = toChips([chip(`  ${"x".repeat(80)}  `)]);
  assert.equal(c.label.length, 60);
});

test("toChips keeps one whole emoji, including multi-codepoint ones", () => {
  assert.equal(toChips([chip("Cooking", "🧑‍🍳🔥")])[0].emoji, "🧑‍🍳");
  assert.equal(toChips([chip("Blank", "  ")])[0].emoji, "•");
});

test("AiChipsSchema accepts long labels and rejects out-of-range exposure", () => {
  const twelve = (exposure: number) => Array.from({ length: 12 }, (_, i) => chip(`Task ${i} ${"y".repeat(70)}`, "🧪", exposure));
  assert.equal(AiChipsSchema.safeParse({ chips: twelve(40), typicalPay: 1 }).success, true);
  assert.equal(AiChipsSchema.safeParse({ chips: twelve(140), typicalPay: 1 }).success, false);
});
