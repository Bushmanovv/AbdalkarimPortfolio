/**
 * ASCII avatar — luminance → glyph mapping and rotation maths.
 * Runs on Node's built-in test runner (no extra dependencies): `npm test`.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  COVERAGE_MIN,
  RAMP,
  SHADES,
  toGlyphs,
  wrapAngle,
  yawPerPixel,
} from "../src/components/avatar/ascii.ts";

/** Builds an RGBA grid from grey levels; null = transparent background. */
function grid(levels: (number | null)[]) {
  const rgba = new Uint8ClampedArray(levels.length * 4);
  levels.forEach((v, i) => {
    if (v === null) return;
    rgba.set([v, v, v, 255], i * 4);
  });
  return rgba;
}

function run(levels: (number | null)[], cols: number, rows: number, sharpen = 0) {
  const n = cols * rows;
  const glyph = new Int8Array(n);
  const shade = new Uint8Array(n);
  toGlyphs(grid(levels), cols, rows, { sharpen, gamma: 1 }, glyph, shade, new Float32Array(2 * n));
  return { glyph, shade };
}

test("ramp is printable ASCII, starts with a space and has no duplicates", () => {
  assert.equal(RAMP[0], " ");
  assert.ok(/^[\x20-\x7e]+$/.test(RAMP));
  assert.equal(new Set(RAMP).size, RAMP.length);
});

test("background cells are -1 and model cells never use the space glyph", () => {
  const { glyph } = run([null, 0, 40, 255, null, 128], 3, 2);
  assert.equal(glyph[0], -1);
  assert.equal(glyph[4], -1);
  for (const i of [1, 2, 3, 5]) {
    assert.ok(glyph[i] >= 1 && glyph[i] < RAMP.length, `cell ${i} = ${glyph[i]}`);
  }
});

test("low-alpha samples count as background", () => {
  const rgba = new Uint8ClampedArray([200, 200, 200, COVERAGE_MIN - 1, 200, 200, 200, COVERAGE_MIN]);
  const glyph = new Int8Array(2);
  toGlyphs(rgba, 2, 1, { sharpen: 0, gamma: 1 }, glyph, new Uint8Array(2), new Float32Array(4));
  assert.equal(glyph[0], -1);
  assert.ok(glyph[1] >= 1);
});

test("brighter samples map to denser glyphs and brighter shades (monotonic)", () => {
  const levels = Array.from({ length: 16 }, (_, i) => i * 17);
  const { glyph, shade } = run(levels, 16, 1);
  for (let i = 1; i < levels.length; i++) {
    assert.ok(glyph[i] >= glyph[i - 1]);
    assert.ok(shade[i] >= shade[i - 1]);
  }
  assert.equal(glyph[0], 1);
  assert.equal(glyph[15], RAMP.length - 1);
  assert.equal(shade[15], SHADES.length - 1);
});

test("mapping is deterministic: the same frame yields the same glyphs", () => {
  const levels = Array.from({ length: 64 }, (_, i) => (i * 37) % 256);
  const a = run(levels, 8, 8, 0.6);
  const b = run(levels, 8, 8, 0.6);
  assert.deepEqual(a.glyph, b.glyph);
  assert.deepEqual(a.shade, b.shade);
});

test("normalisation adapts to exposure: a dim and a bright copy look alike", () => {
  const base = Array.from({ length: 32 }, (_, i) => i / 31);
  const dim = run(base.map((t) => Math.round(20 + t * 60)), 32, 1);
  const bright = run(base.map((t) => Math.round(150 + t * 100)), 32, 1);
  for (let i = 0; i < 32; i++) assert.ok(Math.abs(dim.glyph[i] - bright.glyph[i]) <= 1);
});

test("a flat image does not blow up to full contrast", () => {
  const { glyph } = run(new Array(9).fill(120), 3, 3);
  assert.ok(new Set(glyph).size === 1);
});

test("yawPerPixel makes a full drag across the body's diameter about half a turn", () => {
  const k = yawPerPixel(0.25, 2, 400); // radius 50 px on screen
  assert.ok(Math.abs(k * 100 - 2) < 1e-9); // 100 px = 2 rad
  assert.equal(yawPerPixel(0.0001, 2, 400), 1 / 24); // tiny radius is clamped
});

test("wrapAngle keeps angles in (-π, π]", () => {
  assert.equal(wrapAngle(0), 0);
  assert.ok(Math.abs(wrapAngle(3 * Math.PI) - Math.PI) < 1e-9);
  assert.ok(Math.abs(wrapAngle(-Math.PI / 2) + Math.PI / 2) < 1e-9);
  assert.ok(Math.abs(wrapAngle(7) - (7 - 2 * Math.PI)) < 1e-9);
});
