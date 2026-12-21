/**
 * ASGARD — model.
 *
 * Types, navigation, experiment queries, the YGGDRASIL dependency graph,
 * journal filtering, and the `~/asgard` file tree the virtual file system
 * mounts. Pure: no DOM, no React, no data imports (callers pass modules and
 * experiments), so the shell, the file system and tests share it.
 */

/* ── types ───────────────────────────────────────────────────────────── */

export type AsgardModuleId = "odin" | "thor" | "loki" | "freya" | "heimdall" | "tyr" | "hermod" | "mimir" | "baldr" | "yggdrasil";

/** Discipline accents only: systems green, networking cyan, hardware yellow. */
export type AsgardAccent = "green" | "cyan" | "yellow";

export const ACCENT_HEX: Record<AsgardAccent, string> = { green: "#39E88B", cyan: "#39CDE8", yellow: "#EAC85A" };

export interface AsgardModule {
  id: AsgardModuleId;
  name: string;
  subtitle: string;
  accent: AsgardAccent;
  /** What the icon depicts. */
  symbol: string;
  /** One line: the module's place in YGGDRASIL. */
  role: string;
  summary: string;
  /** Areas the module covers. */
  topics: string[];
  /** Portfolio projects that show this area in practice (by slug). */
  projects: { slug: string; why: string }[];
}

export type ExperimentStatus = "planned" | "learning" | "in-progress" | "completed";
export type ExperimentKind = "experiment" | "simulation";

export type ExperimentSource =
  | { kind: "project"; slug: string; label: string }
  | { kind: "repository"; label: string }
  | { kind: "learning"; label: string }
  | { kind: "asgard"; label: string }
  | { kind: "planned"; label: string };

export interface AsgardExperiment {
  id: string;
  slug: string;
  title: string;
  module: AsgardModuleId;
  /** Other modules it belongs to. */
  also?: AsgardModuleId[];
  kind: ExperimentKind;
  status: ExperimentStatus;
  /** YYYY, YYYY-MM or YYYY-MM-DD; absent for planned work. */
  date?: string;
  source: ExperimentSource;
  description: string;
  objective?: string;
  technologies: string[];
  topics: string[];
  architecture?: string[];
  method?: string[];
  testing?: string[];
  results?: string[];
  challenges?: string[];
  lessons?: string[];
  media?: { src: string; alt: string; caption?: string }[];
  related?: string[];
  links?: { label: string; href: string }[];
  /** Review-mode note (never shown to visitors). */
  review?: string;
}

/* ── modules and grid ────────────────────────────────────────────────── */

export const MODULE_IDS: readonly AsgardModuleId[] = ["odin", "thor", "loki", "freya", "heimdall", "tyr", "hermod", "mimir", "baldr", "yggdrasil"];

/** The overview's 3 × 3 navigator; YGGDRASIL spans the full width below. */
export const GRID: readonly AsgardModuleId[] = ["odin", "thor", "loki", "freya", "heimdall", "tyr", "hermod", "mimir", "baldr"];

export const isModuleId = (v: unknown): v is AsgardModuleId => typeof v === "string" && (MODULE_IDS as readonly string[]).includes(v);

export const STATUS_LABEL: Record<ExperimentStatus, string> = {
  planned: "Planned",
  learning: "Learning",
  "in-progress": "In Progress",
  completed: "Completed",
};

/** Verified work, simulation or intended work: the three classes a visitor must tell apart. */
export type EntryClass = "verified" | "simulation" | "planned";

export function entryClass(e: AsgardExperiment): EntryClass {
  if (e.kind === "simulation") return "simulation";
  if (e.status === "planned" || e.status === "learning") return "planned";
  return e.source.kind === "project" || e.source.kind === "repository" ? "verified" : "planned";
}

export const CLASS_LABEL: Record<EntryClass, string> = { verified: "Verified", simulation: "Simulation", planned: "Planned" };

/* ── navigation ──────────────────────────────────────────────────────── */

/** Where the app is: the overview, a module, or one experiment in a module. */
export interface AsgardView {
  module: AsgardModuleId | null;
  experiment?: string;
}

export const OVERVIEW: AsgardView = { module: null };

/**
 * A window argument or stored view: "", "odin", "odin/<slug>" or
 * "topology" / "journal". Unknown modules fall back to the overview;
 * unknown experiments to their module.
 */
