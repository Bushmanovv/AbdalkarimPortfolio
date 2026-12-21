import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { academicDisciplines, academicDocuments, certifications, education, training } from "../src/data/education.ts";
import { projects } from "../src/data/projects.ts";
import { apps } from "../src/os/apps.ts";
import { EPHEMERAL_APPS } from "../src/os/desktop-state.ts";
import {
  academicArg,
  DEFAULT_OPEN,
  educationTree,
  parseAcademicArg,
  pathEnds,
  pinEnd,
  portraitBoard,
  PULSE,
  pulseDelay,
  treeKey,
  visibleRows,
  wideBoard,
  pathLength,
  type BoardLayout,
  type TreeNode,
} from "../src/os/education-model.ts";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

const tree = educationTree({
  disciplines: academicDisciplines,
  certifications,
  training,
  documents: academicDocuments,
  graduationProject: { slug: "eeg-prosthetic-hand", dir: "neurograsp" },
});

test("disciplines: four modules in the approved colours and positions", () => {
  assert.deepEqual(
    academicDisciplines.map((d) => [d.id, d.accent]),
    [
      ["systems", "green"],
      ["software", "cyan"],
      ["hardware", "yellow"],
      ["ai", "purple"],
    ],
  );
  const css = read("src/app/globals.css");
  for (const [name, hex] of [["green", "#39ff88"], ["cyan", "#58d6ff"], ["yellow", "#ffd866"], ["purple", "#c792ea"]]) assert.ok(css.includes(`--color-term-${name}: ${hex}`));
  const b = wideBoard();
  assert.ok(b.modules.systems.x < b.cpu.x && b.modules.systems.y < b.modules.hardware.y, "systems top left");
  assert.ok(b.modules.software.x > b.cpu.x && b.modules.software.y < b.modules.ai.y, "software top right");
  assert.ok(b.modules.hardware.x < b.cpu.x, "hardware bottom left");
  assert.ok(b.modules.ai.x > b.cpu.x, "ai bottom right");
});

test("coursework: every résumé course appears; the rest is flagged for review", () => {
  const grouped = academicDisciplines.flatMap((d) => d.courses);
  const alias: Record<string, string> = { Algorithms: "Data Structures & Algorithms", "Embedded Systems": "Embedded & Real-Time Systems" };
  for (const c of education.coursework) assert.ok(grouped.some((g) => g.name === (alias[c] ?? c)), c);
  for (const g of grouped) {
    if (education.coursework.includes(g.name)) assert.equal(g.review, undefined, g.name);
    else assert.ok(g.review, `${g.name} needs a review note`);
  }
  assert.equal(new Set(grouped.map((g) => g.name)).size, grouped.length, "no course listed twice");
  // The flat résumé list is untouched (terminal, ~/education.md, engineering map).
  assert.equal(education.coursework.length, 7);
  assert.deepEqual(education.courseworkGroups?.map((g) => g.items.length), [4, 6, 4, 3]);
});

test("related projects exist and are published; the graduation project is NeuroGrasp", () => {
  for (const d of academicDisciplines)
    for (const slug of d.projects) assert.ok(projects.some((p) => p.slug === slug && !p.draft), `${d.id}: ${slug}`);
  const grad = projects.filter((p) => !p.draft && /^graduation project/i.test(p.role ?? ""));
  assert.deepEqual(grad.map((p) => p.slug), ["eeg-prosthetic-hand"]);
  assert.ok(grad[0].cover?.src.endsWith("cover.webp"));
});

test("certifications and training: nothing invented", () => {
  assert.deepEqual(certifications.map((c) => c.id), ["udacity-ai-tensorflow", "udacity-data-analysis", "gsg-data-science"]);
  for (const c of certifications) {
    assert.ok(!c.credentialUrl, `${c.id}: no verification link yet`);
    assert.equal(c.completed, undefined, `${c.id}: no unverified date`);
    assert.equal(c.logo, undefined);
    assert.equal(c.preview, undefined);
  }
  assert.deepEqual(training.map((t) => t.label), ["GGateway — Data Science & ML", "CCNA — Networking", "IBS — AI/DS Bootcamp"]);
  assert.ok(!training.some((t) => /PMP|Project Management/.test(`${t.label} ${t.title} ${t.area}`)), "PMP replaced by the IBS bootcamp");
  // Only the supplied figure: IBS is halfway; the others show activity, not a percentage.
  assert.deepEqual(training.map((t) => t.progress?.fraction ?? null), [null, null, 0.5]);
  for (const t of training) assert.ok(t.review, `${t.id}: status to confirm`);
  const app = read("src/components/os/apps/education/EducationApp.tsx");
  assert.ok(app.includes('aria-label="In progress"'), "activity indicator, not a percentage");
});

