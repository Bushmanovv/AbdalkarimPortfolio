import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { academicDisciplines, certifications, training } from "../src/data/education.ts";
import { experience } from "../src/data/experience.ts";
import { projects } from "../src/data/projects.ts";
import { skillById, skillGroups, skills } from "../src/data/skills.ts";
import { apps } from "../src/os/apps.ts";
import { treeKey, visibleRows } from "../src/os/education-model.ts";
import {
  DEFAULT_SKILLS_STATE,
  disciplineInfo,
  evidenceOf,
  featured,
  filterSkills,
  gridKey,
  linksOf,
  mapLayout,
  matchesQuery,
  navFor,
  parseSkillsState,
  relatedOf,
  shortApplications,
  SKILL_DISCIPLINES,
  SKILLS_DEFAULT_OPEN,
  skillPath,
  skillsTree,
  sortSkills,
  STACK_LAYERS,
  type SkillContext,
  type SkillNode,
} from "../src/os/skills-model.ts";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

const ctx: SkillContext = {
  projects,
  experience,
  courses: academicDisciplines.flatMap((d) => d.courses.map((c) => ({ name: c.name, discipline: d.id }))),
  certifications,
  training,
};
const links = (id: string) => linksOf(skillById(id)!, ctx);
const evidence = (id: string) => evidenceOf(links(id));
const visible = skills.filter((s) => !s.reviewOnly);

test("one authoritative record per id; every reference resolves", () => {
  const ids = skills.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length, "duplicate ids");
  const names = skills.map((s) => s.name.toLowerCase());
  assert.equal(new Set(names).size, names.length, "duplicate names");
  const slugs = new Set(projects.filter((p) => !p.draft).map((p) => p.slug));
  const roles = new Set(experience.map((e) => e.id));
  const courseNames = new Set(ctx.courses.map((c) => c.name));
  for (const s of skills) {
    for (const r of s.related ?? []) assert.ok(skillById(r), `${s.id}: related ${r}`);
    for (const p of s.projects ?? []) assert.ok(slugs.has(p), `${s.id}: project ${p}`);
    for (const e of s.experience ?? []) assert.ok(roles.has(e), `${s.id}: experience ${e}`);
    for (const c of s.courses ?? []) assert.ok(courseNames.has(c), `${s.id}: course ${c}`);
    for (const c of s.certifications ?? []) assert.ok(certifications.some((x) => x.id === c), `${s.id}: cert ${c}`);
    for (const t of s.training ?? []) assert.ok(training.some((x) => x.id === t), `${s.id}: training ${t}`);
    assert.match(s.id, /^[a-z0-9-]+$/);
  }
});

test("the featured matrix is the approved 6 × 4 arrangement", () => {
  assert.deepEqual(
    featured(skills).map((s) => s.symbol),
    ["Py", "Ja", "C", "C++", "JS", "SQL", "Li", "Sh", "Dk", "Gt", "TCP", "Pg", "PT", "TF", "CV", "LC", "RAG", "ML", "SV", "UVM", "RTL", "Pi", "ESP", "UART"],
  );
  assert.ok(featured(skills).every((s) => !s.reviewOnly));
});

test("discipline palette and assignments (brief §8)", () => {
  assert.deepEqual(
    SKILL_DISCIPLINES.map((d) => [d.id, d.color]),
    [
      ["systems", "#39E88B"],
      ["software", "#39CDE8"],
      ["hardware", "#EAC85A"],
      ["ai", "#BF83EC"],
    ],
  );
  const of = (id: string) => skillById(id)!.discipline;
  for (const id of ["linux", "shell", "docker", "git"]) assert.equal(of(id), "systems", id);
  for (const id of ["python", "java", "javascript", "sql", "react", "flask", "fastapi", "postgresql", "sqlite", "rest-apis", "websockets", "tcp-ip"]) assert.equal(of(id), "software", id);
  for (const id of ["c", "cpp", "systemverilog", "uvm", "rtl", "raspberry-pi", "esp32", "uart", "i2c"]) assert.equal(of(id), "hardware", id);
  for (const id of ["pytorch", "tensorflow", "scikit-learn", "opencv", "langchain", "rag", "nlp", "computer-vision", "signal-processing", "ai-agents"]) assert.equal(of(id), "ai", id);
  // Digital Verification is a hardware category: amber, not green.
  assert.equal(skillGroups.find((g) => g.dir === "verification")!.accent, "yellow");
  assert.equal(disciplineInfo("general").id, "general");
});

