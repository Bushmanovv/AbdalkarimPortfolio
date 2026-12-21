/**
 * KARIM.OS — PROJECTS EXPLORER MODEL
 * ==================================
 *
 * How the Projects Explorer groups, filters, sorts and counts the entries of
 * `data/projects.ts`. Every number the explorer shows (sidebar counts and
 * `projects --stats`) is computed here from the data; nothing is hard-coded.
 *
 *  - Collections: Selected work (`featured`), Labs (coursework and team or
 *    professional builds: an `academic` domain or a stated `role`) and
 *    Experiments (the remaining personal builds). A project's `collection`
 *    field overrides the rule.
 *  - Disciplines group the data's domains into six areas. A project's first
 *    domain decides its primary discipline, which colours its card.
 *  - Filters combine: one collection AND any of the chosen disciplines AND
 *    any of the chosen statuses AND the search text.
 *
 * Pure: no DOM, no React (tests/projects-explorer.test.ts).
 */
import type { Accent, Domain, Project, ProjectStatus } from "../types/index.ts";

/* ─────────────────────────────────────────────────────── collections ── */

export type CollectionId = "all" | "selected" | "labs" | "experiments";

export const COLLECTIONS: readonly { id: CollectionId; label: string }[] = [
  { id: "all", label: "All Projects" },
  { id: "selected", label: "Selected Work" },
  { id: "labs", label: "Labs" },
  { id: "experiments", label: "Experiments" },
];

export function collectionOf(p: Project): Exclude<CollectionId, "all"> {
  if (p.collection) return p.collection;
  if (p.featured) return "selected";
  return p.category.includes("academic") || p.role ? "labs" : "experiments";
}

/* ─────────────────────────────────────────────────────── disciplines ── */

export type DisciplineId = "software" | "hardware" | "ai" | "networking" | "systems" | "embedded";

export interface ExplorerDiscipline {
  id: DisciplineId;
  label: string;
  accent: Accent;
  domains: readonly Domain[];
}

/**
 * Software and networking: cyan. Infrastructure and systems: green.
 * Hardware, RTL and embedded: yellow. AI and machine learning: purple.
 * Networking and Systems have no domain in the data yet, so they count 0
 * until a project is tagged with them.
 */
export const DISCIPLINES: readonly ExplorerDiscipline[] = [
  { id: "software", label: "Software", accent: "cyan", domains: ["software"] },
  { id: "hardware", label: "Hardware", accent: "yellow", domains: ["digital-design", "verification"] },
  { id: "ai", label: "AI & ML", accent: "purple", domains: ["ai", "computer-vision"] },
  { id: "networking", label: "Networking", accent: "cyan", domains: ["networking"] },
  { id: "systems", label: "Systems", accent: "green", domains: ["systems"] },
  { id: "embedded", label: "Embedded", accent: "yellow", domains: ["embedded"] },
];

const byDomain = (d: Domain) => DISCIPLINES.find((x) => x.domains.includes(d));

/** The project's disciplines, primary first, each once. */
export function disciplinesOf(p: Project): ExplorerDiscipline[] {
  const out: ExplorerDiscipline[] = [];
  for (const d of p.category) {
    const x = byDomain(d);
    if (x && !out.includes(x)) out.push(x);
  }
  return out;
}

export function primaryDiscipline(p: Project): ExplorerDiscipline | null {
  return disciplinesOf(p)[0] ?? null;
}

/** Card and window accent: the primary discipline's colour. */
export function accentOf(p: Project): Accent {
  return primaryDiscipline(p)?.accent ?? "green";
}

/* ─────────────────────────────────────────────────────────── status ── */

export type StatusId = ProjectStatus;

export const STATUSES: readonly { id: StatusId; label: string }[] = [
  { id: "completed", label: "Completed" },
  { id: "in-development", label: "In Progress" },
  { id: "planned", label: "Planned" },
];

/** Absent status means finished work (see `Project.status`). */
export const statusOf = (p: Project): StatusId => p.status ?? "completed";

export const statusName = (p: Project) => STATUSES.find((s) => s.id === statusOf(p))!.label;

/* ───────────────────────────────────────────────────────────── names ── */

/** The name shown on cards and window titles ("NeuroGrasp"). */
export const displayName = (p: Project) => p.name ?? p.shortTitle ?? p.title;

/** The path shown in a project window's title bar. */
export const projectPath = (slug: string) => `~/projects/${slug}`;

/** The short technical line under the name. */
export function subtitleOf(p: Project): string {
  if (p.name && p.shortTitle && p.shortTitle !== p.name) return p.shortTitle;
  if (p.shortTitle && p.title !== p.shortTitle) return p.title;
  return "";
}

/* ─────────────────────────────────────────────────────────── filters ── */

export interface ExplorerQuery {
  collection: CollectionId;
  disciplines: DisciplineId[];
  statuses: StatusId[];
  search: string;
}

export type SortId = "recent" | "name" | "status";

export const SORTS: readonly { id: SortId; label: string }[] = [
  { id: "recent", label: "Recent" },
  { id: "name", label: "Name" },
  { id: "status", label: "Status" },
];

export const EMPTY_QUERY: ExplorerQuery = { collection: "all", disciplines: [], statuses: [], search: "" };

/** Published projects only (drafts never appear). */
export const published = (list: readonly Project[]) => list.filter((p) => !p.draft);

