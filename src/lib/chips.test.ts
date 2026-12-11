import assert from "node:assert/strict";
import { test } from "node:test";
import { builtInChips } from "./chips.ts";

const keyFor = (job: string) => builtInChips(job)?.key ?? null;

test("players without a job title get a built-in set", () => {
  for (const [job, key] of [
    ["Student", "student"],
    ["PhD candidate", "student"],
    ["Medical student", "student"],
    ["Stay at home dad", "parent"],
    ["Laid off", "between-jobs"],
    ["Between jobs", "between-jobs"],
    ["Unemployed", "between-jobs"],
    ["Job hunting", "between-jobs"],
    ["Retired", "retired"],
    ["Pensioner", "retired"],
    ["Stay-at-home parent", "parent"],
    ["Full-time mum", "parent"],
  ] as const) {
    assert.equal(keyFor(job), key, job);
  }
});

test("what you do now wins over the job you had or will have", () => {
  assert.equal(keyFor("Retired software engineer"), "retired");
  assert.equal(keyFor("Computer science student"), "student");
});

test("real jobs that only share a word keep their own set or go to AI", () => {
  assert.equal(keyFor("Software engineer"), "engineer");
  assert.equal(keyFor("Pension advisor"), null);
  assert.equal(keyFor("Retirement planner"), null);
  assert.equal(keyFor("School teacher"), null);
  assert.equal(keyFor("Student advisor"), null);
  assert.equal(keyFor("PhD data scientist"), null);
  assert.equal(keyFor("Parent coach"), null);
  assert.equal(keyFor("Unemployment officer"), null);
});

test("every no-job set has the goose and enough chips to pick from", () => {
  for (const job of ["Student", "Between jobs", "Retired", "Stay-at-home parent"]) {
    const set = builtInChips(job);
    assert.ok(set && set.chips.length >= 12, job);
    assert.ok(set.chips.some((c) => c.id === "goose"), job);
    assert.equal(new Set(set.chips.map((c) => c.id)).size, set.chips.length, `${job}: duplicate ids`);
  }
});
