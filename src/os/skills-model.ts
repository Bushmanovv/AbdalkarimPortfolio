import type {
  Certification,
  ExperienceItem,
  Project,
  Skill,
  SkillDisciplineId,
  SkillEvidence,
  SkillType,
  StackLayerId,
  Training,
} from "@/types";

/**
 * The Skills app's pure model: disciplines and colours, evidence and
 * relationships derived from the portfolio's own records, search, filter
 * and sort, the ~/skills navigator, persisted state, the matrix keyboard
 * and the Skill Map layout. No React, no DOM: tested in tests/skills.test.ts.
 */

/* ────────────────────────────────────────────────────────── disciplines ── */

export interface SkillDisciplineInfo {
  id: SkillDisciplineId | "general";
  name: string;
  short: string;
  /** Navigator directory under by-discipline/. */
  dir: string;
  /** The KARIM.OS discipline palette (Skills brief §8). */
  color: string;
}

export const SKILL_DISCIPLINES: readonly SkillDisciplineInfo[] = [
  { id: "systems", name: "Systems & Infrastructure", short: "Systems", dir: "systems", color: "#39E88B" },
  { id: "software", name: "Software & Networking", short: "Software", dir: "software", color: "#39CDE8" },
  { id: "hardware", name: "Hardware & Embedded", short: "Hardware", dir: "hardware", color: "#EAC85A" },
  { id: "ai", name: "AI & Machine Learning", short: "AI & ML", dir: "ai-ml", color: "#BF83EC" },
];

/** Tools and competencies no one discipline owns. */
export const GENERAL: SkillDisciplineInfo = { id: "general", name: "General Engineering", short: "General", dir: "general", color: "#9AA5A0" };

export const disciplineInfo = (id: SkillDisciplineId | "general"): SkillDisciplineInfo =>
  SKILL_DISCIPLINES.find((d) => d.id === id) ?? GENERAL;

const DISCIPLINE_ORDER: readonly (SkillDisciplineId | "general")[] = ["systems", "software", "hardware", "ai", "general"];

/** Whether a skill belongs to a discipline, as primary or secondary. */
export const inDiscipline = (s: Skill, id: SkillDisciplineId) => s.discipline === id || !!s.secondary?.includes(id);

/* ──────────────────────────────────────────────────────────────── types ── */

export const TYPE_LABEL: Record<SkillType, string> = {
  language: "Programming Language",
  framework: "Framework",
  library: "Library",
  platform: "Platform",
  protocol: "Protocol",
  hardware: "Hardware Platform",
  tool: "Engineering Tool",
  concept: "Engineering Concept",
  competency: "Professional Competency",
};

/** Filter groups: the navigator's technologies/ children and the type filter. */
export type TypeGroupId = "languages" | "frameworks" | "platforms" | "protocols" | "hardware" | "concepts" | "tools" | "competencies";

export const TYPE_GROUPS: readonly { id: TypeGroupId; label: string; types: readonly SkillType[]; technology: boolean }[] = [
  { id: "languages", label: "Languages", types: ["language"], technology: true },
  { id: "frameworks", label: "Frameworks & libraries", types: ["framework", "library"], technology: true },
  { id: "platforms", label: "Platforms", types: ["platform"], technology: true },
  { id: "protocols", label: "Protocols", types: ["protocol"], technology: true },
  { id: "hardware", label: "Hardware", types: ["hardware"], technology: true },
  { id: "concepts", label: "Concepts", types: ["concept"], technology: true },
  { id: "tools", label: "Tools", types: ["tool"], technology: false },
  { id: "competencies", label: "Competencies", types: ["competency"], technology: false },
];

export type TypeFilter = "all" | "technologies" | TypeGroupId;

export function matchesType(s: Skill, f: TypeFilter): boolean {
  if (f === "all") return true;
  if (f === "technologies") return TYPE_GROUPS.some((g) => g.technology && g.types.includes(s.type));
  return TYPE_GROUPS.find((g) => g.id === f)!.types.includes(s.type);
}

const TYPE_DIR: Record<SkillType, string> = {
  language: "programming",
  framework: "frameworks",
  library: "libraries",
  platform: "platforms",
  protocol: "protocols",
  hardware: "hardware",
  tool: "tools",
  concept: "concepts",
  competency: "competencies",
};

/** Virtual path shown in the inspector, e.g. `~/skills/programming/python`. */
export const skillPath = (s: Pick<Skill, "id" | "type">) => `~/skills/${TYPE_DIR[s.type]}/${s.id}`;