test("every résumé skill is preserved in the classic groups", () => {
  const expected: Record<string, string[]> = {
    programming: ["Python", "Java", "C", "C++", "JavaScript", "SQL", "SystemVerilog", "Shell"],
    "ai-ml": ["PyTorch", "TensorFlow", "Scikit-learn", "OpenCV", "NLP", "Computer Vision", "Signal Processing"],
    "generative-ai": ["LangChain", "OpenAI API", "RAG", "Vector Databases", "AI Agents", "Prompt Engineering"],
    "backend-web": ["FastAPI", "Flask", "REST APIs", "WebSockets", "React", "Vite", "PostgreSQL", "SQLite"],
    embedded: ["Raspberry Pi", "ESP32", "Embedded Linux", "UART", "I2C", "MQTT", "TCP/IP", "Real-Time Systems"],
    verification: ["SystemVerilog", "UVM", "RTL Verification", "Testbench Development", "Assertions", "Functional Coverage", "Code Coverage"],
    tools: ["Git", "Docker", "Linux", "Postman", "VS Code", "ClickUp"],
  };
  assert.deepEqual(Object.fromEntries(skillGroups.map((g) => [g.dir, g.items])), expected);
});

test("nothing invented: no certification claims, no cloud or orchestration", () => {
  const names = skills.map((s) => s.name.toLowerCase()).join("|");
  for (const banned of ["kubernetes", "aws", "azure", "terraform", "ansible", "ccna", "pmp"]) assert.ok(!names.includes(banned), banned);
  // CCNA is training (currently learning), never a credential.
  assert.deepEqual(evidence("tcp-ip").includes("learning"), true);
  // Unsupported brief items stay review-only.
  for (const id of ["debian", "ssh", "tailscale", "self-hosting", "vlans", "cisco-packet-tracer", "linux-administration", "server-administration", "network-security"]) {
    const s = skillById(id)!;
    assert.equal(s.reviewOnly, true, id);
    assert.ok(s.review, id);
    assert.equal(evidenceOf(linksOf(s, ctx)).length, 0, `${id} has no evidence`);
  }
});

test("links come from the records: projects, roles, courses, training", () => {
  const slugs = (id: string) => links(id).projects.map((p) => p.slug);
  assert.ok(slugs("python").includes("eeg-prosthetic-hand"));
  assert.ok(slugs("python").includes("progineer-email-alert"));
  assert.deepEqual(
    links("python").experience.map((e) => e.id),
    ["progineer-technologies"],
  );
  assert.deepEqual(links("systemverilog").experience.map((e) => e.id), ["orion-vlsi-technologies"]);
  assert.deepEqual(slugs("systemverilog").sort(), ["apb-uvm-verification", "dv-project", "riscv-mini-soc"]);
  assert.deepEqual(links("change-management").experience.map((e) => e.id), ["bank-of-palestine"]);
  assert.deepEqual(links("javascript").experience.map((e) => e.id), ["bilsan-business-solutions"]);
  // Drafts never appear.
  const drafts = new Set(projects.filter((p) => p.draft).map((p) => p.slug));
  for (const s of skills) for (const p of links(s.id).projects) assert.ok(!drafts.has(p.slug));
  // PyTorch has no linked record: evidence is empty, not invented.
  assert.deepEqual(evidence("pytorch"), []);
  assert.deepEqual(evidence("tensorflow"), ["academic"]);
  assert.deepEqual(evidence("python"), ["professional", "project"]);
  assert.deepEqual(evidence("machine-learning"), ["project", "academic", "learning"]);
  assert.deepEqual(links("sql").courses.map((c) => c.discipline), ["software"]);
});

