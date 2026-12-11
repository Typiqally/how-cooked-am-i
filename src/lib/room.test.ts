import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeJob } from "./job-key.ts";
import { groupView, othersOnly, sameAnswerShare, toRoomStats, type RoomStatsRow, type RoomViewer } from "./room.ts";

const at = (score: number, n: number) => {
  const a = new Array<number>(101).fill(0);
  a[score] = n;
  return a;
};
const counts = (pairs: [number, number][]) => pairs.reduce((a, [s, n]) => ((a[s] += n), a), new Array<number>(101).fill(0));

test("toRoomStats spreads sparse rows into 101 slots and drops out-of-range scores", () => {
  const rows: RoomStatsRow[] = [[0, 2, 1, 0], [64, 3, 2, 1], [100, 1, 0, 1], [101, 9, 9, 9], [-1, 9, 9, 9]];
  const s = toRoomStats("2026-12-11T00:00:00Z", rows, { intern: { easily: 4 }, ai: { most: 1 } });
  assert.equal(s.scores.all.length, 101);
  assert.deepEqual([s.scores.all[0], s.scores.all[64], s.scores.all[100]], [2, 3, 1]);
  assert.equal(s.scores.all.reduce((a, b) => a + b, 0), 6);
  assert.deepEqual(s.scores.job[64], 2);
  assert.deepEqual(s.answers, { intern: { easily: 4 }, blame: {}, json: {} });
});

test("groupView: percentile, ties, rank and average against others", () => {
  const v = groupView(counts([[10, 2], [64, 1], [70, 1]]), 64);
  assert.equal(v.n, 5);
  assert.equal(v.others, 4);
  assert.deepEqual([v.below, v.tied, v.above], [2, 1, 1]);
  assert.equal(v.rank, 2);
  assert.equal(v.percentile, 50);
  assert.equal(v.allTied, false);
  assert.equal(v.average, Math.round((10 * 2 + 64 + 70 + 64) / 5));
  assert.equal(v.myBucket, 6);
  assert.deepEqual(v.buckets, [0, 2, 0, 0, 0, 0, 2, 1, 0, 0]);
});

test("groupView: nobody else gives a null percentile, rank 1 and the viewer alone", () => {
  const v = groupView(new Array<number>(101).fill(0), 42);
  assert.deepEqual([v.n, v.others, v.percentile, v.rank, v.average, v.allTied], [1, 0, null, 1, 42, false]);
  assert.equal(v.buckets.reduce((a, b) => a + b, 0), 1);
});

test("groupView: everyone tied is flagged and 100 lands in the top bucket", () => {
  const tied = groupView(at(50, 5), 50);
  assert.equal(tied.allTied, true);
  assert.equal(tied.percentile, 0);
  assert.equal(groupView(at(100, 1), 100).myBucket, 9);
  assert.equal(groupView(at(0, 1), 100).percentile, 100);
});

const me: RoomViewer = { score: 64, createdAt: "2026-12-11T10:00:00Z", answers: { intern: "easily", blame: "notme", json: "iam" } };
const stats = toRoomStats("2026-12-11T10:00:05Z", [[40, 1, 1, 0], [64, 2, 1, 1]], {
  intern: { easily: 2, fire: 1 },
  blame: { notme: 1, me: 2 },
  json: { iam: 1, format: 2 },
});

test("othersOnly removes the viewer once from every group and their own answers", () => {
  const o = othersOnly(stats, me);
  assert.deepEqual([o.scores.all[64], o.scores.job[64], o.scores.pay[64]], [1, 0, 0]);
  assert.equal(o.scores.all[40], 1);
  assert.deepEqual(o.answers.intern, { easily: 1, fire: 1 });
  assert.deepEqual(o.answers.json, { iam: 0, format: 2 });
  assert.equal(stats.scores.all[64], 2, "input is not mutated");
});

test("othersOnly leaves counts taken before the viewer's entry alone", () => {
  const stale = { ...stats, asOf: "2026-12-11T09:59:00Z" };
  assert.equal(othersOnly(stale, me), stale);
});

test("othersOnly never goes below zero", () => {
  const empty = toRoomStats("2026-12-11T11:00:00Z", [], {});
  const o = othersOnly(empty, me);
  assert.equal(o.scores.all[64], 0);
  assert.deepEqual(o.answers.intern, {});
});

test("sameAnswerShare", () => {
  assert.equal(sameAnswerShare({ yes: 1, no: 3 }, "yes"), 25);
  assert.equal(sameAnswerShare({ yes: 1, no: 3 }, "half"), 0);
  assert.equal(sameAnswerShare({}, "yes"), null);
  assert.equal(sameAnswerShare({ yes: 1 }, null), null);
});

test("normalizeJob groups spelling variants the same way as the SQL job_key column", () => {
  assert.equal(normalizeJob("Product Designer"), "product designer");
  assert.equal(normalizeJob("product-designer!"), "product designer");
  assert.equal(normalizeJob("  Product   designer "), "product designer");
  assert.equal(normalizeJob("x".repeat(80)).length, 60);
});