test("documents: honest unavailable states only", () => {
  assert.deepEqual(academicDocuments.map((d) => d.file), ["degree.pdf"]);
  for (const d of academicDocuments) {
    assert.equal(d.src, undefined, "no private document is published");
    assert.ok(d.unavailable);
  }
  assert.equal(education.logo, undefined, "no university logo until supplied");
});

test("navigator: the reference tree, default expansion and actions", () => {
  const names = (ns: TreeNode[]) => ns.map((n) => n.name);
  assert.deepEqual(names(tree), ["overview", "birzeit-university/", "certifications/", "training/", "notes/"]);
  const uni = tree[1];
  assert.deepEqual(names(uni.children!), ["degree.pdf", "coursework/", "graduation-project/"]);
  assert.deepEqual(names(uni.children![1].children!), ["systems/", "networking/", "hardware/", "ai-ml/"]);
  assert.deepEqual(names(uni.children![2].children!), ["neurograsp/"]);
  assert.deepEqual(uni.children![2].children![0].action, { type: "project", slug: "eeg-prosthetic-hand" });
  assert.ok(uni.children![0].unavailable, "degree.pdf is marked unavailable");
  assert.deepEqual(tree[4].children, [], "notes/ is empty");

  const rows = visibleRows(tree, new Set(DEFAULT_OPEN));
  assert.deepEqual(
    rows.map((r) => r.node.name),
    ["overview", "birzeit-university/", "degree.pdf", "coursework/", "systems/", "networking/", "hardware/", "ai-ml/", "graduation-project/", "neurograsp/", "certifications/", "training/", "notes/"],
  );
  // Every popup action names an argument the popup understands.
  const walk = (ns: TreeNode[]): TreeNode[] => ns.flatMap((n) => [n, ...walk(n.children ?? [])]);
  for (const n of walk(tree)) if (n.action.type === "popup") assert.ok(parseAcademicArg(n.action.arg), `${n.id}: ${n.action.arg}`);
});

test("navigator keyboard: arrows, expand and collapse, parent", () => {
  const open = new Set(DEFAULT_OPEN);
  const rows = visibleRows(tree, open);
  assert.deepEqual(treeKey(rows, open, "overview", "ArrowDown"), { focus: "university" });
  assert.deepEqual(treeKey(rows, open, "overview", "ArrowUp"), { focus: "overview" });
  assert.deepEqual(treeKey(rows, open, "overview", "End"), { focus: "notes" });
  assert.deepEqual(treeKey(rows, open, "university", "ArrowLeft"), { focus: "university", toggle: "university" });
  assert.deepEqual(treeKey(rows, open, "coursework", "ArrowRight"), { focus: "discipline-systems" });
  assert.deepEqual(treeKey(rows, open, "certifications", "ArrowRight"), { focus: "certifications", toggle: "certifications" });
  assert.deepEqual(treeKey(rows, open, "doc-degree", "ArrowLeft"), { focus: "university" });
  assert.equal(treeKey(rows, open, "overview", "x"), null);
});

test("popup arguments round-trip and reject anything else", () => {
  for (const arg of ["university", "discipline:ai", "cert:gsg-data-science", "training:ccna", "doc:degree", "dir:notes"]) assert.equal(academicArg(parseAcademicArg(arg)!), arg);
  for (const bad of ["", "dir:etc", "cert:../x", "javascript:alert(1)", "discipline:"]) assert.equal(parseAcademicArg(bad), null, bad);
});

