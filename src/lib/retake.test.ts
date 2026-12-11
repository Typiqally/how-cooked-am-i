import assert from "node:assert/strict";
import { test } from "node:test";
import { liveEvents, savedLater } from "./live-events.ts";
import { defaultName, retakeName } from "./retake.ts";

test("defaultName fits the board's 40-character limit", () => {
  assert.equal(defaultName("Designer"), "Anonymous Designer");
  assert.equal(defaultName("x".repeat(60)).length, 40);
});

test("retakeName keeps a claimed name and moves a default one to the new job", () => {
  assert.equal(retakeName("Anonymous Designer", "Designer", "Founder"), "Anonymous Founder");
  assert.equal(retakeName("Sam", "Designer", "Founder"), "Sam");
  // A player who typed the default name for a different job keeps what they typed.
  assert.equal(retakeName("Anonymous Pilot", "Designer", "Founder"), "Anonymous Pilot");
  // Long jobs were cut to 40 characters when saved; the comparison uses the same cut.
  const long = "Senior principal staff software engineer II";
  assert.equal(retakeName(defaultName(long), long, "Founder"), "Anonymous Founder");
});

test("savedLater compares instants, not strings", () => {
  // The same instant in ISO form and in Postgres' own text form.
  assert.equal(savedLater("2026-12-11T04:35:50.123456+00:00", "2026-12-11 04:35:50.123456+00"), false);
  assert.equal(savedLater("2026-12-11T04:35:50.123+00:00", "2026-12-11T04:35:50.123Z"), false);
  assert.equal(savedLater("2026-12-11T04:35:50Z", "2026-12-11T04:40:00Z"), true);
  assert.equal(savedLater("2026-12-11T04:40:00Z", "2026-12-11T04:35:50Z"), false);
  assert.equal(savedLater(undefined, "2026-12-11T04:35:50Z"), false);
  assert.equal(savedLater("not a date", "2026-12-11T04:35:50Z"), false);
});

const entry = (over: Partial<Parameters<typeof liveEvents>[1]> = {}) => ({
  display_name: "Sam",
  escape_plan: null as string | null,
  answers: {} as Record<string, unknown>,
  score: 40,
  created_at: "2026-12-11T04:35:50Z",
  ...over,
});

test("a retake is announced once, with the new score", () => {
  const before = entry({ escape_plan: "goose" });
  const after = entry({ score: 72, created_at: "2026-12-11T05:00:00Z" });
  assert.deepEqual(liveEvents(before, after), [{ kind: "retake", name: "Sam", score: 72 }]);
});

test("a retake that picks the goose again still reads as one retake", () => {
  const after = entry({ escape_plan: "goose", created_at: "2026-12-11T05:00:00Z" });
  assert.deepEqual(liveEvents(entry(), after), [{ kind: "retake", name: "Sam", score: 40 }]);
});

test("a rename with the same timestamp in another format is not a retake", () => {
  const after = entry({ display_name: "Samantha", created_at: "2026-12-11T04:35:50+00:00" });
  assert.deepEqual(liveEvents(entry(), after), []);
});

test("with no earlier copy, an update is not a retake", () => {
  assert.deepEqual(liveEvents(undefined, entry()), []);
});