/* ────────────────────────────────────────────────────────── evidence ── */

export const EVIDENCE: readonly { id: SkillEvidence; label: string }[] = [
  { id: "professional", label: "Professional application" },
  { id: "project", label: "Project application" },
  { id: "academic", label: "Academic study" },
  { id: "learning", label: "Currently learning" },
];

export interface SkillContext {
  projects: readonly Project[];
  experience: readonly ExperienceItem[];
  /** University courses with the discipline (Education module) they sit in. */
  courses: readonly { name: string; discipline: string }[];
  certifications: readonly Certification[];
  training: readonly Training[];
}

export interface SkillLinks {
  projects: Project[];
  experience: ExperienceItem[];
  courses: { name: string; discipline: string }[];
  certifications: Certification[];
  training: Training[];
}

const norm = (s: string) => s.trim().toLowerCase();

/** Every name a record answers to: name, symbol-free aliases, id. */
export const namesOf = (s: Skill): string[] => [s.name, ...(s.aliases ?? [])].map(norm);

/**
 * The records a skill is linked to. Projects and roles match by name or
 * alias against their own technology (and competency) lists, plus the
 * record's explicit links. Drafts and unknown ids drop out.
 */
export function linksOf(s: Skill, ctx: SkillContext): SkillLinks {
  const names = new Set(namesOf(s));
  const hit = (list: readonly string[] | undefined) => !!list?.some((t) => names.has(norm(t)));
  return {
    projects: ctx.projects.filter((p) => !p.draft && (hit(p.technologies) || !!s.projects?.includes(p.slug))),
    experience: ctx.experience.filter((e) => hit(e.technologies) || hit(e.competencies) || !!s.experience?.includes(e.id)),
    courses: (s.courses ?? []).map((n) => ctx.courses.find((c) => c.name === n)).filter((c): c is SkillLinks["courses"][number] => !!c),
    certifications: (s.certifications ?? []).map((id) => ctx.certifications.find((c) => c.id === id)).filter((c): c is Certification => !!c),
    training: (s.training ?? []).map((id) => ctx.training.find((t) => t.id === id)).filter((t): t is Training => !!t),
  };
}

/** Evidence derived from links, never typed in. */
export function evidenceOf(l: SkillLinks): SkillEvidence[] {
  const out: SkillEvidence[] = [];
  if (l.experience.length) out.push("professional");
  if (l.projects.length) out.push("project");
  if (l.courses.length || l.certifications.length) out.push("academic");
  if (l.training.length) out.push("learning");
  return out;
}

/** Related skills, both directions, visible ones only. */
export function relatedOf(s: Skill, all: readonly Skill[]): Skill[] {
  const ids = new Set(s.related ?? []);
  for (const o of all) if (o.related?.includes(s.id)) ids.add(o.id);
  ids.delete(s.id);
  return all.filter((o) => ids.has(o.id));
}

const SHORT_APP: Record<string, string> = {
  "Backend Development": "Backend",
  "Machine Learning": "ML",
  "Web Front-end": "Front-end",
  "Embedded Firmware": "Firmware",
  "Containerised Deployment": "Deployment",
  "LLM Applications": "LLM apps",
  "Biosignal Processing": "Biosignals",
  "Biosignal Classification": "Biosignals",
  "Hand & Face Tracking": "Tracking",
};

/** The package table's APPLICATION column, e.g. `Backend, ML, Automation`. */
export const shortApplications = (s: Skill, max = 3) =>
  [...new Set((s.applications ?? []).map((a) => SHORT_APP[a] ?? a))].slice(0, max).join(", ");

/* ─────────────────────────────────────────────────────── matrix ── */

export const MATRIX_SIZE = 24;

/** The featured 6 × 4 arrangement, in order. */
export const featured = (all: readonly Skill[]) =>
  all.filter((s) => s.featured !== undefined).sort((a, b) => a.featured! - b.featured!);

/** Tile caption: an explicit caption, else the name. */
export const captionOf = (s: Skill) => s.caption ?? s.name;