function checkBoard(b: BoardLayout, name: string) {
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x <= b.vb.w && y <= b.vb.h;
  const overlap = (p: { x: number; y: number; w: number; h: number }, q: typeof p) => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;
  const boxes = [b.cpu, ...Object.values(b.modules), b.bar];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) assert.ok(!overlap(boxes[i], boxes[j]), `${name}: boxes ${i} and ${j} overlap`);
  for (const d of academicDisciplines) {
    const pulses = b.traces[d.id].filter((t) => t.pulse);
    assert.equal(pulses.length, 1, `${name}/${d.id}: one pulse route`);
    for (const t of b.traces[d.id]) {
      const { start, end } = pathEnds(t.d);
      assert.ok(inside(start.x, start.y) && inside(end.x, end.y), `${name}/${d.id}: trace inside the board`);
      // Starts at its CPU pin's outer end…
      const p = pinEnd(b.pins[t.pin!]);
      assert.deepEqual(start, p, `${name}/${d.id}: starts at its pin`);
      // …and ends on the module's frame.
      const m = b.modules[d.id];
      const onX = Math.abs(end.x - m.x) < 0.5 || Math.abs(end.x - (m.x + m.w)) < 0.5;
      const onY = Math.abs(end.y - m.y) < 0.5 || Math.abs(end.y - (m.y + m.h)) < 0.5;
      const within = end.x >= m.x - 0.5 && end.x <= m.x + m.w + 0.5 && end.y >= m.y - 0.5 && end.y <= m.y + m.h + 0.5;
      assert.ok(within && (onX || onY), `${name}/${d.id}: ends on the module edge (${end.x},${end.y})`);
    }
  }
}

test("motherboard geometry: pulses run from a CPU pin to their module, nothing overlaps", () => {
  checkBoard(wideBoard(), "wide");
  checkBoard(portraitBoard(), "portrait");
});

test("pathLength measures straight and 45° segments", () => {
  assert.equal(pathLength("M0 0H10V10"), 20);
  assert.equal(pathLength("M0 0L3 4"), 5);
  for (const b of [wideBoard(), portraitBoard()]) for (const d of academicDisciplines) assert.ok(pathLength(b.traces[d.id].find((t) => t.pulse)!.d) > 60);
});

test("pulse timing: staggered, 1–2 s travel, 6–8 s cycle; paused and reduced-motion rules", () => {
  assert.ok(PULSE.cycle >= 6 && PULSE.cycle <= 8);
  assert.ok(PULSE.travel >= 1 && PULSE.travel <= 2);
  assert.deepEqual(academicDisciplines.map((d) => pulseDelay(d.id)), [0, 2, 4, 6]);
  const css = read("src/app/globals.css");
  assert.match(css, /\.edu-board\[data-paused\] \*\s*\{\s*animation-play-state: paused !important;/);
  // The reduced-motion block that follows the .edu-* rules (later apps add their own).
  const rm = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)", css.indexOf("@keyframes edu-pulse")));
  assert.match(rm, /\.edu-pulse, \.edu-pin, \.edu-arrive \{ animation: none; opacity: 0; \}/);
  // The keyframe that carries the pulse completes its travel at travel / cycle.
  const m = /@keyframes edu-pulse \{[\s\S]*?18\.75% \{ stroke-dashoffset: calc\(-1 \* var\(--len\)\)/.exec(css);
  assert.ok(m, "travel ends at 18.75 % of the cycle");
  assert.equal(PULSE.travel / PULSE.cycle, 0.1875);
  const app = read("src/components/os/apps/education/EducationApp.tsx");
  assert.ok(app.includes("paused={!win.visible || pageHidden}"), "paused when minimised, on another workspace or hidden");
});

test("registry: the academic popup is hidden, singleton and not restored", () => {
  assert.equal(apps.academic.hidden, true);
  assert.equal(apps.academic.singleton, true);
  assert.ok(EPHEMERAL_APPS.has("academic"));
  const loaders = read("src/components/os/app-components.tsx");
  assert.ok(loaders.includes('education: () => import("./apps/education/EducationApp")'));
  assert.ok(loaders.includes('academic: () => import("./apps/education/AcademicDetail")'));
});
