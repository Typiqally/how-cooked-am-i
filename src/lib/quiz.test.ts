import assert from "node:assert/strict";
import { test } from "node:test";
import { ANSWER_POINTS_LIMIT, JUDGED_QUESTIONS, QUESTIONS, judgedPoints, aiTag, cookedScore, scoreBreakdown, storedBreakdown, taskExposure, type Answers, type Chip } from "./quiz.ts";

const chip = (exposure: number, i = 0): Chip => ({ id: `c${i}`, emoji: "🧪", label: `Task ${i}`, exposure });
const answers: Answers = { intern: "easily", blame: "notme", json: "who", pay: "1" };

// The formula before the breakdown existed: round once, after adding every modifier.
function previousScore(chips: Chip[], a: Partial<Answers>, levelMod: number): number {
  const mod = (id: "intern" | "blame" | "json") => QUESTIONS.find((q) => q.id === id)?.options.find((o) => o.id === a[id])?.mod ?? 0;
  const raw = Math.round(taskExposure(chips) + mod("intern") + mod("blame") + mod("json") + levelMod);
  return Math.min(100, Math.max(0, raw));
}

test("cookedScore matches the previous formula, including .5 averages and clamping", () => {
  const exposures = [0, 1, 33, 50, 64, 85, 99, 100];
  const levelMods = [-15, -5, 0, 10];
  const answerSets: Partial<Answers>[] = [
    {},
    answers,
    { intern: "fire", blame: "me", json: "format" },
    { intern: "crying", blame: "me", json: "iam" },
  ];
  for (const a of answerSets) {
    for (const levelMod of levelMods) {
      for (let i = 0; i < exposures.length; i++) {
        for (let j = i; j < exposures.length; j++) {
          for (const chips of [[], [chip(exposures[i])], [chip(exposures[i], 0), chip(exposures[j], 1)], [chip(exposures[i], 0), chip(exposures[j], 1), chip(50, 2)]]) {
            assert.equal(cookedScore(chips, a, levelMod), previousScore(chips, a, levelMod), JSON.stringify({ a, levelMod, chips }));
          }
        }
      }
    }
  }
});

test("parts add up to the raw total, and the score is the raw total clamped", () => {
  const b = scoreBreakdown({ exposure: 90, taskCount: 3, answers, level: { id: "junior", mod: 10 } });
  assert.deepEqual(b.parts.map((p) => [p.id, p.points]), [["tasks", 90], ["intern", 15], ["blame", 10], ["json", 15], ["level", 10]]);
  assert.equal(b.raw, 140);
  assert.equal(b.score, 100);

  const low = scoreBreakdown({ exposure: 0, taskCount: 1, answers: { intern: "fire", blame: "me" }, level: null });
  assert.equal(low.raw, -30);
  assert.equal(low.score, 0);
});

test("only answered modifiers and a picked level show up", () => {
  const b = scoreBreakdown({ exposure: 50, taskCount: 0, answers: { pay: "3", intern: "crying" }, level: null });
  assert.deepEqual(b.parts.map((p) => p.id), ["tasks", "intern"]);
  assert.equal(b.parts[0].detail, "None tapped, so we guessed");
  assert.equal(b.parts[1].points, 0);
});

test("storedBreakdown uses the stored level modifier", () => {
  const b = storedBreakdown({ exposure: 80, score: 100, taskCount: 4, answers: { ...answers, level: "junior", level_mod: 10 } });
  assert.equal(b.parts.at(-1)?.points, 10);
  assert.equal(b.parts.at(-1)?.detail, "Junior");
  assert.equal(b.raw, 130);
  assert.equal(b.score, 100);
});

test("storedBreakdown recovers the level of older entries from the score", () => {
  // 60 + 15 + 10 + 15 = 100 without level; a staff engineer scored 85.
  const b = storedBreakdown({ exposure: 60, score: 85, taskCount: 4, answers: { ...answers, level: "staff", specialty: "Backend" } });
  assert.equal(b.parts.find((p) => p.id === "level")?.points, -15);
  assert.equal(b.score, 85);
});

test("storedBreakdown leaves out the level when none was picked, and ignores junk answers", () => {
  const b = storedBreakdown({ exposure: 40, score: 40, taskCount: 2, answers: { intern: 7, beach: "sand", blame: "nope", level: null, specialty: null } });
  assert.deepEqual(b.parts.map((p) => p.id), ["tasks"]);
  assert.equal(b.score, 40);
});

