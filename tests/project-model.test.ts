/**
 * Project case-study model, media viewer state and the demo hand-off.
 * Run: npm test
 */
import { existsSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

import { projects } from "../src/data/projects.ts";
import { queueTerminalCommand, takeTerminalCommand, PENDING_MS } from "../src/os/demo-bus.ts";
import { openViewer, viewerReducer, ZOOM } from "../src/os/media-viewer.ts";
import {
  auditProject,
  connectionsOf,
  coverOf,
  demosOf,
  diagramOf,
  layoutDiagram,
  mediaOf,
  neighbours,
  projectCode,
  resourcesOf,
  sectionsOf,
} from "../src/os/project-model.ts";
import type { Project } from "../src/types/index.ts";

const base: Project = {
  slug: "x",
  title: "X",
  featured: true,
  category: ["software"],
  categoryLabel: "SOFTWARE",
  description: "d",
  technologies: [],
};
const eeg = projects.find((p) => p.slug === "eeg-prosthetic-hand")!;

test("covers and media: data only, legacy fields still work, no duplicates", () => {
  assert.equal(coverOf(base), null);
  assert.deepEqual(coverOf({ ...base, heroImage: "/a.jpg" }), { kind: "image", src: "/a.jpg", alt: "X" });
  const p: Project = {
    ...base,
    cover: { src: "/c.jpg", alt: "cover" },
    media: [{ src: "/c.jpg", alt: "dup of cover" }, { src: "/m.jpg", alt: "m" }, { src: "/n.jpg", alt: "" }],
    gallery: [{ src: "/m.jpg", alt: "dup" }, { src: "/g.jpg", alt: "g" }],
  };
  assert.equal(coverOf(p)?.src, "/c.jpg");
  assert.deepEqual(
    mediaOf(p).map((m) => m.src),
    ["/m.jpg", "/g.jpg"],
    "cover, duplicates and items without alt text are dropped",
  );
});

test("no published project ships an image that does not exist yet", () => {
  // A cover is only referenced once its file exists; the rest use placeholders.
  for (const p of projects) {
    const c = coverOf(p);
    if (c) assert.ok(existsSync(new URL(`../public${c.src}`, import.meta.url)), `${p.slug}: ${c.src}`);
  }
});

test("diagram: explicit data wins; linear architecture becomes the same chain", () => {
  const d = diagramOf(eeg)!;
  assert.ok(d.groups?.length);
  const ids = new Set(d.nodes.map((n) => n.id));
  for (const e of d.edges) assert.ok(ids.has(e.from) && ids.has(e.to), `${e.from}→${e.to}`);

  const chain = diagramOf({
    ...base,
    architecture: { nodes: [{ label: "A" }, { label: "B", branches: ["B1"] }, { label: "C" }] },
  })!;
  assert.deepEqual(
    chain.edges.map((e) => `${e.from}>${e.to}`).sort(),
    ["n0>n1", "n1>n1b0", "n1>n2"],
    "only the stated links: A→B, B→B1, B→C",
  );
  assert.equal(diagramOf({ ...base, architecture: { nodes: [{ label: "only" }] } }), null);
});

test("diagram layout: fixed cells kept, flow goes forward, vertical swaps axes", () => {
  const d = diagramOf({ ...base, architecture: { nodes: [{ label: "A" }, { label: "B" }, { label: "C" }] } })!;
  const h = layoutDiagram(d, "horizontal");
  assert.deepEqual(h.nodes.map((n) => n.col), [0, 1, 2]);
  assert.equal(h.rows, 1);
  const v = layoutDiagram(d, "vertical");
  assert.deepEqual(v.nodes.map((n) => n.row), [0, 1, 2]);
  assert.equal(v.cols, 1);

  const fixed = layoutDiagram(diagramOf(eeg)!, "horizontal");
  const at = new Map(diagramOf(eeg)!.nodes.map((n) => [n.id, n.at]));
  for (const n of fixed.nodes) assert.deepEqual([n.col, n.row], at.get(n.id));
  const cells = new Set(fixed.nodes.map((n) => `${n.col},${n.row}`));
  assert.equal(cells.size, fixed.nodes.length, "no two nodes share a cell");

  // A cycle must not hang the layout.
  const cyc = layoutDiagram({ nodes: [{ id: "a", label: "a" }, { id: "b", label: "b" }], edges: [{ from: "a", to: "b" }, { from: "b", to: "a" }] }, "horizontal");
  assert.equal(cyc.nodes.length, 2);
});

test("NeuroGrasp diagram: each connection is stated by the entry, the inferred one is flagged", () => {
  const d = diagramOf(eeg)!;
  const c = connectionsOf(d, "esp32");
  assert.deepEqual(c.from.map((e) => e.from).sort(), ["classify", "phone"]);
  assert.deepEqual(c.to.map((e) => e.to), ["hand"]);
  const flagged = d.edges.filter((e) => e.review);
  assert.deepEqual(flagged.map((e) => `${e.from}>${e.to}`), ["headset>laptop"]);
  const text = JSON.stringify(eeg.sections);
  assert.match(text, /5-second EDF snippets over TCP/);
  assert.match(text, /UART at 115200 baud/);
});

test("tabs: Overview always, the rest only with content; Problem lives in Overview / Approach", () => {
  assert.deepEqual(sectionsOf(base), ["overview"]);
  assert.deepEqual(sectionsOf({ ...base, technologies: ["TS"] }), ["overview", "specifications"]);
  assert.deepEqual(sectionsOf({ ...base, problem: ["p"] }), ["overview", "approach"], "the Problem text keeps a home");
  assert.deepEqual(sectionsOf(base, { review: true }), ["overview", "architecture", "media"]);
  const s = sectionsOf(eeg);
  assert.deepEqual(s, ["overview", "architecture", "approach", "specifications", "results", "media", "challenges", "resources"]);
});

test("resources: only working links, legacy fields folded in", () => {
  const r = resourcesOf({
    ...base,
    github: "https://github.com/x/y",
    report: "",
    demo: "javascript:alert(1)",
    resources: [
      { kind: "pdf", label: "Spec", href: "/files/spec.pdf" },
      { kind: "reference", label: "dup", href: "https://github.com/x/y" },
      { kind: "video", label: "protocol-relative", href: "//evil.example/v" },
    ],
  });
  assert.deepEqual(r.map((x) => x.href), ["https://github.com/x/y", "/files/spec.pdf"]);
  assert.deepEqual(resourcesOf(eeg).map((x) => x.kind), ["repository"], "the empty report link stays hidden");
});

test("demos: only launchable ones; the NeuroGrasp console is a labelled simulation", () => {
  const p: Project = {
    ...base,
    demos: [
      { id: "a", label: "a", kind: "terminal", simulated: true, command: "ssh neurograsp" },
      { id: "b", label: "b", kind: "terminal", simulated: true, command: "  " },
      { id: "c", label: "c", kind: "app", simulated: true, app: "snake" },
      { id: "d", label: "d", kind: "app", simulated: true, app: "not-an-app" },
      { id: "e", label: "e", kind: "external", simulated: false, href: "http://insecure.example" },
      { id: "f", label: "f", kind: "video", simulated: false, src: "/v.mp4" },
    ],
  };
  assert.deepEqual(demosOf(p).map((d) => d.id), ["a", "c", "f"]);
  const [console] = demosOf(eeg);
  assert.equal(console.command, "ssh neurograsp");
  assert.equal(console.simulated, true);
});

test("previous / next follow the filter and wrap", () => {
  const all = neighbours(projects, "eeg-prosthetic-hand", "all");
  assert.ok(all.prev && all.next);
  assert.notEqual(all.prev.slug, "eeg-prosthetic-hand");
  const hw = neighbours(projects, "eeg-prosthetic-hand", "hardware");
  for (const p of [hw.prev!, hw.next!]) {
    assert.ok(p.category.some((c) => ["digital-design", "verification", "embedded"].includes(c)), p.slug);
  }
  // Not in the current filter: fall back to everything.
  const sw = neighbours(projects, "eeg-prosthetic-hand", "software");
  assert.ok(sw.next);
  assert.ok(projects.every((p) => !p.draft || (all.next!.slug !== p.slug && all.prev!.slug !== p.slug)));
  assert.equal(projectCode(projects, projects[0].slug), "PROJECT_01");
});

test("audit: lists gaps, flags the unverified NeuroGrasp metric", () => {
  const keys = auditProject(eeg).map((a) => a.key);
  assert.ok(keys.includes("metric"));
  assert.ok(keys.includes("diagram-edge"));
  assert.ok(keys.includes("report"));
  assert.ok(!keys.includes("cover"), "cover supplied");
  assert.ok(!keys.includes("repository"));
  assert.ok(!keys.includes("demo"));
  const m = auditProject(eeg).find((a) => a.key === "metric")!.message;
  assert.match(m, /91\.3%/);
  assert.match(m, /91\.8% macro-F1/);
});

test("media viewer: wraps, zoom is bounded, pan is clamped and resets", () => {
  let s = openViewer(3, 2);
  s = viewerReducer(s, { type: "next" });
  assert.equal(s.index, 0);
  s = viewerReducer(s, { type: "prev" });
  assert.equal(s.index, 2);
  for (let i = 0; i < 10; i++) s = viewerReducer(s, { type: "zoomIn" });
  assert.equal(s.zoom, ZOOM.max);
  s = viewerReducer(s, { type: "pan", dx: 10_000, dy: -10_000, w: 100, h: 100 });
  assert.equal(s.x, ((ZOOM.max - 1) * 100) / 2);
  assert.equal(s.y, -((ZOOM.max - 1) * 100) / 2);
  s = viewerReducer(s, { type: "next" });
  assert.deepEqual([s.index, s.zoom, s.x, s.y], [0, 1, 0, 0], "changing item resets zoom");
  assert.equal(viewerReducer(s, { type: "pan", dx: 5, dy: 5, w: 100, h: 100 }), s, "no pan at 1×");
  for (let i = 0; i < 10; i++) s = viewerReducer(s, { type: "zoomOut" });
  assert.equal(s.zoom, ZOOM.min);
  const one = openViewer(1);
  assert.equal(viewerReducer(one, { type: "next" }), one);
  assert.equal(openViewer(2, 9).index, 1);
});

test("demo hand-off: one command, once, and only while fresh", () => {
  queueTerminalCommand("ssh neurograsp", 1000);
  assert.equal(takeTerminalCommand(1500), "ssh neurograsp");
  assert.equal(takeTerminalCommand(1600), null, "taken only once");
  queueTerminalCommand("ssh neurograsp", 1000);
  assert.equal(takeTerminalCommand(1000 + PENDING_MS + 1), null, "stale commands are dropped");
  assert.equal(takeTerminalCommand(), null);
});