function haystack(p: Project): string {
  return [p.name, p.title, p.shortTitle, p.description, p.categoryLabel, ...p.technologies, ...(p.tags ?? []), ...disciplinesOf(p).map((d) => d.label)]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

/** Every word of the search must appear somewhere in the project. */
export function matchesSearch(p: Project, search: string): boolean {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = haystack(p);
  return words.every((w) => text.includes(w));
}

export function matches(p: Project, q: ExplorerQuery): boolean {
  if (q.collection !== "all" && collectionOf(p) !== q.collection) return false;
  if (q.disciplines.length && !disciplinesOf(p).some((d) => q.disciplines.includes(d.id))) return false;
  if (q.statuses.length && !q.statuses.includes(statusOf(p))) return false;
  return matchesSearch(p, q.search);
}

export const isFiltered = (q: ExplorerQuery) =>
  q.collection !== "all" || q.disciplines.length > 0 || q.statuses.length > 0 || q.search.trim() !== "";

/* ──────────────────────────────────────────────────────────── sorting ── */

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/**
 * When a project ended (or its latest stated date), as year × 12 + month.
 * "Sep 2025 – Jul 2026" → Jul 2026; "Aug – Nov 2025" → Nov 2025; "2025" →
 * Jan 2025. No date: -1 (sorted last). Unfinished work counts as current.
 */
export function dateKey(p: Project): number {
  const s = (p.year ?? "").toLowerCase();
  const years = [...s.matchAll(/\b(19|20)\d{2}\b/g)];
  if (!years.length) return -1;
  const last = years[years.length - 1];
  // A month written directly before that year ("Jul 2026", "Aug – Nov 2025").
  const month = /\b([a-z]{3})[a-z]*\.?\s*$/.exec(s.slice(0, last.index))?.[1];
  const m = Math.max(0, MONTHS.indexOf(month ?? ""));
  return Number(last[0]) * 12 + m;
}

const STATUS_ORDER: Record<StatusId, number> = { "in-development": 0, completed: 1, planned: 2 };

/** Stable sort; ties keep the data's own order. */
export function sortProjects(list: readonly Project[], sort: SortId): Project[] {
  const order = new Map(list.map((p, i) => [p.slug, i]));
  const cmp: Record<SortId, (a: Project, b: Project) => number> = {
    recent: (a, b) => {
      const ka = statusOf(a) === "in-development" ? Infinity : dateKey(a);
      const kb = statusOf(b) === "in-development" ? Infinity : dateKey(b);
      return kb === ka ? 0 : kb > ka ? 1 : -1;
    },
    name: (a, b) => displayName(a).localeCompare(displayName(b), "en", { sensitivity: "base" }),
    status: (a, b) => STATUS_ORDER[statusOf(a)] - STATUS_ORDER[statusOf(b)],
  };
  return [...list].sort((a, b) => cmp[sort](a, b) || order.get(a.slug)! - order.get(b.slug)!);
}

/** The explorer's visible list. */
export function explore(list: readonly Project[], q: ExplorerQuery, sort: SortId): Project[] {
  return sortProjects(
    published(list).filter((p) => matches(p, q)),
    sort,
  );
}

/* ────────────────────────────────────────────────────────────── counts ── */

export interface ExplorerCounts {
  collections: Record<CollectionId, number>;
  disciplines: Record<DisciplineId, number>;
  statuses: Record<StatusId, number>;
}

/** Sidebar counts over the whole published inventory. */
export function counts(list: readonly Project[]): ExplorerCounts {
  const all = published(list);
  const c = { all: all.length, selected: 0, labs: 0, experiments: 0 } as Record<CollectionId, number>;
  const d = Object.fromEntries(DISCIPLINES.map((x) => [x.id, 0])) as Record<DisciplineId, number>;
  const s = Object.fromEntries(STATUSES.map((x) => [x.id, 0])) as Record<StatusId, number>;
  for (const p of all) {
    c[collectionOf(p)]++;
    for (const x of disciplinesOf(p)) d[x.id]++;
    s[statusOf(p)]++;
  }
  return { collections: c, disciplines: d, statuses: s };
}

/** `projects --stats`. */
export function stats(list: readonly Project[]) {
  const { collections, statuses } = counts(list);
  return [
    { label: "Total", value: collections.all },
    { label: "Completed", value: statuses.completed },
    { label: "In Progress", value: statuses["in-development"] },
    { label: "Planned", value: statuses.planned },
  ];
}

/* ─────────────────────────────────────────────────── saved explorer ── */

export interface ExplorerState {
  query: ExplorerQuery;
  sort: SortId;
  view: "grid" | "list";
}

export const DEFAULT_EXPLORER: ExplorerState = { query: EMPTY_QUERY, sort: "recent", view: "grid" };

/** Accepts a saved explorer state only if every value is one it knows. */
export function parseExplorer(raw: unknown): ExplorerState {
  if (!raw || typeof raw !== "object") return DEFAULT_EXPLORER;
  const r = raw as Record<string, unknown>;
  const q = (r.query ?? {}) as Record<string, unknown>;
  const ids = <T extends string>(v: unknown, ok: readonly { id: T }[]) =>
    Array.isArray(v) ? (v.filter((x) => ok.some((o) => o.id === x)) as T[]) : [];
  return {
    query: {
      collection: COLLECTIONS.some((c) => c.id === q.collection) ? (q.collection as CollectionId) : "all",
      disciplines: ids(q.disciplines, DISCIPLINES),
      statuses: ids(q.statuses, STATUSES),
      search: typeof q.search === "string" ? q.search.slice(0, 120) : "",
    },
    sort: SORTS.some((s) => s.id === r.sort) ? (r.sort as SortId) : "recent",
    view: r.view === "list" ? "list" : "grid",
  };
}