test("related skills are symmetric and highlight SV → UVM, RTL", () => {
  const rel = (id: string) => relatedOf(skillById(id)!, skills).map((s) => s.id);
  assert.ok(rel("systemverilog").includes("uvm"));
  assert.ok(rel("systemverilog").includes("rtl"));
  for (const s of skills) for (const r of relatedOf(s, skills)) assert.ok(relatedOf(r, skills).some((x) => x.id === s.id), `${s.id} ↔ ${r.id}`);
});

test("search: names, symbols, aliases, ids, case-insensitive", () => {
  const find = (q: string) => skills.filter((s) => matchesQuery(s, q)).map((s) => s.id);
  assert.ok(find("PYTHON").includes("python"));
  assert.ok(find("sv").includes("systemverilog"));
  assert.ok(find("sva").includes("assertions"));
  assert.ok(find("retrieval").includes("rag"));
  assert.ok(find("tcp-ip").includes("tcp-ip"));
  assert.ok(find("postgres").includes("postgresql"));
  assert.deepEqual(find("zzz"), []);
});

test("filters and sorting", () => {
  const f = { ...DEFAULT_SKILLS_STATE };
  const ev = (s: (typeof skills)[number]) => evidenceOf(linksOf(s, ctx));
  const systems = filterSkills(visible, { ...f, discipline: "systems" }, ev);
  assert.ok(systems.some((s) => s.id === "linux"));
  assert.ok(systems.some((s) => s.id === "c"), "secondary association");
  assert.ok(!systems.some((s) => s.id === "pytorch"));
  assert.deepEqual(
    filterSkills(visible, { ...f, type: "tools" }, ev).map((s) => s.id).sort(),
    ["clickup", "docker", "git", "postman", "vite", "vs-code"],
  );
  const tech = filterSkills(visible, { ...f, type: "technologies" }, ev);
  assert.ok(tech.every((s) => s.type !== "tool" && s.type !== "competency"));
  const pro = filterSkills(visible, { ...f, evidence: "professional" }, ev);
  assert.ok(pro.every((s) => ev(s).includes("professional")));
  const counts = (s: (typeof skills)[number]) => ({ projects: linksOf(s, ctx).projects.length, experience: linksOf(s, ctx).experience.length });
  assert.equal(sortSkills(visible, "name", 1, counts)[0].id, "ai-agents");
  assert.equal(sortSkills(visible, "name", -1, counts)[0].id, "websockets");
  assert.equal(sortSkills(visible, "projects", -1, counts)[0].id, "python");
  assert.equal(sortSkills(visible, "featured", 1, counts)[0].id, "python");
  assert.deepEqual(sortSkills(visible, "discipline", 1, counts)[0].discipline, "systems");
});

test("package rows: application summary and inspector path", () => {
  assert.equal(shortApplications(skillById("python")!), "Backend, ML, Automation");
  assert.equal(skillPath(skillById("python")!), "~/skills/programming/python");
  assert.equal(shortApplications(skillById("java")!), "");
});

test("persisted state: validated, safe defaults for unknown records", () => {
  const ids = skills.map((s) => s.id);
  assert.deepEqual(parseSkillsState(null, ids), DEFAULT_SKILLS_STATE);
  assert.deepEqual(parseSkillsState("junk", ids), DEFAULT_SKILLS_STATE);
  const s = parseSkillsState({ view: "map", selected: "linux", discipline: "ai", type: "tools", sort: "projects", dir: -1, all: true, q: "x" }, ids);
  assert.equal(s.view, "map");
  assert.equal(s.selected, "linux");
  assert.equal(s.discipline, "ai");
  assert.equal(s.dir, -1);
  const bad = parseSkillsState({ view: "nope", selected: "gone", discipline: "x", type: "y", evidence: "z", sort: "w" }, ids);
  assert.deepEqual(bad, DEFAULT_SKILLS_STATE);
});

