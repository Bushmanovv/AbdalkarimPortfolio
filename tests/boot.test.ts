/**
 * Boot cinematic — lifecycle, encoding and replay-policy tests.
 * Runs on Node's built-in test runner (no extra dependencies): `npm test`.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  PRESET_NAMES,
  defaultPreset,
  mergeConfig,
  resolveBootConfig,
} from "../src/components/boot/boot-transition.config.ts";
import { createRng, sampleBits, utf8Bits } from "../src/components/boot/encoding.ts";
import {
  PHASE_ORDER,
  canAdvance,
  phaseAt,
  validateTimeline,
} from "../src/components/boot/phases.ts";
import {
  isPreviewRequest,
  isTuneRequest,
  presetParam,
  shouldBoot,
} from "../src/components/boot/session.ts";

for (const name of PRESET_NAMES) {
  const cfg = resolveBootConfig(name);
  const tl = cfg.timeline;

  test(`[${name}] timeline windows are ordered`, () => {
    assert.deepEqual(validateTimeline(tl), []);
  });

  test(`[${name}] cinematic length stays within the 2.4–2.8 s brief`, () => {
    const total = tl.launchHold + tl.complete;
    assert.ok(total >= 2400 && total <= 2800, `total ${total} ms`);
  });

  test(`[${name}] every reveal finishes before completion; watchdog after`, () => {
    const lastRegion = Math.max(...cfg.reveal.regions.map((r) => r.delay + r.spread));
    assert.ok(tl.revealStart + lastRegion + cfg.reveal.charMs <= tl.complete, "regions");
    const lastEdge = Math.max(...cfg.reveal.edges.map((e) => e.delay)) + cfg.reconstruction.edgeLineMs;
    assert.ok(tl.revealStart + lastEdge <= tl.complete, "edge lines");
    assert.ok(tl.revealStart + cfg.reveal.tailStart + cfg.reveal.tailDuration <= tl.complete, "tail");
    assert.ok(tl.watchdog > tl.complete + 1500, "watchdog");
  });

  test(`[${name}] reconstruction overlaps the climax and the reveal`, () => {
    assert.ok(tl.reorganizeStart < tl.revealStart && tl.revealStart < tl.reorganizeEnd);
    // The climax (full-screen immersion) gets real screen time.
    assert.ok(tl.reorganizeStart - tl.expandStart >= 700);
  });

  test(`[${name}] artistic values are in range`, () => {
    const s = cfg.streams;
    assert.ok(s.coherence >= 0 && s.coherence <= 1);
    assert.ok(s.releaseRate > 0 && s.releaseRate <= 1);
    assert.ok(s.width >= 1 && s.count >= 1);
    assert.ok(cfg.look.maxOverlap >= 1);
    assert.ok(cfg.layers.perspective >= 0);
  });
}

test("Digital Silk is the default preset", () => {
  assert.equal(defaultPreset, "silk");
});

test("presets share one base and differ only by overrides", () => {
  const silk = resolveBootConfig("silk");
  const hyper = resolveBootConfig("hyperspace");
  assert.deepEqual(hyper.reveal, silk.reveal);
  assert.notEqual(hyper.layers.perspective, silk.layers.perspective);
});

test("mergeConfig deep-merges objects and replaces arrays", () => {
  const base = { a: { b: 1, c: 2 }, arr: [1, 2] };
  const out = mergeConfig(base, { a: { b: 5 }, arr: [9] });
  assert.deepEqual(out, { a: { b: 5, c: 2 }, arr: [9] });
  assert.deepEqual(base, { a: { b: 1, c: 2 }, arr: [1, 2] }, "base untouched");
});

test("phaseAt walks every cinematic phase in order", () => {
  const tl = resolveBootConfig().timeline;
  const seen: string[] = [];
  for (let t = 0; t <= tl.complete + 50; t += 5) {
    const p = phaseAt(t, tl);
    if (seen[seen.length - 1] !== p) seen.push(p);
  }
  assert.deepEqual(seen, ["encoding", "detaching", "expanding", "reorganizing", "revealing", "complete"]);
});

test("phaseAt is defensive against bad clocks", () => {
  const tl = resolveBootConfig().timeline;
  assert.equal(phaseAt(Number.NaN, tl), "encoding");
  assert.equal(phaseAt(-1, tl), "encoding");
  assert.equal(phaseAt(Number.POSITIVE_INFINITY, tl), "complete");
});

test("phases only move forward; skipping to complete is always legal", () => {
  for (const p of PHASE_ORDER.slice(0, -1)) assert.ok(canAdvance(p, "complete"));
  assert.ok(!canAdvance("revealing", "encoding"));
  assert.ok(!canAdvance("complete", "complete"));
});

test("utf8Bits produces the real UTF-8 encoding", () => {
  assert.equal(utf8Bits("A").join(""), "01000001");
  assert.equal(utf8Bits("~").join(""), "01111110");
  // ✓ U+2713 → E2 9C 93
  assert.equal(utf8Bits("✓").join(""), "111000101001110010010011");
});

test("sampleBits spans the whole encoding and respects the count", () => {
  const bits = utf8Bits("✓");
  const s = sampleBits(bits, 8);
  assert.equal(s.length, 8);
  assert.equal(s[0], bits[0]);
  assert.deepEqual(sampleBits(bits, 0), []);
  assert.equal(sampleBits(utf8Bits("A"), 20).length, 8);
});

test("rng is deterministic per seed and in [0, 1)", () => {
  const a = createRng(42);
  const b = createRng(42);
  for (let i = 0; i < 100; i += 1) {
    const v = a();
    assert.equal(v, b());
    assert.ok(v >= 0 && v < 1);
  }
});

test("replay policy", () => {
  assert.equal(shouldBoot({ reducedMotion: false, alreadyBooted: false, preview: false }), true);
  assert.equal(shouldBoot({ reducedMotion: false, alreadyBooted: true, preview: false }), false);
  assert.equal(shouldBoot({ reducedMotion: false, alreadyBooted: true, preview: true }), true);
  // Reduced motion always wins, even over preview.
  assert.equal(shouldBoot({ reducedMotion: true, alreadyBooted: false, preview: true }), false);
});

test("tune and preset params are review-only", () => {
  assert.equal(isTuneRequest("?boot=preview&tune=1", true), true);
  assert.equal(isTuneRequest("?tune=1", true), false, "needs preview");
  assert.equal(isTuneRequest("?boot=preview&tune=1", false), false);
  assert.equal(presetParam("?preset=ocean", true), "ocean");
  assert.equal(presetParam("?preset=ocean", false), null);
});

test("?boot=preview is honoured only where allowed", () => {
  assert.equal(isPreviewRequest("?boot=preview", true), true);
  assert.equal(isPreviewRequest("?x=1&boot=preview", true), true);
  assert.equal(isPreviewRequest("?boot=preview", false), false);
  assert.equal(isPreviewRequest("?boot=other", true), false);
  assert.equal(isPreviewRequest("", true), false);
});
