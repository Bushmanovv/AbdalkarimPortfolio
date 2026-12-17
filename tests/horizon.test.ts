/**
 * DIGITAL HORIZON — terrain model determinism, ranges and glyph mapping.
 * Runs on Node's built-in test runner: `npm test`.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  HORIZON_LEVELS,
  HORIZON_RAMP,
  addHaze,
  cameraAt,
  createBuffers,
  createNoise2D,
  depthSteps,
  glyphFor,
  heightAt,
  levelFor,
  maxHeightAt,
  renderFrame,
  type Grid,
} from "../src/os/horizon.ts";

const SEED = 0x4b41_5249;
const grid: Grid = { cols: 96, rows: 40, cellAspect: 1.75 };

function frame(t: number, seed = SEED) {
  const noise = createNoise2D(seed);
  const steps = depthSteps();
  const buf = createBuffers(grid, steps);
  renderFrame(noise, grid, steps, buf, t, cameraAt(t));
  addHaze(noise, grid, buf, t);
  return buf;
}

test("noise is seeded, deterministic and bounded", () => {
  const a = createNoise2D(7);
  const b = createNoise2D(7);
  const c = createNoise2D(8);
  let differs = false;
  for (let i = 0; i < 500; i++) {
    const x = i * 0.37 - 40;
    const y = i * 0.53 + 11;
    const v = a(x, y);
    assert.equal(v, b(x, y));
    assert.ok(v >= -1.0001 && v <= 1.0001, `out of range: ${v}`);
    if (v !== c(x, y)) differs = true;
  }
  assert.ok(differs, "different seeds should give different noise");
});

test("terrain height stays within the bound used for occlusion culling", () => {
  const noise = createNoise2D(SEED);
  for (let i = 0; i < 600; i++) {
    const depth = 2 + ((i * 7.3) % 1400);
    const lateral = ((i * 37.1) % 900) - 450;
    const h = heightAt(noise, lateral + 13, i * 11.3, depth, lateral, i * 0.5, 5);
    assert.ok(h >= 0 && h <= maxHeightAt(depth) + 1e-6, `height ${h} at depth ${depth}`);
  }
});

test("the same inputs render the same frame", () => {
  const a = frame(12.5);
  const b = frame(12.5);
  assert.deepEqual(a.lum, b.lum);
  assert.deepEqual(a.cov, b.cov);
});

test("frames show sky above and terrain below the horizon", () => {
  const buf = frame(0);
  const rowCov = (r: number) => {
    let s = 0;
    for (let c = 0; c < grid.cols; c++) s += buf.cov[r * grid.cols + c];
    return s / grid.cols;
  };
  assert.ok(rowCov(0) < 0.05, "top row should be sky");
  assert.ok(rowCov(grid.rows - 1) > 0.95, "bottom row should be terrain");
  for (const v of buf.cov) assert.ok(v <= 1.0001, `coverage ${v}`);
});

test("motion is continuous: nearby times give nearby frames", () => {
  const a = frame(30);
  const b = frame(30 + 1 / 30);
  const far = frame(300);
  const diff = (x: Float32Array, y: Float32Array) => {
    let d = 0;
    for (let i = 0; i < x.length; i++) d += Math.abs(x[i] - y[i]);
    return d / x.length;
  };
  const step = diff(a.lum, b.lum);
  assert.ok(step < 0.02, `one-frame change too large: ${step}`);
  assert.ok(diff(a.lum, far.lum) > step * 5, "the landscape should evolve over time");
});

test("level and glyph mapping are monotonic and in range", () => {
  assert.equal(levelFor(0), 0);
  assert.equal(levelFor(Number.NaN), 0);
  assert.equal(glyphFor(0), 0);
  let prevL = 0;
  let prevG = 0;
  for (let l = 0; l <= 1.5; l += 0.01) {
    const lv = levelFor(l);
    assert.ok(lv >= prevL && lv < HORIZON_LEVELS);
    const g = glyphFor(lv);
    assert.ok(g >= prevG && g < HORIZON_RAMP.length);
    if (lv > 0) assert.ok(g >= 1, "a visible level never maps to the blank glyph");
    prevL = lv;
    prevG = g;
  }
});
