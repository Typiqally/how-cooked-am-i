import assert from "node:assert/strict";
import { test } from "node:test";
import { toAiChipSet, type AiChips } from "./ai-chips.ts";
import { normalizeJob, taskSetKey } from "./job-key.ts";

const chip = (label: string, exposure = 50, emoji = "🧪") => ({ emoji, label, exposure });
const answer = (n: number, extra: Partial<AiChips> = {}): AiChips => ({
  chips: Array.from({ length: n }, (_, i) => chip(`Task number ${i}`)),
  typicalPay: 2,
  ...extra,
});

test("taskSetKey matches normalizeJob for plain ASCII titles, so cached rows keep hitting", () => {
  for (const job of ["Product Designer", "product-designer!", "  Sales   manager ", "C++ developer", "x".repeat(80)]) {
    assert.equal(taskSetKey(job), normalizeJob(job));
  }
});

test("taskSetKey keeps letters from any script instead of collapsing to empty", () => {
  assert.equal(taskSetKey("Médecin généraliste"), "médecin généraliste");
  assert.equal(taskSetKey("医生"), "医生");
  assert.equal(taskSetKey("डॉक्टर"), "डॉक्टर");
  assert.equal(taskSetKey("พยาบาล"), "พยาบาล");
  assert.equal(taskSetKey("Bäcker/in"), "bäcker in");
  assert.notEqual(taskSetKey("café owner"), taskSetKey("caf owner"));
});

test("taskSetKey falls back to the trimmed entry when it has no letters at all", () => {
  assert.equal(taskSetKey(" 🧑‍🍳  🔥 "), "🧑‍🍳 🔥");
  assert.equal(taskSetKey("???"), "???");
  assert.equal(taskSetKey("   "), "");
  assert.ok([...taskSetKey("🔥".repeat(80))].length <= 60);
});

test("toAiChipSet clamps stray numbers instead of dropping the set", () => {
  const set = toAiChipSet("beekeeper", answer(6, { chips: [...answer(5).chips, chip("Smoking the hive", 140.6)], typicalPay: 7 }));
  assert.ok(set);
  assert.equal(set.key, "ai:beekeeper");
  assert.equal(set.chips.at(-2)?.exposure, 100);
  assert.equal(set.typicalPay, 3);
  assert.equal(set.chips.at(-1)?.id, "goose");
  assert.deepEqual(set.chips.slice(0, 3).map((c) => c.id), ["t0", "t1", "t2"]);
});

test("toAiChipSet keeps one emoji, trims labels, drops unusable chips and caps the count", () => {
  const set = toAiChipSet("dj", answer(20, { chips: [chip("  x "), chip("Mixing", Number.NaN), ...answer(20).chips.map((c) => ({ ...c, emoji: "🧑‍🍳🔥" }))] }));
  assert.ok(set);
  assert.equal(set.chips.length, 14 + 1);
  assert.equal(set.chips[0].emoji, "🧑‍🍳");
  assert.ok(set.chips.every((c) => c.label.length >= 2 && c.label.length <= 60));
});

test("toAiChipSet returns null when fewer than six usable chips remain", () => {
  assert.equal(toAiChipSet("asdf", answer(5)), null);
  assert.equal(toAiChipSet("asdf", answer(6, { typicalPay: Number.NaN }))?.typicalPay, 1);
});
