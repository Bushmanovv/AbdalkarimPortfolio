/**
 * About Me: engineering map data (honesty rules), map geometry and keyboard
 * order, the detail window's placement and singleton behaviour, the crane
 * geometry and the About window size.
 * Run: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { CRANE_PATHS, CRANE_VIEWBOX } from "../src/data/brand.ts";
import { education } from "../src/data/education.ts";
import {
  CENTER_BOX,
  SLOT_BOX,
  SLOT_ORDER,
  connector,
  disciplineById,
  disciplines,
  languageSegments,
  nextDiscipline,
  visibleItems,
  type Evidence,
} from "../src/data/engineering.ts";
import { experience } from "../src/data/experience.ts";
import { projects } from "../src/data/projects.ts";
import { skillGroups } from "../src/data/skills.ts";
import { apps, searchApps } from "../src/os/apps.ts";
import { emptyState, fillRect, placeNear, reduce, usableArea } from "../src/os/window-manager.ts";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const published = new Set(projects.filter((p) => !p.draft).map((p) => p.slug));
const skills = new Set(skillGroups.flatMap((g) => g.items));
const companies = new Set(experience.map((e) => e.company));
const courses = new Set(education.coursework);

function exists(e: Evidence): boolean {
  switch (e.kind) {
    case "project":
      return published.has(e.slug);
    case "experience":
      return companies.has(e.company);
    case "coursework":
      return courses.has(e.course);
    case "skill":
      return skills.has(e.item);
  }
}

test("six disciplines, one per slot, with the specified accents", () => {
  assert.equal(disciplines.length, 6);
  assert.deepEqual(
    Object.fromEntries(disciplines.map((d) => [d.slot, [d.name, d.accent]])),
    {
      top: ["Infrastructure & Systems", "green"],
      "upper-right": ["Networks & Security", "cyan"],
      "lower-right": ["Software Engineering", "cyan"],
      bottom: ["AI & ML", "purple"],
      "lower-left": ["Embedded Systems", "yellow"],
      "upper-left": ["Hardware & RTL", "yellow"],
    },
  );
  assert.equal(new Set(disciplines.map((d) => d.id)).size, 6);
  for (const d of disciplines) {
    assert.match(d.path, /^~\/about\/[a-z]+$/);
    assert.match(d.file, /^[a-z]+\.conf$/);
    assert.ok(d.description.length > 10);
  }
});

test("every piece of evidence points at real portfolio data", () => {
  for (const d of disciplines) {
    for (const item of [...d.knowledge, ...d.tools]) {
      for (const e of item.evidence ?? []) assert.ok(exists(e), `${d.id} / ${item.label}: missing ${JSON.stringify(e)}`);
    }
  }
});

test("a status is shown only with evidence: applied needs a project or job, studied needs coursework or a project", () => {
  for (const d of disciplines) {
    for (const k of d.knowledge) {
      if (!k.status) continue;
      const kinds = new Set((k.evidence ?? []).map((e) => e.kind));
      if (k.status === "applied") assert.ok(kinds.has("project") || kinds.has("experience"), `${k.label}: applied without a project/job`);
      if (k.status === "studied") assert.ok(kinds.has("coursework") || kinds.has("project"), `${k.label}: studied without coursework`);
      assert.ok(!k.review, `${k.label}: a status on an unverified item`);
    }
  }
});

test("visitors never see unverified items; everything visible has evidence or came from the brief", () => {
  for (const d of disciplines) {
    for (const k of visibleItems(d.knowledge, false)) assert.ok(k.evidence?.length || k.source === "brief", k.label);
    for (const t of visibleItems(d.tools, false)) assert.ok(t.evidence?.length, `${d.id} tool ${t.label} has no evidence`);
    for (const r of visibleItems(d.related, false)) assert.notEqual(r.kind, "missing");
    assert.equal(visibleItems(d.tools, true).length, d.tools.length);
  }
  const net = disciplineById("networks")!;
  // Topics named in the brief without evidence: visible, but never with a status.
  for (const k of net.knowledge.filter((k) => k.flag)) assert.ok(!k.status && k.source === "brief", k.label);
  assert.equal(visibleItems(net.knowledge, false).length, 5);
  assert.deepEqual(visibleItems(net.tools, false).map((t) => t.label), ["Linux"]);
  assert.ok(visibleItems(net.tools, true).some((t) => t.label === "Wireshark"));
});

test("related entries resolve to existing destinations", () => {
  for (const d of disciplines) {
    for (const r of d.related) {
      if (r.kind === "project") assert.ok(published.has(r.slug), `${d.id}: ${r.slug}`);
      if (r.kind === "app") assert.ok(apps[r.app], `${d.id}: app ${r.app}`);
      if (r.kind === "missing") assert.ok(r.review);
    }
  }
});

test("language levels from profile.ts all map to a segment count", () => {
  const src = read("src/data/profile.ts");
  const levels = [...src.matchAll(/language: "([^"]+)", level: "([^"]+)"/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(levels, [
    ["Arabic", "Native"],
    ["Russian", "Bilingual"],
    ["English", "C1"],
    ["German", "C1"],
    ["Ukrainian", "A2"],
    ["Hebrew", "A1"],
  ]);
  const counts = levels.map(([, l]) => languageSegments(l));
  assert.deepEqual(counts, [15, 12, 11, 11, 4, 2]);
});

test("map: connectors run edge to edge, outside both boxes", () => {
  for (const slot of SLOT_ORDER) {
    const box = SLOT_BOX[slot];
    const c = connector(CENTER_BOX, box);
    const onEdge = (b: typeof box, x: number, y: number) =>
      Math.abs(Math.abs(x - b.cx) - b.w / 2) < 0.01 || Math.abs(Math.abs(y - b.cy) - b.h / 2) < 0.01;
    assert.ok(onEdge(CENTER_BOX, c.x1, c.y1), `${slot}: start not on the centre edge`);
    assert.ok(onEdge(box, c.x2, c.y2), `${slot}: end not on the node edge`);
    assert.ok(Math.hypot(c.x2 - c.x1, c.y2 - c.y1) > 8, `${slot}: connector too short`);
  }
  // No two nodes overlap.
  const boxes = [CENTER_BOX, ...SLOT_ORDER.map((s) => SLOT_BOX[s])];
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      const apart = Math.abs(a.cx - b.cx) >= (a.w + b.w) / 2 || Math.abs(a.cy - b.cy) >= (a.h + b.h) / 2;
      assert.ok(apart, `nodes ${i} and ${j} overlap`);
    }
});

test("map keyboard: arrows walk the ring clockwise and back, visiting all six", () => {
  let id = disciplines[0].id;
  const seen = new Set([id]);
  for (let i = 0; i < 5; i++) seen.add((id = nextDiscipline(id, 1)));
  assert.equal(seen.size, 6);
  assert.equal(nextDiscipline(id, 1), "infrastructure");
  assert.equal(nextDiscipline("infrastructure", -1), "hardware");
  assert.equal(nextDiscipline("infrastructure", 1), "networks");
});

test("About Me opens at 86 % × 88 % of the desktop, clear of the icon columns", () => {
  const vp = { w: 1440, h: 900 };
  const r = fillRect(apps.about.fill!, vp);
  const a = usableArea(vp);
  assert.equal(r.w, Math.round(a.w * 0.86));
  assert.equal(r.h, Math.round(a.h * 0.88));
  assert.ok(r.x >= 180, `x ${r.x} would cover the second icon column`);
  assert.ok(r.x + r.w <= vp.w);
  assert.ok(r.y > a.y && r.y + r.h < a.y + a.h);
});

test("detail window: beside the node when it fits, else the other side, else centred", () => {
  const vp = { w: 1440, h: 900 };
  const within = { x: 190, y: 100, w: 1220, h: 680 };
  const size = { w: 460, h: 500 };
  const right = placeNear({ x: 680, y: 480, w: 106, h: 44 }, within, size, vp, 14);
  assert.equal(right.x, 680 + 106 + 14);
  const left = placeNear({ x: 1100, y: 480, w: 106, h: 44 }, within, size, vp, 14);
  assert.equal(left.x, 1100 - 14 - 460);
  const narrow = { x: 100, y: 100, w: 600, h: 680 };
  const centred = placeNear({ x: 300, y: 480, w: 106, h: 44 }, narrow, size, vp, 14);
  assert.equal(centred.x, 100 + 70);
  for (const r of [right, left, centred]) assert.ok(r.y >= within.y && r.y + r.h <= within.y + within.h);
});

test("detail window is a singleton: a new selection re-targets and moves it", () => {
  const vp = { w: 1440, h: 900 };
  const open = (arg: string, x: number) =>
    ({ type: "open", app: "engineering", title: arg, size: apps.engineering.size, vp, singleton: true, arg, rect: { x, y: 200, w: 460, h: 500 } }) as const;
  let s = reduce(emptyState, open("networks", 800));
  s = reduce(s, open("hardware", 540));
  const wins = s.windows.filter((w) => w.app === "engineering");
  assert.equal(wins.length, 1);
  assert.equal(wins[0].arg, "hardware");
  assert.equal(wins[0].rect.x, 540);
});

test("the detail window is not listed in the launcher", () => {
  assert.ok(!searchApps("").some((a) => a.id === "engineering"));
  assert.ok(searchApps("about").some((a) => a.id === "about"));
});

test("crane paths are the approved vector master's, verbatim", () => {
  const svg = read("public/brand/orizuru-crane.svg");
  assert.ok(svg.includes(`viewBox="${CRANE_VIEWBOX}"`));
  assert.deepEqual([...svg.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]), [...CRANE_PATHS]);
});

test("About Me source: no portrait, exact copy, all footer destinations", () => {
  const src = read("src/components/os/apps/about/AboutApp.tsx");
  assert.ok(!src.includes("karim-terminal"));
  for (const id of ["experience", "projects", "resume", "contact"]) assert.ok(src.includes(`open("${id}")`), id);
  const data = read("src/data/engineering.ts");
  assert.ok(
    data.includes(
      "I'm a computer engineer interested in how systems work, from the hardware they run on to the infrastructure that connects them. I enjoy experimenting, building things from scratch, and solving problems that cross traditional engineering boundaries.",
    ),
  );
});
