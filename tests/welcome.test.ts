/**
 * Welcome identity screen: content, window size, the once-per-session
 * opening sequence and the crane's ASCII materialisation.
 * Run: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

import { apps } from "../src/os/apps.ts";
import {
  ASCII_NOISE,
  ASCII_RAMP,
  INTRO,
  asciiCells,
  coverageFromPixels,
  glyphAt,
  introEnd,
  introMode,
} from "../src/os/welcome-intro.ts";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("Welcome shows exactly the approved words", () => {
  // profile.ts uses path aliases node cannot resolve, so read its source.
  const src = read("src/data/profile.ts");
  const block = /\n  welcome: \{([^}]*)\}/.exec(src)?.[1] ?? "";
  const entries = Object.fromEntries([...block.matchAll(/(\w+): "([^"]*)"/g)].map((m) => [m[1], m[2]]));
  assert.deepEqual(entries, {
    prompt: "~ $",
    command: "whoami",
    name: "Abdalkarim Dwikat",
    title: "Computer Engineer",
    primary: "Explore work",
    secondary: "About me",
    footer: "KARIM.OS",
    session: "Session initialized",
  });
});

test("Welcome window is compact and its layout revision resets saved sizes", () => {
  assert.deepEqual(apps.welcome.size, { w: 640, h: 460 });
  assert.equal(apps.welcome.layout, 3);
});

test("Welcome source: no portrait, intro text, location or footer links; boot hooks kept", () => {
  const src = read("src/components/os/apps/Welcome.tsx");
  for (const gone of ["WelcomePortrait", "karim-terminal", "profile.location", "resumeUrl", 'open("contact")', "font-sans"]) {
    assert.ok(!src.includes(gone), `Welcome still references ${gone}`);
  }
  for (const hook of ["name", "title", "intro", "meta", "actions"]) {
    assert.ok(src.includes(`data-boot-target="${hook}"`), `missing boot target ${hook}`);
  }
  assert.ok(src.includes('open("projects")') && src.includes('open("about")'));
  assert.ok(!existsSync(new URL("../src/components/os/apps/WelcomePortrait.tsx", import.meta.url)));
  // The shared portrait asset stays: the About section still uses it.
  assert.ok(existsSync(new URL("../public/karim-terminal.webp", import.meta.url)));
});

test("the crane asset is the vector master, unmodified geometry, one file", () => {
  const svg = read("public/brand/orizuru-crane.svg");
  assert.match(svg, /viewBox="282 229 948 551"/);
  assert.equal((svg.match(/<path /g) ?? []).length, 7);
  assert.ok(read("src/components/os/apps/CraneLogo.tsx").includes('src: "/brand/orizuru-crane.svg"'));
});

test("introMode: reduced motion and replays show the final state; boot plays the crane only", () => {
  assert.equal(introMode({ reducedMotion: false, played: false, booting: false }), "full");
  assert.equal(introMode({ reducedMotion: false, played: false, booting: true }), "logo");
  assert.equal(introMode({ reducedMotion: false, played: true, booting: false }), "none");
  assert.equal(introMode({ reducedMotion: true, played: false, booting: false }), "none");
  assert.equal(introMode({ reducedMotion: true, played: false, booting: true }), "none");
});

test("the whole sequence settles under 1.5 s, in the specified order", () => {
  assert.ok(introEnd() < 1500, `ends at ${introEnd()} ms`);
  const typedBy = INTRO.typeFrom + "whoami".length * INTRO.keyMs;
  assert.ok(INTRO.logo.cellsBy <= INTRO.typeFrom + 20, "crane starts first");
  assert.ok(typedBy <= INTRO.name, "name after typing");
  assert.ok(INTRO.name <= INTRO.title && INTRO.title < INTRO.actions && INTRO.actions < INTRO.dot);
});

test("asciiCells: only inked cells, glyph by coverage, every cell timed inside the spread", () => {
  const cov = [0, 0.05, 0.12, 0.5, 1, 0.99];
  let seed = 1;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const cells = asciiCells(cov, 3, 2, { spreadMs: 300, random });
  assert.equal(cells.length, 4);
  assert.deepEqual(
    cells.map((c) => [c.col, c.row]),
    [
      [2, 0],
      [0, 1],
      [1, 1],
      [2, 1],
    ],
  );
  assert.equal(cells.find((c) => c.col === 1 && c.row === 1)?.glyph, ASCII_RAMP[ASCII_RAMP.length - 1]);
  assert.equal(cells.find((c) => c.col === 2 && c.row === 0)?.glyph, ASCII_RAMP[0]);
  const times = cells.map((c) => c.at).sort((a, b) => a - b);
  assert.equal(times[0], 0);
  assert.equal(times.at(-1), 300);
  assert.equal(new Set(times).size, cells.length);
});

test("glyphAt: hidden, then noise, then the settled glyph", () => {
  const cell = { col: 1, row: 2, glyph: "#", at: 100 };
  assert.equal(glyphAt(cell, 50), null);
  assert.ok(ASCII_NOISE.includes(glyphAt(cell, 110) ?? "?"));
  assert.equal(glyphAt(cell, 100 + INTRO.logo.settle), "#");
});

test("coverageFromPixels averages alpha per cell", () => {
  // 2×1 cells at scale 2 → 4×2 pixels; left cell half inked, right cell full.
  const px = new Uint8ClampedArray(4 * 2 * 4);
  const ink = (x: number, y: number) => (px[(y * 4 + x) * 4 + 3] = 255);
  ink(0, 0);
  ink(1, 0);
  for (const [x, y] of [
    [2, 0],
    [3, 0],
    [2, 1],
    [3, 1],
  ]) ink(x, y);
  assert.deepEqual([...coverageFromPixels(px, 2, 1, 2)], [0.5, 1]);
});
