/**
 * Boot cinematic — lifecycle, encoding and replay-policy tests.
 * Runs on Node's built-in test runner (no extra dependencies): `npm test`.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  bootTimeline,
  revealOrder,
  revealTail,
} from "../src/components/boot/boot-transition.config.ts";
import { createRng, sampleBits, utf8Bits } from "../src/components/boot/encoding.ts";
import {
  PHASE_ORDER,
  canAdvance,
  phaseAt,
  validateTimeline,
} from "../src/components/boot/phases.ts";
import { isPreviewRequest, shouldBoot } from "../src/components/boot/session.ts";

test("timeline windows are ordered", () => {
  assert.deepEqual(validateTimeline(bootTimeline), []);
});

test("cinematic length stays within the 1.8–2.5 s brief", () => {
  const total = bootTimeline.launchHold + bootTimeline.complete;
  assert.ok(total >= 1800 && total <= 2500, `total ${total} ms`);
});

test("reveal finishes before completion; watchdog is after it", () => {
  const lastRegion = Math.max(...revealOrder.map((r) => r.delay + r.spread));
  assert.ok(bootTimeline.revealStart + lastRegion + 170 <= bootTimeline.complete);
  assert.ok(bootTimeline.revealStart + revealTail.start + revealTail.duration <= bootTimeline.complete);
  assert.ok(bootTimeline.watchdog > bootTimeline.complete + 1000);
});

test("phaseAt walks every cinematic phase in order", () => {
  const seen: string[] = [];
  for (let t = 0; t <= bootTimeline.complete + 50; t += 5) {
    const p = phaseAt(t, bootTimeline);
    if (seen[seen.length - 1] !== p) seen.push(p);
  }
  assert.deepEqual(seen, ["encoding", "detaching", "expanding", "reorganizing", "revealing", "complete"]);
});

test("phaseAt is defensive against bad clocks", () => {
  assert.equal(phaseAt(Number.NaN, bootTimeline), "encoding");
  assert.equal(phaseAt(-1, bootTimeline), "encoding");
  assert.equal(phaseAt(Number.POSITIVE_INFINITY, bootTimeline), "complete");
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

test("?boot=preview is honoured only where allowed", () => {
  assert.equal(isPreviewRequest("?boot=preview", true), true);
  assert.equal(isPreviewRequest("?x=1&boot=preview", true), true);
  assert.equal(isPreviewRequest("?boot=preview", false), false);
  assert.equal(isPreviewRequest("?boot=other", true), false);
  assert.equal(isPreviewRequest("", true), false);
});
