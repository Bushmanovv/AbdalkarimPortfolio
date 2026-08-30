import type { Domain, ExperienceItem, Project } from "@/types";

/**
 * FOCUS MODES
 * ===========
 *
 * A focus is a lens, not a filter. `?focus=dv` moves digital-verification work
 * to the front of every listing and marks it as the reason — it never removes
 * a project, an employer or a skill from the page. A visitor who arrived on a
 * DV link can still scroll into the AI work, and vice versa.
 *
 * That distinction is deliberate: the site has one identity (computer
 * engineer) shown from whichever angle the reader came in at. Hiding content
 * per audience would turn one portfolio into four partial ones.
 */

export type FocusId = "all" | "ai" | "dv" | "embedded";

export interface FocusMode {
  id: FocusId;
  label: string;
  /** Shown in the focus bar when the mode is active. */
  note: string;
  /** Domains promoted to the front, strongest first. */
  domains: readonly Domain[];
  /** Employers promoted to the front of the experience timeline. */
  companies: readonly string[];
}

export const FOCUS_MODES: readonly FocusMode[] = [
  {
    id: "all",
    label: "ALL",
    note: "Everything, in its authored order.",
    domains: [],
    companies: [],
  },
  {
    id: "ai",
    label: "AI / ML",
    note: "AI, machine learning and computer vision work first.",
    domains: ["ai", "computer-vision"],
    companies: ["Progineer Technologies", "Self-Employed"],
  },
  {
    id: "dv",
    label: "DIGITAL / DV",
    note: "Verification, RTL design and hardware work first.",
    domains: ["verification", "digital-design"],
    companies: ["Orion VLSI Technologies"],
  },
  {
    id: "embedded",
    label: "EMBEDDED",
    note: "Embedded systems and hardware/software integration first.",
    domains: ["embedded", "digital-design"],
    companies: ["Orion VLSI Technologies"],
  },
] as const;

export const DEFAULT_FOCUS: FocusId = "all";

const FOCUS_IDS: readonly string[] = FOCUS_MODES.map((f) => f.id);

export function isFocusId(value: string | null | undefined): value is FocusId {
  return typeof value === "string" && FOCUS_IDS.includes(value);
}

export function getFocus(value: string | null | undefined): FocusMode {
  const id = isFocusId(value) ? value : DEFAULT_FOCUS;
  return FOCUS_MODES.find((f) => f.id === id) ?? FOCUS_MODES[0];
}

/**
 * Lower rank sorts earlier. A project matching the focus's strongest domain
 * ranks 0, its second domain 1, and everything else lands past the end of the
 * list — still present, just after the work the visitor came for.
 */
function domainRank(categories: readonly Domain[], focus: FocusMode): number {
  if (focus.domains.length === 0) return 0;
  for (let i = 0; i < focus.domains.length; i += 1) {
    if (categories.includes(focus.domains[i])) return i;
  }
  return focus.domains.length;
}

/**
 * Stable focus ordering: reorders by relevance while preserving the authored
 * sequence inside each rank, so `focus=all` is a no-op and every other mode is
 * a predictable rotation rather than a reshuffle.
 */
export function orderProjects<T extends Project>(
  items: readonly T[],
  focus: FocusMode,
): T[] {
  if (focus.domains.length === 0) return [...items];
  return items
    .map((item, index) => ({ item, index, rank: domainRank(item.category, focus) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.item);
}

/** True when a project is what the current focus is asking to see. */
export function matchesFocus(project: Project, focus: FocusMode): boolean {
  if (focus.domains.length === 0) return false;
  return focus.domains.some((d) => project.category.includes(d));
}

export function orderExperience<T extends ExperienceItem>(
  items: readonly T[],
  focus: FocusMode,
): T[] {
  if (focus.companies.length === 0) return [...items];
  return items
    .map((item, index) => ({
      item,
      index,
      rank: focus.companies.includes(item.company) ? 0 : 1,
    }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.item);
}

export function matchesExperienceFocus(
  item: ExperienceItem,
  focus: FocusMode,
): boolean {
  return focus.companies.includes(item.company);
}
