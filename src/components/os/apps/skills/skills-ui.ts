import { academicDisciplines, certifications, training } from "@/data/education";
import { experience } from "@/data/experience";
import { projects } from "@/data/projects";
import { skills } from "@/data/skills";
import { EXPERIENCE_KEY, EXPERIENCE_SELECT_EVENT } from "@/os/experience-model";
import {
  DEFAULT_SKILLS_STATE,
  evidenceOf,
  linksOf,
  parseSkillsState,
  type SkillContext,
  type SkillLinks,
  type SkillsState,
} from "@/os/skills-model";
import type { Skill, SkillEvidence } from "@/types";

import type { useDesktop } from "../../DesktopProvider";
import { openAcademic } from "../education/education-ui";

/** The portfolio records skills link to. */
export const CONTEXT: SkillContext = {
  projects,
  experience,
  courses: academicDisciplines.flatMap((d) => d.courses.map((c) => ({ name: c.name, discipline: d.id }))),
  certifications,
  training,
};

const LINKS = new Map<string, SkillLinks>(skills.map((s) => [s.id, linksOf(s, CONTEXT)]));
const EVIDENCE = new Map<string, SkillEvidence[]>(skills.map((s) => [s.id, evidenceOf(LINKS.get(s.id)!)]));

export const linksFor = (s: Skill) => LINKS.get(s.id)!;
export const evidenceFor = (s: Skill) => EVIDENCE.get(s.id)!;
export const countsFor = (s: Skill) => ({ projects: LINKS.get(s.id)!.projects.length, experience: LINKS.get(s.id)!.experience.length });

/** Records a visitor sees; review-only ones need review mode. */
export const visibleSkills = (review: boolean) => (review ? skills : skills.filter((s) => !s.reviewOnly));

/* ─────────────────────────────────────────────────── persistence ── */

const KEY = "karimos.skills";

export function loadSkillsState(ids: readonly string[]): SkillsState {
  try {
    const raw = localStorage.getItem(KEY);
    return parseSkillsState(raw ? JSON.parse(raw) : null, ids);
  } catch {
    return parseSkillsState(null, ids);
  }
}

export function saveSkillsState(s: SkillsState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private mode: the view still works, unsaved */
  }
}

export { DEFAULT_SKILLS_STATE };

/* ───────────────────────────────────────────── cross-app navigation ── */

type Desktop = ReturnType<typeof useDesktop>;

export const openProject = (desktop: Desktop, slug: string, el: Element) => desktop.launch("project", { arg: slug, opener: el });

/** Opens the Experience app on a record (it listens when already open). */
export function openExperience(desktop: Desktop, id: string, el: Element) {
  try {
    localStorage.setItem(EXPERIENCE_KEY, id);
  } catch {
    /* the event below still selects it in an open window */
  }
  window.dispatchEvent(new CustomEvent(EXPERIENCE_SELECT_EVENT, { detail: id }));
  desktop.launch("experience", { opener: el });
}

/** Course → its coursework module in Education; certification and training → their popups. */
export const openCourse = (desktop: Desktop, disciplineId: string, el: Element) => openAcademic(desktop, `discipline:${disciplineId}`, el);
export const openCertification = (desktop: Desktop, id: string, el: Element) => openAcademic(desktop, `cert:${id}`, el);
export const openTraining = (desktop: Desktop, id: string, el: Element) => openAcademic(desktop, `training:${id}`, el);
