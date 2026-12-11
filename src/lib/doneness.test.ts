import assert from "node:assert/strict";
import { test } from "node:test";
import { yolkLook, yolkRgb } from "./doneness.ts";

test("yolk colour hits its stops and interpolates between them", () => {
  assert.deepEqual(yolkRgb(0), [255, 228, 128]);
  assert.deepEqual(yolkRgb(20), [255, 201, 60]);
  assert.deepEqual(yolkRgb(100), [46, 31, 22]);
  assert.deepEqual(yolkRgb(10), [255, 215, 94]);
});

test("yolk browns monotonically as the score rises", () => {
  let prev = Infinity;
  for (let s = 0; s <= 100; s++) {
    const [r, g, b] = yolkRgb(s);
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    assert.ok(luma <= prev, `brighter at ${s}`);
    prev = luma;
  }
});

test("tier follows the tier boundaries", () => {
  assert.deepEqual([0, 19, 20, 39, 40, 59, 60, 79, 80, 100].map((s) => yolkLook(s).tier), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
});

test("face turns light once the yolk is charred", () => {
  assert.equal(yolkLook(50).dark, false);
  assert.equal(yolkLook(64).dark, true);
  assert.equal(yolkLook(92).dark, true);
});

test("bad scores are clamped instead of breaking the drawing", () => {
  assert.deepEqual(yolkLook(-20), yolkLook(0));
  assert.deepEqual(yolkLook(140), yolkLook(100));
  assert.deepEqual(yolkLook(Number.NaN), yolkLook(0));
});
