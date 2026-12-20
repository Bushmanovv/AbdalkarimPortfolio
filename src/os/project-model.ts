/**
 * KARIM.OS — PROJECT CASE-STUDY MODEL
 * ===================================
 *
 * Everything the Projects app needs to turn one entry of `data/projects.ts`
 * into a case study, decided here as data so it can be tested:
 *
 *  - which media, diagram, resources and demonstrations a project has
 *    (old fields like `heroImage`, `gallery`, `architecture`, `github`
 *    keep working and are folded in);
 *  - which case-study sections exist, in order (the section navigation is
 *    built from this list, so it can never point at a missing section);
 *  - previous / next project within the gallery's current filter;
 *  - a grid layout for architecture diagrams;
 *  - a content audit: what each project is missing, for review mode only.
 *
 * Pure: no DOM, no React (tests/project-model.test.ts).
 */
import type {
  ArchitectureDiagram,
  Demo,
  DiagramEdge,
  DiagramNode,
  MediaItem,
  Project,
  Resource,
} from "../types/index.ts";
import { isAppId } from "./apps.ts";
import { galleryView, type GalleryFilterId } from "./project-gallery.ts";

/* ─────────────────────────────────────────────────────────────── media ── */

/** The project's cover image, if it has a real one. */
export function coverOf(p: Project): MediaItem | null {
  if (p.cover?.src) return p.cover;
  if (p.heroImage) return { kind: "image", src: p.heroImage, alt: p.title };
  return null;
}

/** Gallery media: `media`, then legacy `gallery`, minus the cover and duplicates. */
export function mediaOf(p: Project): MediaItem[] {
  const cover = coverOf(p)?.src;
  const seen = new Set<string>(cover ? [cover] : []);
  const all: MediaItem[] = [...(p.media ?? []), ...(p.gallery ?? []).map((g) => ({ kind: "image" as const, ...g }))];
  return all.filter((m) => {
    if (!m.src || !m.alt || seen.has(m.src)) return false;
    seen.add(m.src);
    return true;
  });
}

/* ───────────────────────────────────────────────────────────── diagram ── */

/**
 * The project's system diagram. An explicit `diagram` wins. Otherwise the
 * linear `architecture` chain the project already declares is drawn as the
 * same chain, stage after stage (its own branches hang off their stage).
 * No connection is added that the data does not state.
 */
export function diagramOf(p: Project): ArchitectureDiagram | null {
  if (p.diagram?.nodes.length) return p.diagram;
  const chain = p.architecture?.nodes ?? [];
  if (chain.length < 2) return null;
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  chain.forEach((n, i) => {
    const id = `n${i}`;
    nodes.push({ id, label: n.label, detail: n.detail });
    if (i > 0) edges.push({ from: `n${i - 1}`, to: id });
    n.branches?.forEach((b, k) => {
      const bid = `${id}b${k}`;
      nodes.push({ id: bid, label: b });
      edges.push({ from: id, to: bid });
    });
  });
  return { layout: "horizontal", nodes, edges, caption: p.architecture?.caption };
}

export interface PlacedNode {
  id: string;
  col: number;
  row: number;
}

export interface DiagramLayout {
  cols: number;
  rows: number;
  nodes: PlacedNode[];
}

/**
 * Places nodes on a grid. Nodes with `at` keep their cell; the rest get a
 * column from their longest path from a source (so arrows point forward) and
 * the first free row in it. `vertical` swaps the axes.
 */
export function layoutDiagram(d: ArchitectureDiagram, orientation: "horizontal" | "vertical"): DiagramLayout {
  const ids = new Set(d.nodes.map((n) => n.id));
  const edges = d.edges.filter((e) => ids.has(e.from) && ids.has(e.to) && e.from !== e.to);
  const rank = new Map<string, number>(d.nodes.map((n) => [n.id, 0]));
  // Longest path, bounded so a cycle cannot loop forever.
  for (let pass = 0; pass < d.nodes.length; pass++) {
    let changed = false;
    for (const e of edges) {
      const r = (rank.get(e.from) ?? 0) + 1;
      if (r > (rank.get(e.to) ?? 0) && r < d.nodes.length) {
        rank.set(e.to, r);
        changed = true;
      }
    }
    if (!changed) break;
  }
  const taken = new Set<string>();
  const placed: PlacedNode[] = [];
  for (const n of d.nodes) {
    if (n.at) {
      placed.push({ id: n.id, col: n.at[0], row: n.at[1] });
      taken.add(`${n.at[0]},${n.at[1]}`);
    }
  }
  for (const n of d.nodes) {
    if (n.at) continue;
    const col = rank.get(n.id) ?? 0;
    let row = 0;
    while (taken.has(`${col},${row}`)) row++;
    taken.add(`${col},${row}`);
    placed.push({ id: n.id, col, row });
  }
  const out = orientation === "vertical" ? placed.map((n) => ({ id: n.id, col: n.row, row: n.col })) : placed;
  return {
    cols: Math.max(1, ...out.map((n) => n.col + 1)),
    rows: Math.max(1, ...out.map((n) => n.row + 1)),
    nodes: d.nodes.map((n) => out.find((o) => o.id === n.id)!),
  };
}

/** Incoming and outgoing connections of one node, for the information panel. */
export function connectionsOf(d: ArchitectureDiagram, id: string): { from: DiagramEdge[]; to: DiagramEdge[] } {
  return { from: d.edges.filter((e) => e.to === id), to: d.edges.filter((e) => e.from === id) };
}

/* ──────────────────────────────────────────────── resources and demos ── */

