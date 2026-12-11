import assert from "node:assert/strict";
import { test } from "node:test";
import { APPEAL_PENALTY, PLEA_MAX_LENGTH, fallbackRuling, storedAppeal, trimRuling } from "./appeal-rules.ts";
import { liveEvents } from "./live-events.ts";
import { storedBreakdown } from "./quiz.ts";

const appeal = { plea: "I am a people person", ruling: "Denied.", penalty: APPEAL_PENALTY };
const entry = (over: Partial<{ display_name: string; escape_plan: string | null; answers: Record<string, unknown> }> = {}) => ({
  display_name: "Sam",
  escape_plan: null,
  answers: {},
  ...over,
});

test("storedAppeal reads a valid appeal and rejects junk", () => {
  assert.deepEqual(storedAppeal({ appeal }), appeal);
  assert.equal(storedAppeal({}), null);
  assert.equal(storedAppeal({ appeal: "yes" }), null);
  assert.equal(storedAppeal({ appeal: { plea: "x", ruling: "y" } }), null);
  assert.equal(storedAppeal({ appeal: { plea: "x", ruling: "y", penalty: Number.NaN } }), null);
});

test("storedAppeal clamps a tampered penalty and over-long text", () => {
  assert.equal(storedAppeal({ appeal: { ...appeal, penalty: -50 } })?.penalty, 0);
  assert.equal(storedAppeal({ appeal: { ...appeal, penalty: 99 } })?.penalty, APPEAL_PENALTY);
  assert.equal(storedAppeal({ appeal: { ...appeal, plea: "a".repeat(500) } })?.plea.length, PLEA_MAX_LENGTH);
});

test("fallbackRuling always answers, and trimRuling caps the length", () => {
  for (const plea of ["", "a", "please", "x".repeat(140)]) assert.ok(fallbackRuling(plea).length > 0);
  assert.equal(trimRuling("  Nice try.\n\nObviously. "), "Nice try. Obviously.");
  assert.equal(trimRuling("“Nice try.”"), "Nice try.");
  assert.equal(trimRuling('"Nice try."'), "Nice try.");
  assert.equal(trimRuling("**Nice try.**"), "Nice try.");
  assert.equal(trimRuling("Your \"people skills\" are a prompt."), "Your \"people skills\" are a prompt.");
  assert.equal(trimRuling('"People" and "skills"'), '"People" and "skills"');
  assert.ok(trimRuling("x".repeat(400)).length <= 240);
});

test("an appeal adds its penalty to the breakdown, so the parts still add up", () => {
  const answers = { intern: "easily", blame: "notme", json: "who", pay: "1" };
  const before = storedBreakdown({ exposure: 50, score: 90, taskCount: 3, answers });
  const after = storedBreakdown({ exposure: 50, score: 90 + APPEAL_PENALTY, taskCount: 3, answers: { ...answers, appeal } });
  assert.equal(after.score, before.score + APPEAL_PENALTY);
  assert.deepEqual(after.parts.at(-1), { id: "appeal", emoji: "🧑‍⚖️", label: "Appeal denied", detail: "“I am a people person”", points: APPEAL_PENALTY });
  assert.equal(after.parts.reduce((s, p) => s + p.points, 0), after.raw);
});

test("an appeal on an older entry keeps its recovered level exact", () => {
  const answers = { intern: "easily", blame: "notme", json: "who", pay: "1", level: "staff" };
  const before = storedBreakdown({ exposure: 40, score: 60, taskCount: 3, answers });
  const after = storedBreakdown({ exposure: 40, score: 60 + APPEAL_PENALTY, taskCount: 3, answers: { ...answers, appeal } });
  assert.deepEqual(after.parts.find((p) => p.id === "level"), before.parts.find((p) => p.id === "level"));
  assert.equal(after.score, 60 + APPEAL_PENALTY);
});

test("an appeal can't push the score past 100", () => {
  const answers = { intern: "easily", blame: "notme", json: "who", pay: "1" };
  const after = storedBreakdown({ exposure: 99, score: 100, taskCount: 3, answers: { ...answers, appeal } });
  assert.equal(after.score, 100);
});

test("liveEvents announces only what changed", () => {
  assert.deepEqual(liveEvents(entry(), entry({ escape_plan: "goose" })), [{ kind: "goose", name: "Sam" }]);
  // A rename after picking the goose farm is not a second goose.
  assert.deepEqual(liveEvents(entry({ escape_plan: "goose" }), entry({ escape_plan: "goose", display_name: "Sammy" })), []);
  assert.deepEqual(liveEvents(entry(), entry({ answers: { appeal } })), [{ kind: "appeal", name: "Sam", penalty: APPEAL_PENALTY }]);
  assert.deepEqual(liveEvents(entry({ answers: { appeal } }), entry({ answers: { appeal }, escape_plan: "plumb" })), []);
});

test("liveEvents treats an entry it never saw as new", () => {
  assert.deepEqual(
    liveEvents(undefined, entry({ escape_plan: "goose", answers: { appeal } })).map((e) => e.kind),
    ["goose", "appeal"],
  );
  assert.deepEqual(liveEvents(undefined, entry()), []);
});
