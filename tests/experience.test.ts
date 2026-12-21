import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

import { experience } from "../src/data/experience.ts";
import { projects } from "../src/data/projects.ts";
import { careerOrder, defaultId, initials, recordLabel, relatedProjects, resourcesOf, selectedId, startKey } from "../src/os/experience-model.ts";

const ACCENT_HEX = { green: "#39ff88", cyan: "#58d6ff", yellow: "#ffd866", purple: "#c792ea" };

test("five records, most recent start first, in the approved order", () => {
  assert.equal(experience.length, 5);
  assert.deepEqual(
    careerOrder(experience).map((e) => e.company),
    ["Bank of Palestine", "Progineer Technologies", "Orion VLSI Technologies", "Self-Employed", "Bilsan Business Solutions"],
  );
  assert.equal(recordLabel(experience.length), "5 records");
  assert.equal(recordLabel(1), "1 record");
});

test("ordering is by start date and stable on ties", () => {
  const list = [
    { id: "a", start: "2023" },
    { id: "b", start: "2025-10" },
    { id: "c", start: "2025-10" },
    { id: "d", start: "2026-01" },
    { id: "e", start: "bad" },
  ];
  assert.deepEqual(careerOrder(list).map((e) => e.id), ["d", "b", "c", "a", "e"]);
  assert.ok(startKey({ start: "2025-10" }) > startKey({ start: "2025" }));
});

test("ids are unique and start years agree with the period", () => {
  assert.equal(new Set(experience.map((e) => e.id)).size, experience.length);
  for (const e of experience) {
    assert.equal(e.start.slice(0, 4), e.startYear, e.id);
    const first = /\d{4}/.exec(e.period)?.[0];
    assert.equal(first, e.startYear, `${e.id}: period ${e.period}`);
    assert.equal(!!e.current, /Present/.test(e.period), `${e.id}: current vs period`);
  }
});

test("default and remembered selection", () => {
  assert.equal(defaultId(experience), "bank-of-palestine");
  assert.equal(selectedId(experience, null), "bank-of-palestine");
  assert.equal(selectedId(experience, "orion-vlsi-technologies"), "orion-vlsi-technologies");
  assert.equal(selectedId(experience, "gone"), "bank-of-palestine");
  assert.equal(selectedId(experience, 42), "bank-of-palestine");
});

test("discipline colours follow the brief", () => {
  const accent = Object.fromEntries(experience.map((e) => [e.id, e.discipline.accent]));
  assert.deepEqual(accent, {
    "bank-of-palestine": "green",
    "progineer-technologies": "cyan",
    "orion-vlsi-technologies": "yellow",
    "self-employed": "cyan",
    "bilsan-business-solutions": "cyan",
  });
  const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
  for (const [name, hex] of Object.entries(ACCENT_HEX)) assert.ok(css.includes(`--color-term-${name}: ${hex}`), name);
});

test("logo placeholders: initials, code glyph for freelance, no logo files claimed", () => {
  assert.deepEqual(
    careerOrder(experience).map(initials),
    ["BP", "PT", "OV", null, "BB"],
  );
  // Logos supplied for four companies; each referenced file exists, the
  // freelance position has none.
  for (const e of experience) {
    if (e.id === "self-employed") assert.equal(e.logo, undefined);
    else {
      assert.match(e.logo ?? "", /^\/experience\/[a-z-]+-logo\.webp$/, e.id);
      assert.ok(existsSync(new URL(`../public${e.logo}`, import.meta.url)), String(e.logo));
      assert.match(e.logoBackground ?? "", /^#[0-9a-f]{6}$/, e.id);
    }
  }
});

test("related projects exist, are public, and only where the brief names them", () => {
  const related = Object.fromEntries(experience.map((e) => [e.id, relatedProjects(e, projects).map((p) => p.slug)]));
  assert.deepEqual(related, {
    "bank-of-palestine": [],
    "progineer-technologies": ["progineer-email-alert"],
    "orion-vlsi-technologies": ["dv-project"],
    "self-employed": [],
    "bilsan-business-solutions": [],
  });
  for (const e of experience) assert.equal(relatedProjects(e, projects).length, (e.projects ?? []).length, `${e.id}: unknown slug`);
  assert.deepEqual(relatedProjects({ projects: ["nope"] }, projects), []);
});

test("resources: none invented; unsafe links filtered", () => {
  for (const e of experience) assert.deepEqual(resourcesOf(e), [], e.id);
  const r = resourcesOf({
    resources: [
      { label: "ok", href: "https://example.org/cert.pdf", kind: "documentation" },
      { label: "site", href: "/experience/letter.pdf", kind: "documentation" },
      { label: "bad", href: "javascript:alert(1)", kind: "documentation" },
      { label: "proto", href: "//evil", kind: "documentation" },
    ],
  });
  assert.deepEqual(r.map((x) => x.label), ["ok", "site"]);
});

test("Bank of Palestine: supplied wording only, nothing beyond it", () => {
  const bop = experience.find((e) => e.id === "bank-of-palestine")!;
  assert.equal(bop.role, "Change & Release Officer");
  assert.equal(bop.period, "Oct 2026 – Present");
  assert.equal(bop.employmentType, "Full-time");
  assert.equal(bop.highlights.length, 6);
  assert.deepEqual(bop.technologies, []);
  assert.deepEqual(bop.competencies, ["IT Governance", "Change Management", "Release Management", "IT Operations", "CAB Coordination", "UAT", "Production Readiness"]);
  // The private review note is not shown publicly; check everything else.
  const text = JSON.stringify({ ...bop, review: undefined }).toLowerCase();
  for (const banned of ["devops", "ci/cd", "firewall", "cybersecurity", "kubernetes", "jenkins", "customer", "server"]) assert.ok(!text.includes(banned), banned);
});

test("existing records keep every verified technology and competency", () => {
  const before: Record<string, string[]> = {
    "Progineer Technologies": ["Python", "Flask", "React", "Vite", "SQLite", "REST API", "WebSockets", "IMAP", "Automation"],
    "Orion VLSI Technologies": ["SystemVerilog", "UVM", "RTL", "Assertions", "Functional Coverage", "Code Coverage", "Verification"],
    "Self-Employed": ["Software Development", "Automation", "APIs", "AI Integration", "Databases", "Web Applications"],
    "Bilsan Business Solutions": ["HTML", "CSS", "JavaScript", "Responsive Design", "QA"],
  };
  for (const [company, tags] of Object.entries(before)) {
    const e = experience.find((x) => x.company === company)!;
    assert.deepEqual([...e.technologies, ...(e.competencies ?? [])].sort(), [...tags].sort(), company);
  }
});

test("the desktop app is the Career Explorer, wired to the window manager", () => {
  const loaders = readFileSync(new URL("../src/components/os/app-components.tsx", import.meta.url), "utf8");
  assert.ok(loaders.includes('experience: () => import("./apps/experience/ExperienceApp")'));
  const app = readFileSync(new URL("../src/components/os/apps/experience/ExperienceApp.tsx", import.meta.url), "utf8");
  assert.ok(app.includes('launch("project"'), "related projects open project windows");
  assert.ok(!/91\.3|Bank of Palestine/.test(app), "no content hard-coded in the component");
});
