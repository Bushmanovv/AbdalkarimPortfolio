/**
 * KARIM.OS — PROJECTS GALLERY MODEL
 * =================================
 *
 * How the desktop Projects app groups and filters `data/projects.ts`. The
 * data stays the single source (the terminal, the file system and the
 * standalone pages read the same list); this only decides presentation.
 *
 *  - Selected work: the projects marked `featured`.
 *  - Labs and experiments: every other published project.
 *  - Filters group the data's own domains into four broad areas. A filter
 *    that would be empty is not offered (there is no infrastructure project
 *    in the data yet, so there is no Infrastructure filter).
 *
 * Pure: no DOM, no React (tests/projects-gallery.test.ts).
 */
import type { Domain, Project } from "../types/index.ts";

export type GalleryFilterId = "all" | "software" | "hardware" | "ai";

export interface GalleryFilter {
  id: GalleryFilterId;
  label: string;
  /** Domains that place a project in this area; empty = everything. */
  domains: readonly Domain[];
}

export const GALLERY_FILTERS: readonly GalleryFilter[] = [
  { id: "all", label: "All", domains: [] },
  { id: "software", label: "Software", domains: ["software"] },
  { id: "hardware", label: "Hardware", domains: ["digital-design", "verification", "embedded"] },
  { id: "ai", label: "AI & ML", domains: ["ai", "computer-vision"] },
];

export function isGalleryFilter(value: unknown): value is GalleryFilterId {
  return GALLERY_FILTERS.some((f) => f.id === value);
}

export function inFilter(project: Project, id: GalleryFilterId): boolean {
  const filter = GALLERY_FILTERS.find((f) => f.id === id);
  if (!filter || filter.domains.length === 0) return true;
  return project.category.some((d) => filter.domains.includes(d));
}

/** The areas a project belongs to, in filter order ("AI & ML · Hardware"). */
export function areasOf(project: Project): string[] {
  return GALLERY_FILTERS.filter((f) => f.domains.length > 0 && inFilter(project, f.id)).map((f) => f.label);
}

/** Filters that have at least one project; "All" always. */
export function availableFilters(list: readonly Project[]): GalleryFilter[] {
  return GALLERY_FILTERS.filter((f) => f.id === "all" || list.some((p) => !p.draft && inFilter(p, f.id)));
}

export interface GalleryView {
  selected: Project[];
  labs: Project[];
}

/** Published projects for one filter, split into selected work and labs, in data order. */
export function galleryView(list: readonly Project[], id: GalleryFilterId): GalleryView {
  const shown = list.filter((p) => !p.draft && inFilter(p, id));
  return { selected: shown.filter((p) => p.featured), labs: shown.filter((p) => !p.featured) };
}

/** "Status only when meaningful": nothing for finished work. */
export function statusLabel(project: Project): string | null {
  if (project.status === "in-development") return "In development";
  if (project.status === "planned") return "Planned";
  return null;
}

const KEEP = /^(AI|RAG|LLM|ML|UVM|RTL|CPU|DUT|SoC|APB|EEG|ESP32|RISC-V|I\/O)$/;

/**
 * The data's uppercase category labels in natural case, for display:
 * "AI · SIGNAL PROCESSING · EMBEDDED" → "AI · Signal processing · Embedded".
 */
export function naturalCase(label: string): string {
  return label
    .split(" · ")
    .map((part) =>
      part
        .split(" ")
        .map((word, i) => {
          if (KEEP.test(word)) return word;
          const lower = word.toLowerCase();
          return i === 0 ? lower.charAt(0).toUpperCase() + lower.slice(1) : lower;
        })
        .join(" "),
    )
    .join(" · ");
}