test("storedBreakdown still counts the retired beach answer of older entries", () => {
  // Saved before the intern question replaced it: 60 + 15 (beach) + 10 + 15 = 100, staff −15.
  const old = { beach: "yes", blame: "notme", json: "who", pay: "1", level: "staff" };
  const b = storedBreakdown({ exposure: 60, score: 85, taskCount: 4, answers: old });
  assert.deepEqual(b.parts.map((p) => [p.id, p.points]), [["tasks", 60], ["beach", 15], ["blame", 10], ["json", 15], ["level", -15]]);
  assert.equal(b.raw, 85);
});

test("the retired beach question is no longer asked", () => {
  assert.equal(QUESTIONS.some((q) => (q.id as string) === "beach"), false);
});

test("aiTag: only the JSON guy is a meat proxy now the ChatGPT question is gone", () => {
  assert.equal(QUESTIONS.some((q) => (q.id as string) === "ai"), false);
  assert.equal(aiTag({ ...answers, json: "guy" }), "meat_proxy");
  for (const json of ["format", "who", "iam"]) assert.equal(aiTag({ ...answers, json }), "cooking");
});

test("judgedPoints rounds, clamps and keeps only answers that score", () => {
  const p = judgedPoints({
    intern: { points: 99, reason: "  An intern could run this with a ring light.  " },
    blame: { points: -7.6, reason: "x".repeat(300) },
    json: { points: "12", reason: "strings are not points" },
    pay: { points: 10, reason: "pay never scores" },
    hack: { points: -20, reason: "not a question" },
    beach: { points: -50 },
  });
  assert.deepEqual(p, {
    intern: { points: ANSWER_POINTS_LIMIT, reason: "An intern could run this with a ring light." },
    blame: { points: -8, reason: "x".repeat(120) },
    beach: { points: -ANSWER_POINTS_LIMIT, reason: "" },
  });
});

test("judgedPoints is null for anything unusable", () => {
  for (const raw of [null, undefined, 5, "intern", [], {}, { intern: null }, { intern: { points: Number.NaN } }]) {
    assert.equal(judgedPoints(raw), null, JSON.stringify(raw));
  }
});

test("the AI judges every current question that scores, and never pay", () => {
  assert.deepEqual(JUDGED_QUESTIONS.map((q) => q.id), ["intern", "blame", "json"]);
});

test("AI points replace the fixed modifiers, and a missed answer falls back to its formula value", () => {
  const b = scoreBreakdown({
    exposure: 60,
    taskCount: 3,
    answers,
    level: { id: "senior", mod: -5 },
    points: { intern: { points: -12, reason: "Interns faint at the sight of blood." }, blame: { points: -20, reason: "Surgeons get sued." } },
  });
  assert.deepEqual(b.parts.map((p) => [p.id, p.points]), [["tasks", 60], ["intern", -12], ["blame", -20], ["json", 15], ["level", -5]]);
  assert.equal(b.parts.find((p) => p.id === "intern")?.reason, "Interns faint at the sight of blood.");
  assert.equal(b.parts.find((p) => p.id === "json")?.reason, undefined);
  assert.equal(b.raw, 38);
  assert.equal(b.score, 38);
  assert.equal(b.judged, true);
  assert.equal(scoreBreakdown({ exposure: 60, taskCount: 3, answers, level: null }).judged, false);
});

test("storedBreakdown replays the stored AI points, so its parts add up to the stored score", () => {
  const points = { intern: { points: 5, reason: "Half the job is vibes." }, blame: { points: 18, reason: "Nobody blames the intern." }, json: { points: -3, reason: "Knows JSON." } };
  const b = storedBreakdown({ exposure: 70, score: 90, taskCount: 4, answers: { ...answers, level: "junior", level_mod: 0, points } });
  assert.deepEqual(b.parts.map((p) => [p.id, p.points]), [["tasks", 70], ["intern", 5], ["blame", 18], ["json", -3], ["level", 0]]);
  assert.equal(b.raw, 90);
  assert.equal(b.score, 90);
  assert.equal(b.judged, true);
});

test("storedBreakdown clamps tampered stored points to the limit", () => {
  const b = storedBreakdown({ exposure: 50, score: 30, taskCount: 1, answers: { ...answers, points: { intern: { points: -500, reason: "" } } } });
  assert.equal(b.parts.find((p) => p.id === "intern")?.points, -ANSWER_POINTS_LIMIT);
});
