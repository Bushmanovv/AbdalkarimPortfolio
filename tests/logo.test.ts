/**
 * KARIM.OS ASCII logo — shape invariants. `npm test`.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { LOGO_ASCII, LOGO_BLOCK, LOGO_ROWS, renderLogo } from "../src/os/logo.ts";

test("every logo line has the same width and the expected row count", () => {
  for (const logo of [LOGO_BLOCK, LOGO_ASCII]) {
    assert.equal(logo.length, LOGO_ROWS);
    const w = logo[0].length;
    assert.ok(w > 0);
    for (const line of logo) assert.equal(line.length, w);
  }
});

test("the ascii style is 7-bit and matches the block style cell for cell", () => {
  for (let r = 0; r < LOGO_ROWS; r++) {
    assert.match(LOGO_ASCII[r], /^[ #]+$/);
    assert.equal(LOGO_ASCII[r], LOGO_BLOCK[r].replaceAll("█", "#"));
  }
});

test("unknown characters are rejected rather than silently dropped", () => {
  assert.throws(() => renderLogo("KARIM?"), /no glyph/);
});
