/**
 * KARIM.OS — EXPERIENCE MODEL
 * ===========================
 *
 * How the Experience app orders and presents `data/experience.ts`: most
 * recent start first (ties keep the data's order), the record count, logo
 * placeholders, related projects that really exist, and the remembered
 * selection. Pure: no DOM, no React (tests/experience.test.ts).
 */
import type { ExperienceItem, Project } from "../types/index.ts";

/** "2026-10" → 2026 × 12 + 9; "2023" → 2023 × 12. */
export function startKey(e: Pick<ExperienceItem, "start">): number {
  const m = /^(\d{4})(?:-(\d{2}))?$/.exec(e.start);
  if (!m) return -1;
  return Number(m[1]) * 12 + (m[2] ? Number(m[2]) - 1 : 0);
}

/** Most recent start first; stable, so ties keep the data's order. */
export function careerOrder<T extends Pick<ExperienceItem, "start">>(list: readonly T[]): T[] {
  return list
    .map((e, i) => ({ e, i }))
    .sort((a, b) => startKey(b.e) - startKey(a.e) || a.i - b.i)
    .map((x) => x.e);
}

export const recordLabel = (n: number) => `${n} ${n === 1 ? "record" : "records"}`;

/** The default selection: the most recent position. */
export const defaultId = (list: readonly ExperienceItem[]) => careerOrder(list)[0]?.id ?? "";

/** A saved id is used only while it still names a record. */
export function selectedId(list: readonly ExperienceItem[], saved: unknown): string {
  return typeof saved === "string" && list.some((e) => e.id === saved) ? saved : defaultId(list);
}

const MINOR = new Set(["of", "and", "the", "&", "for"]);

/**
 * Initials for the logo placeholder: the first letters of the first two
 * significant words ("Bank of Palestine" → "BP"). The freelance position
 * has no company and shows a code glyph instead (`null`).
 */
export function initials(e: Pick<ExperienceItem, "company">): string | null {
  if (/^self-employed$/i.test(e.company)) return null;
  const words = e.company.split(/\s+/).filter((w) => w && !MINOR.has(w.toLowerCase()));
  return words
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
}

/** Related projects that exist and are published, in the entry's order. */
export function relatedProjects(e: Pick<ExperienceItem, "projects">, projects: readonly Project[]): Project[] {
  return (e.projects ?? []).map((slug) => projects.find((p) => p.slug === slug && !p.draft)).filter((p): p is Project => !!p);
}

/** Verified resources: https or site paths only. */
export function resourcesOf(e: Pick<ExperienceItem, "resources">) {
  return (e.resources ?? []).filter((r) => /^(https:\/\/|\/(?!\/))/.test(r.href.trim()));
}

/** Remembered selection (localStorage) and the event other apps send to change it. */
export const EXPERIENCE_KEY = "karimos.experience-selected";
export const EXPERIENCE_SELECT_EVENT = "karimos:experience-select";