export function parseView(raw: unknown, experiments: readonly AsgardExperiment[]): AsgardView {
  if (typeof raw !== "string") return OVERVIEW;
  const [head, slug] = raw.trim().toLowerCase().split("/");
  const alias: Record<string, AsgardModuleId> = { topology: "yggdrasil", journal: "mimir" };
  const id = alias[head] ?? head;
  if (!isModuleId(id)) return OVERVIEW;
  if (slug && experiments.some((e) => e.slug === slug && inModule(e, id))) return { module: id, experiment: slug };
  return { module: id };
}

export const viewArg = (v: AsgardView) => (v.module ? (v.experiment ? `${v.module}/${v.experiment}` : v.module) : "");

export const viewPath = (v: AsgardView) => `~/asgard${v.module ? `/${v.module}` : ""}${v.experiment ? `/${v.experiment}` : ""}`;

/* ── experiments ─────────────────────────────────────────────────────── */

export const inModule = (e: AsgardExperiment, m: AsgardModuleId) => e.module === m || !!e.also?.includes(m);

const CLASS_ORDER: Record<EntryClass, number> = { verified: 0, simulation: 1, planned: 2 };
const STATUS_ORDER: Record<ExperimentStatus, number> = { completed: 0, "in-progress": 1, learning: 2, planned: 3 };

/** A module's entries: verified first, then simulations, then intended work. */
export function experimentsFor(m: AsgardModuleId, all: readonly AsgardExperiment[]): AsgardExperiment[] {
  return all
    .filter((e) => inModule(e, m))
    .sort((a, b) => CLASS_ORDER[entryClass(a)] - CLASS_ORDER[entryClass(b)] || STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.title.localeCompare(b.title));
}


/** Counts for an overview card: only what the data supports. */
export function moduleCounts(m: AsgardModuleId, all: readonly AsgardExperiment[]) {
  const mine = all.filter((e) => e.module === m);
  return {
    verified: mine.filter((e) => entryClass(e) === "verified").length,
    simulation: mine.filter((e) => entryClass(e) === "simulation").length,
    planned: mine.filter((e) => entryClass(e) === "planned").length,
  };
}

