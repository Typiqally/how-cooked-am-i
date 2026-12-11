import assert from "node:assert/strict";
import { test } from "node:test";
import { YEARS_AT_ZERO, formatCountdown, jobExpiresAt } from "./expiry.ts";

const created = "2026-12-10T12:00:00Z";
const start = Date.parse(created);
const YEAR = 365.25 * 24 * 3600 * 1000;

test("jobExpiresAt gives 80% cooked two years, 0% ten and 100% none", () => {
  assert.equal(jobExpiresAt(80, created) - start, 2 * YEAR);
  assert.equal(jobExpiresAt(0, created) - start, YEARS_AT_ZERO * YEAR);
  assert.equal(jobExpiresAt(100, created), start);
});

test("jobExpiresAt clamps odd scores and returns NaN for an unreadable date", () => {
  assert.equal(jobExpiresAt(140, created), start);
  assert.equal(jobExpiresAt(-5, created) - start, YEARS_AT_ZERO * YEAR);
  assert.equal(jobExpiresAt(Number.NaN, created) - start, YEARS_AT_ZERO * YEAR);
  assert.ok(Number.isNaN(jobExpiresAt(50, "not a date")));
});

test("formatCountdown drops leading zero units and pads the clock", () => {
  assert.equal(formatCountdown(5_000), "00:00:05");
  assert.equal(formatCountdown(3 * 24 * 3600_000 + 3_723_000), "3d 01:02:03");
  assert.equal(formatCountdown(2 * YEAR + 1_000), "2y 0m 0d 00:00:01");
  assert.equal(formatCountdown(2 * YEAR - 1_000), "1y 11m 30d 10:29:59");
});

test("formatCountdown is null once the job has expired", () => {
  assert.equal(formatCountdown(999), null);
  assert.equal(formatCountdown(-1), null);
  assert.equal(formatCountdown(Number.NaN), null);
});