test("navigator: every folder acts; keyboard and highlight", () => {
  const tree = skillsTree(visible);
  const names = tree.map((n) => n.name);
  assert.deepEqual(names, ["overview", "by-discipline/", "technologies/", "tools/", "skill-map/"]);
  const walk = (ns: SkillNode[]): SkillNode[] => ns.flatMap((n) => [n, ...walk(n.children ?? [])]);
  for (const n of walk(tree)) assert.ok(n.action.type !== "none" || n.id === "by-discipline", `${n.id} does nothing`);
  assert.deepEqual(
    tree[1].children!.map((c) => c.name),
    ["systems/", "software/", "hardware/", "ai-ml/"],
  );
  const open = new Set(SKILLS_DEFAULT_OPEN);
  const rows = visibleRows<SkillNode>(tree, open);
  assert.equal(treeKey(rows, open, "overview", "ArrowDown")!.focus, "by-discipline");
  assert.deepEqual(treeKey(rows, open, "technologies", "ArrowRight"), { focus: "technologies", toggle: "technologies" });
  const base = { ...DEFAULT_SKILLS_STATE };
  assert.equal(navFor(base), "overview");
  assert.equal(navFor({ ...base, discipline: "systems" }), "disc-systems");
  assert.equal(navFor({ ...base, view: "map" }), "skill-map");
  assert.equal(navFor({ ...base, type: "tools", selected: "git" }, ["git"]), "tool-git");
  assert.equal(navFor({ ...base, type: "tools", selected: "python" }, ["git"]), "tools");
  assert.equal(navFor({ ...base, type: "languages" }), "type-languages");
});

test("matrix keyboard moves by rows and columns", () => {
  assert.equal(gridKey(0, "ArrowRight", 6, 24), 1);
  assert.equal(gridKey(0, "ArrowDown", 6, 24), 6);
  assert.equal(gridKey(20, "ArrowDown", 6, 24), 20);
  assert.equal(gridKey(7, "ArrowUp", 6, 24), 1);
  assert.equal(gridKey(5, "End", 6, 24), 23);
  assert.equal(gridKey(5, "x", 6, 24), null);
});

test("stack view: six layers; every technology record has one", () => {
  assert.deepEqual(
    STACK_LAYERS.map((l) => l.name),
    ["Intelligent Systems", "Application Layer", "Data & Communication", "Systems & Infrastructure", "Embedded Systems", "Hardware & Verification"],
  );
  for (const s of skills) if (s.type !== "competency" && !["postman", "vs-code", "clickup"].includes(s.id)) assert.ok(s.layer, `${s.id} has no layer`);
});

test("skill map draws only links in the data, inside its box", () => {
  for (const id of ["python", "systemverilog", "pytorch", "change-management", "tcp-ip"]) {
    const s = skillById(id)!;
    for (const portrait of [false, true]) {
      const m = mapLayout({ skill: s, related: relatedOf(s, skills), links: linksOf(s, ctx), projectName: (p) => p.name ?? p.title }, portrait);
      const slugs = new Set(linksOf(s, ctx).projects.map((p) => p.slug));
      for (const n of m.nodes) {
        assert.ok(n.x >= 0 && n.y >= 0 && n.x + n.w <= m.width + 0.5 && n.y + n.h <= m.height + 0.5, `${id} ${n.key} outside`);
        if (n.kind === "project") assert.ok(slugs.has(n.target!));
      }
      if (!portrait) {
        const boxes = m.nodes.filter((n) => n.kind !== "more");
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++) {
            const a = boxes[i];
            const b = boxes[j];
            const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
            assert.ok(!overlap, `${id}: ${a.key} overlaps ${b.key}`);
          }
      }
    }
  }
});

test("registry and wiring: Skills is its own app; CSS honours reduced motion", () => {
  assert.equal(apps.skills.layout, 2);
  assert.ok(apps.skills.fill);
  assert.match(read("src/components/os/app-components.tsx"), /apps\/skills\/SkillsApp/);
  const css = read("src/app/globals.css");
  assert.match(css, /\.sk-tile \{[\s\S]*?transition: border-color 0\.18s/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{\s*\.sk-tile, \.sk-row/);
  // No continuous animation on the tiles.
  const start = css.indexOf("Skills: engineering knowledge matrix");
  assert.doesNotMatch(css.slice(start, css.indexOf("───", start + 40)), /animation:/);
});
