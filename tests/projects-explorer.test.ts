/**
 * Projects Explorer and project windows: dynamic counts, search, combined
 * filters, sorting, saved state, the per-project window lifecycle, the
 * compact architecture view and content integrity (nothing unverified is
 * published as fact).
 * Run: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";

import { projects } from "../src/data/projects.ts";
import { apps, searchApps } from "../src/os/apps.ts";
import { toRecord } from "../src/os/desktop-state.ts";
import {
  accentOf,
  collectionOf,
  counts,
  dateKey,
  DEFAULT_EXPLORER,
  DISCIPLINES,
  disciplinesOf,
  EMPTY_QUERY,
  explore,
  isFiltered,
  parseExplorer,
  primaryDiscipline,
  published,
  sortProjects,
  stats,
  statusOf,
  subtitleOf,
  displayName,
  type ExplorerQuery,
} from "../src/os/project-explorer.ts";
import {
  challengeText,
  collapseGroups,
  diagramOf,
  firstSentence,
  keyDetails,
  metricsFor,
  missingResources,
  neighboursIn,
  publicDiagram,
  resourcesOf,
  sectionsOf,
} from "../src/os/project-model.ts";
import { emptyState, reduce } from "../src/os/window-manager.ts";
import type { Project } from "../src/types/index.ts";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const pub = published(projects);
const eeg = projects.find((p) => p.slug === "eeg-prosthetic-hand")!;
const q = (over: Partial<ExplorerQuery>): ExplorerQuery => ({ ...EMPTY_QUERY, ...over });
const slugs = (list: Project[]) => list.map((p) => p.slug);

test("every count is computed from the data, never hard-coded", () => {
  const c = counts(projects);
  assert.equal(c.collections.all, pub.length);
  assert.equal(c.collections.selected + c.collections.labs + c.collections.experiments, pub.length, "collections partition the inventory");
  assert.equal(c.collections.selected, pub.filter((p) => p.featured).length);
  assert.equal(c.statuses.completed + c.statuses["in-development"] + c.statuses.planned, pub.length);
  assert.equal(c.statuses["in-development"], pub.filter((p) => p.status === "in-development").length);
  const s = Object.fromEntries(stats(projects).map((x) => [x.label, x.value]));
  assert.deepEqual(s, { Total: pub.length, Completed: c.statuses.completed, "In Progress": c.statuses["in-development"], Planned: c.statuses.planned });
  for (const d of DISCIPLINES) assert.equal(c.disciplines[d.id], pub.filter((p) => disciplinesOf(p).includes(d)).length, d.id);
  // The explorer and the sidebar never mention a hard-coded total.
  assert.doesNotMatch(read("src/components/os/apps/projects/ProjectsApp.tsx"), /:\s*1[0-9]\b|Total\s*:\s*\d/);
});

test("drafts never appear; every published entry is kept", () => {
  assert.equal(explore(projects, EMPTY_QUERY, "recent").length, pub.length);
  assert.ok(!explore(projects, EMPTY_QUERY, "name").some((p) => p.draft));
  assert.deepEqual(new Set(slugs(explore(projects, EMPTY_QUERY, "recent"))), new Set(slugs(pub)));
});

test("search: every word must match, case-insensitive, across name, text and stack", () => {
  assert.deepEqual(slugs(explore(projects, q({ search: "neurograsp" }), "recent")), ["eeg-prosthetic-hand"]);
  assert.deepEqual(slugs(explore(projects, q({ search: "NEUROGRASP esp32" }), "recent")), ["eeg-prosthetic-hand"]);
  const uvm = explore(projects, q({ search: "uvm" }), "name");
  assert.ok(uvm.length >= 2 && uvm.every((p) => /uvm/i.test(JSON.stringify(p))));
  assert.deepEqual(explore(projects, q({ search: "kubernetes cluster" }), "recent"), []);
});

test("filters combine: collection AND (any discipline) AND (any status) AND search", () => {
  const hwInProgress = explore(projects, q({ disciplines: ["hardware"], statuses: ["in-development"] }), "name");
  assert.deepEqual(new Set(slugs(hwInProgress)), new Set(["apb-uvm-verification", "riscv-mini-soc"]));
  const aiOrHw = explore(projects, q({ disciplines: ["ai", "hardware"] }), "name");
  const ai = explore(projects, q({ disciplines: ["ai"] }), "name");
  const hw = explore(projects, q({ disciplines: ["hardware"] }), "name");
  assert.equal(aiOrHw.length, new Set([...slugs(ai), ...slugs(hw)]).size, "disciplines are OR within the group");
  const selectedAi = explore(projects, q({ collection: "selected", disciplines: ["ai"] }), "name");
  assert.ok(selectedAi.every((p) => p.featured && disciplinesOf(p).some((d) => d.id === "ai")));
  assert.deepEqual(explore(projects, q({ statuses: ["planned"] }), "name"), [], "no project is planned in the data");
  assert.ok(isFiltered(q({ search: " x " })) && !isFiltered(EMPTY_QUERY));
});

test("collections: selected = featured; labs = coursework or a stated role; experiments = the rest", () => {
  for (const p of pub) {
    const c = collectionOf(p);
    if (p.featured) assert.equal(c, "selected", p.slug);
    else assert.equal(c, p.category.includes("academic") || p.role ? "labs" : "experiments", p.slug);
  }
});

test("sorting: recent (unfinished first, then latest date, undated last), name, status", () => {
  assert.equal(dateKey({ ...eeg, year: "Sep 2025 – Jul 2026" }), 2026 * 12 + 6);
  assert.equal(dateKey({ ...eeg, year: "Aug – Nov 2025" }), 2025 * 12 + 10);
  assert.equal(dateKey({ ...eeg, year: "2025" }), 2025 * 12);
  assert.equal(dateKey({ ...eeg, year: undefined }), -1);
  const recent = sortProjects(pub, "recent");
  const firstDone = recent.findIndex((p) => statusOf(p) !== "in-development");
  assert.ok(recent.slice(0, firstDone).every((p) => statusOf(p) === "in-development"));
  const keys = recent.slice(firstDone).map(dateKey);
  assert.deepEqual(keys, [...keys].sort((a, b) => b - a));
  const names = sortProjects(pub, "name").map(displayName);
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" })));
  const status = sortProjects(pub, "status").map(statusOf);
  assert.ok(status.lastIndexOf("in-development") < status.indexOf("completed"));
});

test("saved explorer state: only known values are accepted", () => {
  assert.deepEqual(parseExplorer(null), DEFAULT_EXPLORER);
  const s = parseExplorer({ query: { collection: "labs", disciplines: ["ai", "x"], statuses: ["planned", 3], search: "a".repeat(500) }, sort: "name", view: "list" });
  assert.equal(s.query.collection, "labs");
  assert.deepEqual(s.query.disciplines, ["ai"]);
  assert.deepEqual(s.query.statuses, ["planned"]);
  assert.equal(s.query.search.length, 120);
  assert.equal(s.sort, "name");
  assert.equal(s.view, "list");
  assert.equal(parseExplorer({ sort: "evil", view: "x" }).sort, "recent");
});

test("disciplines and colours follow the brief", () => {
  const accent = Object.fromEntries(DISCIPLINES.map((d) => [d.id, d.accent]));
  assert.deepEqual(accent, { software: "cyan", networking: "cyan", hardware: "yellow", embedded: "yellow", ai: "purple", systems: "green" });
  assert.equal(primaryDiscipline(eeg)?.id, "ai");
  assert.equal(accentOf(eeg), "purple");
  assert.deepEqual(disciplinesOf(eeg).map((d) => d.label), ["AI & ML", "Embedded"]);
  for (const p of pub) assert.ok(disciplinesOf(p).length, `${p.slug} has a discipline`);
  assert.equal(displayName(eeg), "NeuroGrasp");
  assert.equal(subtitleOf(eeg), "EEG → Prosthetic Hand");
});

test("content integrity: unconfirmed figures and links never reach visitors", () => {
  assert.ok(!metricsFor(eeg, false).some((m) => m.review), "91.3% is hidden until verified");
  assert.ok(metricsFor(eeg, true).some((m) => /91\.3%/.test(m.value)), "review mode still shows it, flagged");
  const pubEdges = publicDiagram(diagramOf(eeg)!).edges;
  assert.ok(!pubEdges.some((e) => e.from === "headset" && e.to === "laptop"), "headset → laptop needs confirmation");
  assert.ok(!resourcesOf(eeg).some((r) => r.kind === "report"), "the missing report stays unavailable");
  assert.deepEqual(missingResources(eeg), ["Project report (file not available)"]);
  assert.equal(statusOf(projects.find((p) => p.slug === "apb-uvm-verification")!), "in-development");
  assert.equal(statusOf(projects.find((p) => p.slug === "riscv-mini-soc")!), "in-development");
  // Classic pages and the terminal's project files apply the same rule.
  assert.match(read("src/components/projects/ProjectCard.tsx"), /metrics\?\.find\(\(m\) => !m\.review\)/);
  assert.match(read("src/components/sections/ProjectDetail.tsx"), /metricsFor\(project, false\)/);
  assert.match(read("src/os/vfs.ts"), /filter\(\(m\) => !m\.review\)/);
});

test("inspector content comes from the entry's own text", () => {
  const { diagram, ...rest } = eeg;
  const own = JSON.stringify({ ...rest, nodes: diagram!.nodes.map((n) => ({ ...n, tech: undefined, config: undefined, details: undefined })) });
  for (const n of diagram!.nodes) {
    for (const v of [...(n.config ?? []).map((c) => c.value), ...(n.details ?? []), ...(n.tech ?? [])]) {
      for (const num of v.match(/\d+(\.\d+)?/g) ?? []) assert.ok(own.includes(num), `${n.id}: "${num}" in "${v}" is not stated elsewhere`);
    }
    for (const t of n.tech ?? []) assert.ok(own.includes(t.split(" ")[0]), `${n.id}: ${t}`);
  }
  assert.deepEqual(
    keyDetails(eeg).map((s) => s.label),
    ["EEG channels", "Sampling rate", "Gestures", "Classification latency", "Stimulus to movement"],
  );
});

test("compact architecture: a group becomes one node; no connection is invented", () => {
  const full = diagramOf(eeg)!;
  const c = collapseGroups(full);
  assert.ok(c.nodes.some((n) => n.id === "pi" && n.label === "Raspberry Pi 5"));
  assert.ok(!c.nodes.some((n) => ["pre", "features", "classify"].includes(n.id)));
  const member = new Map(full.nodes.map((n) => [n.id, n.group ?? n.id]));
  const allowed = new Set(full.edges.map((e) => `${member.get(e.from)}>${member.get(e.to)}`));
  for (const e of c.edges) assert.ok(allowed.has(`${e.from}>${e.to}`), `${e.from}>${e.to}`);
  const at = new Map(c.nodes.map((n) => [n.id, n.at!]));
  assert.equal(at.get("phone")![0], at.get("esp32")![0], "the phone sits beside the controller it configures");
  assert.ok(at.get("headset")![0] < at.get("laptop")![0] && at.get("laptop")![0] < at.get("pi")![0] && at.get("pi")![0] < at.get("esp32")![0]);
  assert.equal(collapseGroups({ nodes: full.nodes.slice(0, 2), edges: [] }).nodes.length, 2, "no groups: unchanged");
});

test("challenges and overview text helpers keep the content", () => {
  assert.equal(challengeText("x"), "x");
  assert.equal(challengeText({ problem: "P.", decision: "D.", outcome: "O." }), "P. D. O.");
  assert.equal(firstSentence("Drift dominated. Then more."), "Drift dominated.");
  assert.ok(sectionsOf({ ...eeg, challenges: [{ problem: "p", decision: "d" }] }).includes("challenges"));
});

test("previous / next follow the explorer's order, wrap, and fall back to the data order", () => {
  const order = ["topcar", "eeg-prosthetic-hand", "micromouse"];
  const n = neighboursIn(projects, order, "eeg-prosthetic-hand");
  assert.equal(n.prev?.slug, "topcar");
  assert.equal(n.next?.slug, "micromouse");
  assert.equal(neighboursIn(projects, order, "topcar").prev?.slug, "micromouse");
  const fallback = neighboursIn(projects, ["spendly"], "eeg-prosthetic-hand");
  assert.equal(fallback.next?.slug, pub[1].slug);
});

test("project windows: one per project, several at once, explorer underneath", () => {
  const vp = { w: 1440, h: 900 };
  const open = (app: "projects" | "project", arg?: string) =>
    ({ type: "open", app, title: app, size: apps[app].size, vp, singleton: apps[app].singleton, perArg: apps[app].perArg, arg }) as const;
  let s = reduce(emptyState, open("projects"));
  s = reduce(s, open("project", "eeg-prosthetic-hand"));
  s = reduce(s, open("project", "topcar"));
  assert.equal(s.windows.filter((w) => w.app === "project").length, 2, "multiple project windows");
  const z = s.windows.find((w) => w.arg === "eeg-prosthetic-hand")!.z;
  s = reduce(s, open("project", "eeg-prosthetic-hand"));
  assert.equal(s.windows.filter((w) => w.app === "project").length, 2, "re-opening focuses the same window");
  const eegWin = s.windows.find((w) => w.arg === "eeg-prosthetic-hand")!;
  assert.ok(eegWin.z > z && s.focused === eegWin.id);
  assert.equal(s.windows.filter((w) => w.app === "projects").length, 1);
  assert.ok(s.windows.find((w) => w.app === "projects")!.z < eegWin.z, "the explorer stays behind");
  // Project windows are saved with the desktop (state persistence).
  const saved = toRecord(s, {}) as { windows: { app: string; arg?: string }[] };
  assert.deepEqual(saved.windows.filter((w) => w.app === "project").map((w) => w.arg).sort(), ["eeg-prosthetic-hand", "topcar"]);
});

test("registry: the project window is hidden, per project, and the explorer fills the desktop", () => {
  assert.equal(apps.project.hidden, true);
  assert.equal(apps.project.perArg, true);
  assert.equal(apps.project.singleton, false);
  assert.ok(!searchApps("").some((a) => a.id === "project"));
  assert.ok(apps.projects.fill && apps.projects.fill.w >= 0.8);
});

test("assets: covers stay a data change, and no placeholder file ships", () => {
  // Every referenced cover file exists, and every cover file is referenced.
  for (const p of pub) if (p.cover) assert.ok(existsSync(new URL(`../public${p.cover.src}`, import.meta.url)), p.cover.src);
  const dir = new URL("../public/projects/", import.meta.url);
  for (const slug of readdirSync(dir)) {
    const files = readdirSync(new URL(`${slug}/`, dir));
    assert.ok(files.length, `${slug}: empty folder`);
    assert.ok(pub.some((p) => p.slug === slug && p.cover?.src === `/projects/${slug}/cover.webp`), `${slug}: unreferenced cover`);
  }
  assert.match(read("src/components/os/apps/projects/ProjectCover.tsx"), /cover: \{ src: "\/projects\/<slug>\/cover\.webp"/);
});

test("demonstrations stay functional and labelled as simulations", () => {
  const src = read("src/components/os/apps/projects/project-sections.tsx");
  assert.match(src, /queueTerminalCommand\(d\.command\)/);
  assert.match(src, /Browser simulation · no hardware/);
  assert.match(read("src/components/os/apps/projects/Demos.tsx"), /Simulation · no hardware connection/);
});