/** Arrow keys over a grid of `count` tiles in `cols` columns. */
export function gridKey(i: number, key: string, cols: number, count: number): number | null {
  switch (key) {
    case "ArrowRight":
      return Math.min(count - 1, i + 1);
    case "ArrowLeft":
      return Math.max(0, i - 1);
    case "ArrowDown":
      return i + cols < count ? i + cols : i;
    case "ArrowUp":
      return i - cols >= 0 ? i - cols : i;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}

/* ────────────────────────────────────────────── filter and sort ── */

export type SortKey = "featured" | "name" | "discipline" | "type" | "projects" | "experience";

export interface SkillFilters {
  q: string;
  discipline: SkillDisciplineId | "all";
  type: TypeFilter;
  evidence: SkillEvidence | "all";
}

export function matchesQuery(s: Skill, q: string): boolean {
  const n = norm(q);
  if (!n) return true;
  return [s.id, s.symbol, s.caption ?? "", ...namesOf(s)].some((v) => norm(v).includes(n));
}

export function filterSkills(
  all: readonly Skill[],
  f: SkillFilters,
  evidence: (s: Skill) => readonly SkillEvidence[],
): Skill[] {
  return all.filter(
    (s) =>
      matchesQuery(s, f.q) &&
      (f.discipline === "all" || inDiscipline(s, f.discipline)) &&
      matchesType(s, f.type) &&
      (f.evidence === "all" || evidence(s).includes(f.evidence)),
  );
}

export function sortSkills(list: readonly Skill[], key: SortKey, dir: 1 | -1, counts: (s: Skill) => { projects: number; experience: number }): Skill[] {
  const byName = (a: Skill, b: Skill) => a.id.localeCompare(b.id);
  const cmp: Record<SortKey, (a: Skill, b: Skill) => number> = {
    featured: (a, b) => (a.featured ?? 99) - (b.featured ?? 99) || DISCIPLINE_ORDER.indexOf(a.discipline) - DISCIPLINE_ORDER.indexOf(b.discipline) || byName(a, b),
    name: byName,
    discipline: (a, b) => DISCIPLINE_ORDER.indexOf(a.discipline) - DISCIPLINE_ORDER.indexOf(b.discipline) || byName(a, b),
    type: (a, b) => TYPE_LABEL[a.type].localeCompare(TYPE_LABEL[b.type]) || byName(a, b),
    projects: (a, b) => counts(a).projects - counts(b).projects || -byName(a, b),
    experience: (a, b) => counts(a).experience - counts(b).experience || -byName(a, b),
  };
  return [...list].sort((a, b) => dir * cmp[key](a, b));
}

/* ─────────────────────────────────────────────────────── stack ── */

export const STACK_LAYERS: readonly { id: StackLayerId; name: string; accent: SkillDisciplineId; blurb: string }[] = [
  { id: "intelligent", name: "Intelligent Systems", accent: "ai", blurb: "Models, retrieval and language systems" },
  { id: "application", name: "Application Layer", accent: "software", blurb: "Languages, frameworks and interfaces" },
  { id: "data", name: "Data & Communication", accent: "software", blurb: "Databases, protocols and networks" },
  { id: "systems", name: "Systems & Infrastructure", accent: "systems", blurb: "Operating systems, containers and tooling" },
  { id: "embedded", name: "Embedded Systems", accent: "hardware", blurb: "Boards, firmware and real-time" },
  { id: "hardware", name: "Hardware & Verification", accent: "hardware", blurb: "RTL design and verification" },
];

/* ───────────────────────────────────────────────── persisted state ── */

export type SkillsView = "matrix" | "packages" | "map" | "stack";

export const VIEWS: readonly { id: SkillsView; label: string; icon: "grid" | "terminal" | "nodes" | "layers" }[] = [
  { id: "matrix", label: "Knowledge Matrix", icon: "grid" },
  { id: "packages", label: "Package Manager", icon: "terminal" },
  { id: "map", label: "Skill Map", icon: "nodes" },
  { id: "stack", label: "Stack View", icon: "layers" },
];

export interface SkillsState extends SkillFilters {
  view: SkillsView;
  selected: string;
  sort: SortKey;
  dir: 1 | -1;
  /** Matrix shows every record instead of the featured 24. */
  all: boolean;
}

export const DEFAULT_SKILLS_STATE: SkillsState = {
  view: "matrix",
  selected: "python",
  q: "",
  discipline: "all",
  type: "all",
  evidence: "all",
  sort: "featured",
  dir: 1,
  all: false,
};

const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;

/** Validates saved state; anything unknown falls back to the default. */
export function parseSkillsState(raw: unknown, ids: readonly string[]): SkillsState {
  const d = DEFAULT_SKILLS_STATE;
  if (!raw || typeof raw !== "object") return { ...d, selected: ids.includes(d.selected) ? d.selected : (ids[0] ?? "") };
  const r = raw as Record<string, unknown>;
  const fallbackSel = ids.includes(d.selected) ? d.selected : (ids[0] ?? "");
  return {
    view: oneOf(r.view, VIEWS.map((v) => v.id), d.view),
    selected: oneOf(r.selected, ids, fallbackSel),
    q: typeof r.q === "string" ? r.q.slice(0, 60) : "",
    discipline: oneOf(r.discipline, ["all", ...SKILL_DISCIPLINES.map((x) => x.id as SkillDisciplineId)], "all"),
    type: oneOf<TypeFilter>(r.type, ["all", "technologies", ...TYPE_GROUPS.map((g) => g.id)], "all"),
    evidence: oneOf(r.evidence, ["all", ...EVIDENCE.map((e) => e.id)], "all"),
    sort: oneOf<SortKey>(r.sort, ["featured", "name", "discipline", "type", "projects", "experience"], "featured"),
    dir: r.dir === -1 ? -1 : 1,
    all: r.all === true,
  };
}

export const filtersActive = (s: SkillFilters) => !!s.q || s.discipline !== "all" || s.type !== "all" || s.evidence !== "all";

/* ───────────────────────────────────────────────────── navigator ── */

export type SkillNodeAction =
  | { type: "overview" }
  | { type: "discipline"; id: SkillDisciplineId }
  | { type: "filter"; filter: TypeFilter }
  | { type: "skill"; id: string }
  | { type: "map" }
  | { type: "none" };

export interface SkillNode {
  id: string;
  name: string;
  dir: boolean;
  icon: "skills" | "folder" | "file" | "nodes";
  action: SkillNodeAction;
  children?: SkillNode[];
}

/** ~/skills — every folder does something (brief §4). */
export function skillsTree(all: readonly Skill[]): SkillNode[] {
  return [
    { id: "overview", name: "overview", dir: false, icon: "skills", action: { type: "overview" } },
    {
      id: "by-discipline",
      name: "by-discipline/",
      dir: true,
      icon: "folder",
      action: { type: "none" },
      children: SKILL_DISCIPLINES.map((d) => ({
        id: `disc-${d.id}`,
        name: `${d.dir}/`,
        dir: true,
        icon: "folder",
        action: { type: "discipline", id: d.id as SkillDisciplineId },
        children: [],
      })),
    },
    {
      id: "technologies",
      name: "technologies/",
      dir: true,
      icon: "folder",
      action: { type: "filter", filter: "technologies" },
      children: TYPE_GROUPS.filter((g) => g.technology).map((g) => ({
        id: `type-${g.id}`,
        name: `${g.id}/`,
        dir: true,
        icon: "folder",
        action: { type: "filter", filter: g.id },
        children: [],
      })),
    },
    {
      id: "tools",
      name: "tools/",
      dir: true,
      icon: "folder",
      action: { type: "filter", filter: "tools" },
      children: all
        .filter((s) => s.type === "tool")
        .map((s) => ({ id: `tool-${s.id}`, name: s.id, dir: false, icon: "file", action: { type: "skill", id: s.id } })),
    },
    { id: "skill-map", name: "skill-map/", dir: false, icon: "nodes", action: { type: "map" } },
  ];
}

export const SKILLS_DEFAULT_OPEN: readonly string[] = ["by-discipline"];

/** The navigator row that reflects the current state. */
export function navFor(s: Pick<SkillsState, "view" | "discipline" | "type" | "selected">, tools: readonly string[] = []): string {
  if (s.view === "map") return "skill-map";
  if (s.discipline !== "all") return `disc-${s.discipline}`;
  if (s.type === "tools") return tools.includes(s.selected) ? `tool-${s.selected}` : "tools";
  if (s.type === "technologies") return "technologies";
  if (s.type !== "all") return `type-${s.type}`;
  return "overview";
}

/* ───────────────────────────────────────────────────── skill map ── */

export type MapNodeKind = "center" | "discipline" | "skill" | "project" | "experience" | "course" | "cert" | "training" | "more";

export interface MapNode {
  key: string;
  kind: MapNodeKind;
  label: string;
  sub?: string;
  /** What activating it does: a skill id, project slug, experience id, … */
  target?: string;
  color: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MapEdge {
  key: string;
  d: string;
  color: string;
}

export interface MapLayout {
  width: number;
  height: number;
  nodes: MapNode[];
  edges: MapEdge[];
  /** Column captions (wide) or section headings (portrait). */
  labels: { text: string; x: number; y: number; anchor: "start" | "middle" | "end" }[];
}

export interface MapInput {
  skill: Skill;
  related: readonly Skill[];
  links: SkillLinks;
  projectName: (p: Project) => string;
}

const MAX = { related: 8, projects: 7, lower: 3 };

/** A node's text beside its symbol: the caption unless it repeats the symbol. */
const labelOf = (s: Skill) => (s.caption && s.caption !== s.symbol ? s.caption : s.name);

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function lowerNodes(l: SkillLinks): Omit<MapNode, "x" | "y" | "w" | "h">[] {
  const cyan = SKILL_DISCIPLINES[1].color;
  const green = SKILL_DISCIPLINES[0].color;
  return [
    ...l.experience.map((e) => ({ key: `exp-${e.id}`, kind: "experience" as const, label: e.company, sub: e.role, target: e.id, color: cyan })),
    ...l.courses.map((c) => ({ key: `course-${c.name}`, kind: "course" as const, label: c.name, sub: "Course", target: c.discipline, color: green })),
    ...l.certifications.map((c) => ({ key: `cert-${c.id}`, kind: "cert" as const, label: c.title, sub: c.issuer, target: c.id, color: green })),
    ...l.training.map((t) => ({ key: `training-${t.id}`, kind: "training" as const, label: t.label, sub: "Currently learning", target: t.id, color: green })),
  ];
}

/**
 * A focus graph around one skill: its disciplines above, related skills on
 * the left, projects on the right, roles and education below. Only links
 * that exist in the data are drawn. `portrait` stacks the groups for
 * narrow windows.
 */
export function mapLayout(m: MapInput, portrait = false): MapLayout {
  const { skill, related, links } = m;
  const color = disciplineInfo(skill.discipline).color;
  const discs = [skill.discipline, ...(skill.secondary ?? [])].map(disciplineInfo);
  const rel = related.slice(0, MAX.related);
  const projs = links.projects.slice(0, MAX.projects);
  const lowerAll = lowerNodes(links);
  const lower = lowerAll.slice(0, MAX.lower);
  const nodes: MapNode[] = [];
  const edges: MapEdge[] = [];
  const labels: MapLayout["labels"] = [];
  const more = (key: string, n: number, x: number, y: number, w: number) =>
    n > 0 && nodes.push({ key, kind: "more", label: `+${n} more`, color: "#7d8783", x, y, w, h: 24 });

  if (!portrait) {
    const W = 780;
    const H = 500;
    const c = { x: W / 2 - 75, y: H / 2 - 40, w: 150, h: 80 };
    nodes.push({ key: "center", kind: "center", label: skill.caption ?? skill.name, sub: skill.symbol, target: skill.id, color, ...c });
    const cx = W / 2;
    const cy = H / 2;
    // disciplines: top row
    const dw = 200;
    discs.forEach((d, i) => {
      const x = cx - (discs.length * (dw + 16) - 16) / 2 + i * (dw + 16);
      nodes.push({ key: `disc-${d.id}`, kind: "discipline", label: d.name, target: d.id, color: d.color, x, y: 28, w: dw, h: 34 });
      edges.push({ key: `e-disc-${d.id}`, d: `M${cx} ${c.y}C${cx} ${c.y - 60} ${x + dw / 2} ${62 + 60} ${x + dw / 2} 62`, color: d.color });
    });
    // related skills: left column
    const colH = (n: number) => n * 40 - 8;
    rel.forEach((r, i) => {
      const y = cy - colH(rel.length) / 2 + i * 40;
      const w = 190;
      const x = 12;
      nodes.push({ key: `skill-${r.id}`, kind: "skill", label: clip(labelOf(r), 16), sub: r.symbol, target: r.id, color: disciplineInfo(r.discipline).color, x, y, w, h: 32 });
      edges.push({ key: `e-skill-${r.id}`, d: `M${c.x} ${cy}C${c.x - 90} ${cy} ${x + w + 90} ${y + 16} ${x + w} ${y + 16}`, color: disciplineInfo(r.discipline).color });
    });
    if (related.length > rel.length) more("more-skills", related.length - rel.length, 12, cy + colH(rel.length) / 2 + 10, 190);
    // projects: right column
    projs.forEach((p, i) => {
      const y = cy - colH(projs.length) / 2 + i * 40;
      const w = 214;
      const x = W - 12 - w;
      nodes.push({ key: `proj-${p.slug}`, kind: "project", label: clip(m.projectName(p), 23), target: p.slug, color: "#d7dedb", x, y, w, h: 32 });
      edges.push({ key: `e-proj-${p.slug}`, d: `M${c.x + c.w} ${cy}C${c.x + c.w + 90} ${cy} ${x - 90} ${y + 16} ${x} ${y + 16}`, color });
    });
    if (links.projects.length > projs.length) more("more-projects", links.projects.length - projs.length, W - 226, cy + colH(projs.length) / 2 + 10, 214);
    // roles and education: bottom row
    const lw = 236;
    lower.forEach((n, i) => {
      const x = cx - (lower.length * (lw + 14) - 14) / 2 + i * (lw + 14);
      const y = H - 70;
      nodes.push({ ...n, label: clip(n.label, 25), sub: n.sub ? clip(n.sub, 30) : undefined, x, y, w: lw, h: 44 });
      edges.push({ key: `e-${n.key}`, d: `M${cx} ${c.y + c.h}C${cx} ${c.y + c.h + 60} ${x + lw / 2} ${y - 60} ${x + lw / 2} ${y}`, color: n.color });
    });
    if (lowerAll.length > lower.length) more("more-lower", lowerAll.length - lower.length, W - 100, H - 20, 90);
    if (rel.length) labels.push({ text: "RELATED", x: 12, y: cy - colH(rel.length) / 2 - 12, anchor: "start" });
    if (projs.length) labels.push({ text: "PROJECTS", x: W - 12, y: cy - colH(projs.length) / 2 - 12, anchor: "end" });
    return { width: W, height: H, nodes, edges, labels };
  }

  // Portrait: a trunk down the left edge, groups stacked below the centre.
  const W = 420;
  const c = { x: W / 2 - 90, y: 16, w: 180, h: 76 };
  nodes.push({ key: "center", kind: "center", label: skill.caption ?? skill.name, sub: skill.symbol, target: skill.id, color, ...c });
  let y = c.y + c.h + 26;
  const trunk = 14;
  const groups: { title: string; items: Omit<MapNode, "x" | "y" | "w" | "h">[]; total: number; cols: number }[] = [
    { title: "DISCIPLINES", items: discs.map((d) => ({ key: `disc-${d.id}`, kind: "discipline" as const, label: d.name, target: d.id, color: d.color })), total: discs.length, cols: 1 },
    {
      title: "RELATED",
      items: rel.map((r) => ({ key: `skill-${r.id}`, kind: "skill" as const, label: clip(labelOf(r), 15), sub: r.symbol, target: r.id, color: disciplineInfo(r.discipline).color })),
      total: related.length,
      cols: 2,
    },
    {
      title: "PROJECTS",
      items: projs.map((p) => ({ key: `proj-${p.slug}`, kind: "project" as const, label: clip(m.projectName(p), 36), target: p.slug, color: "#d7dedb" })),
      total: links.projects.length,
      cols: 1,
    },
    { title: "EXPERIENCE & EDUCATION", items: lower.map((n) => ({ ...n, label: clip(n.label, 36), sub: n.sub ? clip(n.sub, 42) : undefined })), total: lowerAll.length, cols: 1 },
  ];
  let last = c.y + c.h;
  for (const g of groups) {
    if (!g.items.length) continue;
    labels.push({ text: g.title, x: trunk + 16, y: y + 4, anchor: "start" });
    y += 14;
    const gap = 8;
    const w = (W - trunk - 16 - 8 - (g.cols - 1) * gap) / g.cols;
    g.items.forEach((n, i) => {
      const col = i % g.cols;
      const row = Math.floor(i / g.cols);
      const h = n.sub && n.kind !== "skill" ? 42 : 32;
      const x = trunk + 16 + col * (w + gap);
      const ny = y + row * (h + gap);
      nodes.push({ ...n, x, y: ny, w, h });
      if (col === 0) {
        edges.push({ key: `e-${n.key}`, d: `M${trunk} ${ny + h / 2}H${x}`, color: n.color });
        last = ny + h / 2;
      }
    });
    const rows = Math.ceil(g.items.length / g.cols);
    const h = g.items[0].sub && g.items[0].kind !== "skill" ? 42 : 32;
    y += rows * (h + gap);
    if (g.total > g.items.length) {
      more(`more-${g.title}`, g.total - g.items.length, trunk + 16, y, 110);
      y += 30;
    }
    y += 16;
  }
  edges.unshift({ key: "trunk", d: `M${c.x} ${c.y + c.h / 2}H${trunk}V${last}`, color });
  return { width: W, height: Math.max(y, c.y + c.h + 20), nodes, edges, labels };
}
