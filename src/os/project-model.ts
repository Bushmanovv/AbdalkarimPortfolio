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
  Challenge,
  Demo,
  DiagramEdge,
  DiagramNode,
  MediaItem,
  Metric,
  Project,
  Resource,
  ResultChart,
  Spec,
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

/**
 * The diagram as visitors see it: a connection marked `review` is inferred
 * rather than stated, so it is left out (review mode draws it, flagged).
 */
export function publicDiagram(d: ArchitectureDiagram): ArchitectureDiagram {
  return d.edges.some((e) => e.review) ? { ...d, edges: d.edges.filter((e) => !e.review) } : d;
}

/**
 * The overview's compact diagram: each group becomes one node (the
 * Raspberry Pi with its processing stages inside), carrying its members'
 * technologies, configuration and details for the inspector. Positions are
 * recomputed as one main chain; a source that only feeds a node already on
 * the chain (a phone editing settings) sits beside it.
 */
export function collapseGroups(d: ArchitectureDiagram): ArchitectureDiagram {
  if (!d.groups?.length) return d;
  const groupOf = new Map(d.nodes.filter((n) => n.group).map((n) => [n.id, n.group!]));
  const nodes: DiagramNode[] = [];
  for (const n of d.nodes) {
    if (!n.group) {
      nodes.push({ ...n, at: undefined });
      continue;
    }
    if (nodes.some((x) => x.id === n.group)) continue;
    const members = d.nodes.filter((m) => m.group === n.group);
    const label = d.groups.find((g) => g.id === n.group)?.label ?? n.group;
    nodes.push({
      id: n.group,
      label,
      detail: `${members.length} processing stages`,
      kind: "stage",
      description: `Hosts ${members.map((m) => m.label.toLowerCase()).join(" → ")}.`,
      tech: [...new Set(members.flatMap((m) => m.tech ?? []))],
      config: members.flatMap((m) => m.config ?? []),
      details: [...members.map((m) => (m.detail ? `${m.label} — ${m.detail}` : m.label)), ...members.flatMap((m) => m.details ?? [])],
    });
  }
  const seen = new Set<string>();
  const edges: DiagramEdge[] = [];
  for (const e of d.edges) {
    const from = groupOf.get(e.from) ?? e.from;
    const to = groupOf.get(e.to) ?? e.to;
    if (from === to || seen.has(`${from}>${to}`)) continue;
    seen.add(`${from}>${to}`);
    edges.push({ ...e, from, to });
  }
  // Ranks along the main chain; side sources take their target's rank.
  const incoming = (id: string) => edges.filter((e) => e.to === id);
  const side = new Set(
    nodes
      .filter((n) => {
        const out = edges.filter((e) => e.from === n.id);
        return !incoming(n.id).length && out.length === 1 && incoming(out[0].to).length > 1;
      })
      .map((n) => n.id),
  );
  const chainEdges = edges.filter((e) => !side.has(e.from));
  const rank = new Map(nodes.map((n) => [n.id, 0]));
  for (let pass = 0; pass < nodes.length; pass++) {
    let changed = false;
    for (const e of chainEdges) {
      const r = rank.get(e.from)! + 1;
      if (r > rank.get(e.to)! && r < nodes.length) {
        rank.set(e.to, r);
        changed = true;
      }
    }
    if (!changed) break;
  }
  for (const id of side) rank.set(id, rank.get(edges.find((e) => e.from === id)!.to)!);
  const used = new Set<string>();
  const placed = nodes.map((n) => {
    const col = rank.get(n.id)!;
    let row = side.has(n.id) ? 1 : 0;
    while (used.has(`${col},${row}`)) row++;
    used.add(`${col},${row}`);
    return { ...n, at: [col, row] as [number, number] };
  });
  return { ...d, groups: [], nodes: placed, edges };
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
  | "architecture"
  | "approach"
  | "specifications"
  | "results"
  | "media"
  | "challenges"
  | "resources";

export const SECTION_LABELS: Record<SectionId, string> = {
  overview: "Overview",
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

/**
 * The case study's tabs, in order. Overview is the project's dashboard and
 * is always there; every other tab exists only when its data does. The
 * Problem text has no tab of its own: it opens the Overview and the
 * Approach.
 */
export function sectionsOf(p: Project, o: SectionOptions = {}): SectionId[] {
  const has = (x?: unknown[]) => !!x && x.length > 0;
  const out: SectionId[] = ["overview"];
  if (diagramOf(p) || o.review) out.push("architecture");
  if (has(p.problem) || has(p.solution) || has(p.sections) || has(p.features)) out.push("approach");
  if (has(p.specs) || has(p.technologies) || p.role) out.push("specifications");
  if (metricsFor(p, !!o.review).length || has(p.results) || chartsFor(p, !!o.review).length) out.push("results");
  if (mediaOf(p).length || demosOf(p).length || o.review) out.push("media");
  if (has(p.challenges)) out.push("challenges");
  if (resourcesOf(p).length || (o.review && missingResources(p).length)) out.push("resources");
  return out;
}

/* ─────────────────────────────────────────────── verified content only ── */

/**
 * Metrics a visitor may see: an unconfirmed figure (`review`) is never
 * published as fact. Review mode shows every metric, flagged.
 */
export function metricsFor(p: Project, review: boolean): Metric[] {
  return (p.metrics ?? []).filter((m) => review || !m.review);
}

export function chartsFor(p: Project, review: boolean): ResultChart[] {
  return (p.charts ?? []).filter((c) => c.bars.length && (review || !c.review));
}

/**
 * The overview's "Key details": specs marked `key`, otherwise the first
 * specs, otherwise the publishable metrics.
 */
export function keyDetails(p: Project, review = false, max = 5): Spec[] {
  const specs = p.specs ?? [];
  const keyed = specs.filter((s) => s.key);
  if (keyed.length) return keyed.slice(0, max);
  if (specs.length) return specs.slice(0, max);
  return metricsFor(p, review)
    .slice(0, max)
    .map((m) => ({ label: m.label, value: m.value }));
}

/** A challenge as one sentence block (string challenges unchanged). */
export function challengeText(c: string | Challenge): string {
  return typeof c === "string" ? c : [c.problem, c.decision, c.outcome].filter(Boolean).join(" ");
}

/** Short form for the overview: the first sentence. */
export function firstSentence(text: string): string {
  const m = /^(.+?[.!?])(\s|$)/.exec(text.replace(/`/g, ""));
  return (m ? m[1] : text).trim();
}

/** Resources the project mentions but cannot link yet (review mode only). */
export function missingResources(p: Project): string[] {
  const out: string[] = [];
  if (p.report === "") out.push("Project report (file not available)");
  if (p.github === "") out.push("Source repository (not public)");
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

/**
 * Previous and next around `slug` in an explicit order (the explorer's
 * current, filtered and sorted list). Falls back to the published data
 * order when the project is not in it. Wraps.
 */
export function neighboursIn(
  list: readonly Project[],
  order: readonly string[],
  slug: string,
): { prev: Project | null; next: Project | null } {
  const pub = list.filter((p) => !p.draft);
  let seq = order.map((s) => pub.find((p) => p.slug === s)).filter((p): p is Project => !!p);
  if (!seq.some((p) => p.slug === slug)) seq = pub;
  const i = seq.findIndex((p) => p.slug === slug);
  if (i < 0 || seq.length < 2) return { prev: null, next: null };
  return { prev: seq[(i - 1 + seq.length) % seq.length], next: seq[(i + 1) % seq.length] };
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
  if (!p.specs?.length) add("specs", "No technical specifications.");
  if (!p.metrics?.length && !p.results?.length) add("results", "No results or measurements.");
  if (!demosOf(p).length && !p.demo) add("demo", "No demonstration registered.");
  if (!p.year) add("dates", "No dates.");
  if (p.status && p.status !== "completed" && !p.statusNote) add("status", "Unfinished, but no status note.");
  for (const e of p.diagram?.edges ?? []) if (e.review) add("diagram-edge", `Diagram connection ${e.from} → ${e.to} needs confirmation: ${e.review}`);
  for (const m of p.metrics ?? []) if (m.review) add("metric", `Metric "${m.value} ${m.label}" needs verification: ${m.review}`);
  if (p.report === "") add("report", "Report link is empty (file not available).");
  return out;
}