/** "3 entries · 1 verified" style label, or null when there is nothing. */
export function countLabel(c: { verified: number; simulation: number; planned: number }): string | null {
  const parts = [c.verified && `${c.verified} verified`, c.simulation && `${c.simulation} sim`, c.planned && `${c.planned} planned`].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

/* ── journal (MIMIR) ─────────────────────────────────────────────────── */

export interface JournalFilter {
  q: string;
  module: AsgardModuleId | "all";
  status: ExperimentStatus | "all";
  topic: string | "all";
  /** A year ("2026"), "undated" or "all". */
  date: string;
}

export const EMPTY_FILTER: JournalFilter = { q: "", module: "all", status: "all", topic: "all", date: "all" };

/** Newest first; undated (planned) entries last, alphabetically. */
export function chronological(all: readonly AsgardExperiment[]): AsgardExperiment[] {
  return [...all].sort((a, b) => {
    if (a.date && b.date) return b.date.localeCompare(a.date) || a.title.localeCompare(b.title);
    if (a.date) return -1;
    if (b.date) return 1;
    return a.title.localeCompare(b.title);
  });
}

export function filterJournal(all: readonly AsgardExperiment[], f: JournalFilter, modules: readonly AsgardModule[]): AsgardExperiment[] {
  const q = f.q.trim().toLowerCase();
  const name = (id: AsgardModuleId) => modules.find((m) => m.id === id)?.name.toLowerCase() ?? id;
  return chronological(all).filter((e) => {
    if (f.module !== "all" && !inModule(e, f.module)) return false;
    if (f.status !== "all" && e.status !== f.status) return false;
    if (f.topic !== "all" && !e.topics.includes(f.topic)) return false;
    if (f.date === "undated" && e.date) return false;
    if (f.date !== "all" && f.date !== "undated" && !e.date?.startsWith(f.date)) return false;
    if (!q) return true;
    const hay = [e.title, e.description, e.objective ?? "", name(e.module), ...e.technologies, ...e.topics].join(" ").toLowerCase();
    return q.split(/\s+/).every((w) => hay.includes(w));
  });
}

export const journalTopics = (all: readonly AsgardExperiment[]) => [...new Set(all.flatMap((e) => e.topics))].sort();
export const journalYears = (all: readonly AsgardExperiment[]) =>
  [...new Set(all.flatMap((e) => (e.date ? [e.date.slice(0, 4)] : [])))].sort().reverse();

export function formatDate(d?: string): string {
  if (!d) return "Undated";
  const [y, m, day] = d.split("-");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  if (!m) return y;
  return `${day ? `${Number(day)} ` : ""}${months[Number(m) - 1]} ${y}`;
}

/* ── YGGDRASIL ───────────────────────────────────────────────────────── */

export type TreeNodeId = AsgardModuleId | "asgard";

/**
 * Directed dependencies: `from` serves or feeds `to`. `via: "dst"` routes
 * the branch along the lane just below its target instead of just above
 * its source; `lane` nudges branches that share a lane apart.
 */
export const YGG_EDGES: readonly { from: TreeNodeId; to: TreeNodeId; label: string; via?: "dst"; lane?: number }[] = [
  { from: "asgard", to: "heimdall", label: "network fabric" },
  { from: "asgard", to: "thor", label: "compute" },
  { from: "asgard", to: "freya", label: "storage" },
  { from: "heimdall", to: "thor", label: "connects hosts" },
  { from: "thor", to: "freya", label: "mounts volumes" },
  { from: "heimdall", to: "tyr", label: "enforces access" },
  { from: "thor", to: "hermod", label: "provisions" },
  { from: "freya", to: "baldr", label: "backs up" },
  { from: "tyr", to: "hermod", label: "authorises deploys" },
  { from: "thor", to: "odin", label: "metrics" },
  { from: "thor", to: "loki", label: "system events" },
  { from: "hermod", to: "loki", label: "pipeline logs" },
  { from: "loki", to: "odin", label: "correlated alerts" },
  { from: "odin", to: "mimir", label: "findings" },
  { from: "loki", to: "mimir", label: "incident notes" },
  { from: "baldr", to: "mimir", label: "runbooks", via: "dst", lane: -10 },
];

/** Tiers from the root up: foundation, control, insight, knowledge. */
export const YGG_TIERS: readonly (readonly TreeNodeId[])[] = [["asgard"], ["heimdall", "thor", "freya"], ["tyr", "hermod", "baldr"], ["odin", "loki"], ["mimir"]];

export interface TreeLayout {
  w: number;
  h: number;
  /** Half the node box size. */
  box: { w: number; h: number };
  /** Distance between tier rows. */
  gap: number;
  nodes: Record<TreeNodeId, { x: number; y: number; tier: number }>;
}

/**
 * Columns are chosen so that a branch never passes through another node:
 * the insight tier sits between the columns below it.
 */
export function treeLayout(portrait: boolean): TreeLayout {
  const w = portrait ? 360 : 760;
  const gap = portrait ? 112 : 78;
  const h = gap * 4 + (portrait ? 64 : 60);
  const cols = portrait ? [60, 180, 300] : [150, 380, 610];
  const insight = portrait ? [120, 240] : [265, 495];
  const xs: number[][] = [[cols[1]], cols, cols, insight, [cols[1]]];
  const bottom = h - (portrait ? 32 : 28);
  const nodes = {} as TreeLayout["nodes"];
  YGG_TIERS.forEach((tier, t) => tier.forEach((id, i) => (nodes[id] = { x: xs[t][i], y: bottom - t * gap, tier: t })));
  return { w, h, box: portrait ? { w: 48, h: 17 } : { w: 78, h: 21 }, gap, nodes };
}

/** The schematic branch between two nodes, and its length (for signals). */
export function edgePath(L: TreeLayout, e: (typeof YGG_EDGES)[number]) {
  const a = L.nodes[e.from];
  const b = L.nodes[e.to];
  const bw = e.from === "asgard" ? 0 : L.box.w;
  if (a.y === b.y) {
    const dir = Math.sign(b.x - a.x);
    const x1 = a.x + dir * bw;
    const x2 = b.x - dir * L.box.w;
    return { d: `M${x1} ${a.y}H${x2}`, length: Math.abs(x2 - x1) };
  }
  const y1 = a.y - L.box.h;
  const y2 = b.y + L.box.h;
  if (a.x === b.x) return { d: `M${a.x} ${y1}V${y2}`, length: y1 - y2 };
  const lane = (e.via === "dst" ? b.y + L.gap / 2 : a.y - L.gap / 2) + (e.lane ?? 0);
  return { d: `M${a.x} ${y1}V${lane}H${b.x}V${y2}`, length: y1 - lane + Math.abs(b.x - a.x) + (lane - y2) };
}

/** Modules directly linked to `id`, split by direction. */
export function neighbours(id: TreeNodeId) {
  return {
    upstream: YGG_EDGES.filter((e) => e.to === id).map((e) => ({ id: e.from, label: e.label })),
    downstream: YGG_EDGES.filter((e) => e.from === id).map((e) => ({ id: e.to, label: e.label })),
  };
}

/* ── ~/asgard in the virtual file system ─────────────────────────────── */

/** A file-tree description the VFS turns into nodes. */
export interface FileSpec {
  name: string;
  content?: string;
  children?: FileSpec[];
  opens?: { app: "asgard"; arg?: string };
}

const list = (items?: readonly string[]) => (items?.length ? items.map((i) => `- ${i}`).join("\n") : "");

export function experimentMarkdown(e: AsgardExperiment, modules: readonly AsgardModule[]): string {
  const m = modules.find((x) => x.id === e.module);
  const section = (title: string, items?: readonly string[]) => (items?.length ? [`## ${title}`, "", list(items), ""] : []);
  return [
    `# ${e.title}`,
    "",
    `${CLASS_LABEL[entryClass(e)]} · ${STATUS_LABEL[e.status]} · ${m?.name ?? e.module}${e.date ? ` · ${formatDate(e.date)}` : ""}`,
    `Source: ${e.source.label}`,
    "",
    e.description,
    "",
    ...(e.objective ? ["## Objective", "", e.objective, ""] : []),
    ...(e.technologies.length ? ["## Technologies", "", e.technologies.join(", "), ""] : []),
    ...section("Architecture", e.architecture),
    ...section("Method", e.method),
    ...section("Testing", e.testing),
    ...section("Results", e.results),
    ...section("Challenges", e.challenges),
    ...section("Lessons learned", e.lessons),
  ].join("\n");
}

export function moduleMarkdown(m: AsgardModule, entries: readonly AsgardExperiment[]): string {
  return [
    `# ${m.name} — ${m.subtitle}`,
    "",
    m.summary,
    "",
    `Role in YGGDRASIL: ${m.role}`,
    "",
    "## Covers",
    "",
    list(m.topics),
    "",
    "## Entries",
    "",
    entries.length ? entries.map((e) => `- [${CLASS_LABEL[entryClass(e)]} · ${STATUS_LABEL[e.status]}] ${e.title}`).join("\n") : "Nothing documented yet.",
    "",
    `Open in ASGARD:  asgard open ${m.id}`,
    "",
  ].join("\n");
}

export const ASGARD_README = [
  "# ASGARD — Infrastructure Engineering Laboratory",
  "",
  "Design. Deploy. Secure. Experiment.",
  "",
  "Ten modules, one directory each. Entries are marked:",
  "  Verified    work published elsewhere in this portfolio",
  "  Simulation  an interactive demonstration on synthetic data",
  "  Planned     intended work, not yet done",
  "",
  "ISOLATED EXPERIMENTS // SIMULATED INFRASTRUCTURE",
  "Nothing here describes a real host, address or network.",
  "",
  "Try:  asgard --modules · asgard open heimdall · asgard topology · asgard journal",
  "",
].join("\n");

export function asgardTree(modules: readonly AsgardModule[], all: readonly AsgardExperiment[]): FileSpec {
  return {
    name: "asgard",
    children: [
      { name: "README.md", content: ASGARD_README, opens: { app: "asgard" } },
      ...modules.map((m) => {
        const entries = experimentsFor(m.id, all);
        const own = entries.filter((e) => e.module === m.id);
        const children: FileSpec[] = [
          { name: "README.md", content: moduleMarkdown(m, entries), opens: { app: "asgard", arg: m.id } },
          ...own.map((e) => ({ name: `${e.slug}.md`, content: experimentMarkdown(e, modules), opens: { app: "asgard" as const, arg: `${m.id}/${e.slug}` } })),
        ];
        if (m.id === "mimir") {
          children.push({
            name: "journal.md",
            content: ["# MIMIR — journal", "", ...chronological(all).map((e) => `${formatDate(e.date).padEnd(12)} ${STATUS_LABEL[e.status].padEnd(12)} ${e.title}`), ""].join("\n"),
            opens: { app: "asgard", arg: "mimir" },
          });
        }
        return { name: m.id, children };
      }),
    ],
  };
}