const SAFE_URL = /^(https:\/\/|\/(?!\/))/;

/** Working resources only: legacy fields folded in, empty or unsafe links dropped, no duplicates. */
export function resourcesOf(p: Project): Resource[] {
  const list: Resource[] = [
    ...(p.github ? [{ kind: "repository" as const, label: "Source code", href: p.github }] : []),
    ...(p.demo ? [{ kind: "demo" as const, label: "Live demo", href: p.demo }] : []),
    ...(p.report ? [{ kind: "report" as const, label: "Report", href: p.report }] : []),
    ...(p.resources ?? []),
  ];
  const seen = new Set<string>();
  return list.filter((r) => {
    const href = r.href?.trim();
    if (!href || !SAFE_URL.test(href) || seen.has(href)) return false;
    seen.add(href);
    return true;
  });
}

/** Registered demonstrations that can actually launch. */
export function demosOf(p: Project): Demo[] {
  return (p.demos ?? []).filter((d) => {
    switch (d.kind) {
      case "terminal":
        return !!d.command?.trim();
      case "app":
      case "visualization":
        return !!d.app && isAppId(d.app);
      case "video":
        return !!d.src && SAFE_URL.test(d.src);
      case "external":
        return !!d.href && d.href.startsWith("https://");
    }
  });
}

/* ──────────────────────────────────────────────────────────── sections ── */

export type SectionId =
  | "overview"
  | "problem"
  | "architecture"
  | "approach"
  | "specifications"
  | "results"
  | "media"
  | "challenges"
  | "resources";

export const SECTION_LABELS: Record<SectionId, string> = {
  overview: "Overview",
  problem: "Problem",
  architecture: "Architecture",
  approach: "Approach",
  specifications: "Specifications",
  results: "Results",
  media: "Media",
  challenges: "Challenges",
  resources: "Resources",
};

export interface SectionOptions {
  /** Review mode shows placeholders for missing diagrams and media. */
  review?: boolean;
}

/** The case-study sections this project has content for, in reading order. */
export function sectionsOf(p: Project, o: SectionOptions = {}): SectionId[] {
  const has = (x?: unknown[]) => !!x && x.length > 0;
  const out: SectionId[] = [];
  if (has(p.overview)) out.push("overview");
  if (has(p.problem)) out.push("problem");
  if (diagramOf(p) || o.review) out.push("architecture");
  if (has(p.solution) || has(p.sections) || has(p.features)) out.push("approach");
  if (has(p.specs) || has(p.technologies) || p.role) out.push("specifications");
  if (has(p.metrics) || has(p.results)) out.push("results");
  if (mediaOf(p).length || demosOf(p).length || o.review) out.push("media");
  if (has(p.challenges)) out.push("challenges");
  if (resourcesOf(p).length) out.push("resources");
  return out;
}

/* ─────────────────────────────────────────────────────── prev / next ── */

/** The gallery's reading order for a filter: selected work, then labs. */
export function galleryOrder(list: readonly Project[], filter: GalleryFilterId): Project[] {
  const v = galleryView(list, filter);
  return [...v.selected, ...v.labs];
}

/**
 * Previous and next project around `slug`, in the gallery order of the
 * current filter (falling back to "all" when the project is not in it).
 * Both are null when there is only one project.
 */
export function neighbours(
  list: readonly Project[],
  slug: string,
  filter: GalleryFilterId,
): { prev: Project | null; next: Project | null } {
  let order = galleryOrder(list, filter);
  if (!order.some((p) => p.slug === slug)) order = galleryOrder(list, "all");
  const i = order.findIndex((p) => p.slug === slug);
  if (i < 0 || order.length < 2) return { prev: null, next: null };
  return { prev: order[(i - 1 + order.length) % order.length], next: order[(i + 1) % order.length] };
}

/** "PROJECT_01"… — a stable identifier from the project's place in the data. */
export function projectCode(list: readonly Project[], slug: string): string {
  const i = list.filter((p) => !p.draft).findIndex((p) => p.slug === slug);
  return `PROJECT_${String(i < 0 ? 0 : i + 1).padStart(2, "0")}`;
}

/* ──────────────────────────────────────────────────────────── audit ── */

export interface AuditItem {
  /** Short, stable key (for tests and the report). */
  key: string;
  message: string;
}

/**
 * What a project is missing, for the review panel and the content report.
 * Messages describe gaps only; they never contain private notes.
 */
export function auditProject(p: Project): AuditItem[] {
  const out: AuditItem[] = [];
  const add = (key: string, message: string) => out.push({ key, message });
  if (!coverOf(p)) add("cover", "No cover image (the placeholder is shown).");
  if (!mediaOf(p).length) add("media", "No gallery media: photos, screenshots or a video.");
  if (!diagramOf(p)) add("diagram", "No architecture data for a diagram.");
  if (!p.overview?.length) add("overview", "No overview text.");
  if (!p.github) add("repository", "No public repository link.");
  if (!demosOf(p).length && !p.demo) add("demo", "No demonstration registered.");
  if (!p.year) add("dates", "No dates.");
  if (p.status && p.status !== "completed" && !p.statusNote) add("status", "Unfinished, but no status note.");
  for (const e of p.diagram?.edges ?? []) if (e.review) add("diagram-edge", `Diagram connection ${e.from} → ${e.to} needs confirmation: ${e.review}`);
  for (const m of p.metrics ?? []) if (m.review) add("metric", `Metric "${m.value} ${m.label}" needs verification: ${m.review}`);
  if (p.report === "") add("report", "Report link is empty (file not available).");
  return out;
}
