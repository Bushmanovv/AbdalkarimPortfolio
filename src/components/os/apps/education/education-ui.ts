"use client";

import { academicDisciplines, academicDocuments, certifications, education, training } from "@/data/education";
import { projects } from "@/data/projects";
import { parseAcademicArg, type AcademicArg } from "@/os/education-model";
import { placeNear, TITLE_H } from "@/os/window-manager";
import type { Project } from "@/types";

import type { useDesktop } from "../../DesktopProvider";
import { DETAIL_WIDTH, detailHeight, setDetailBounds } from "../about/detail-size";

/** The graduation project: the published project whose role says so. */
export function graduationProject(): Project | null {
  return projects.find((p) => !p.draft && /^graduation project/i.test(p.role ?? "")) ?? null;
}

/** "Gaza Sky Geeks" → "GSG", "Udacity" → "U". */
export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter((w) => w && !/^(of|and|the|&)$/i.test(w))
    .slice(0, 3)
    .map((w) => w[0].toUpperCase())
    .join("");
}

/**
 * Open the academic popup beside the element that asked for it, inside the
 * Education window (the About Me placement). On phones the window manager
 * opens it full screen.
 */
export function openAcademic(desktop: ReturnType<typeof useDesktop>, arg: string, el: Element) {
  let rect;
  if (!desktop.compact) {
    const a = el.getBoundingClientRect();
    const host = el.closest("[data-window]")?.getBoundingClientRect();
    if (host) {
      const within = { x: host.x + 8, y: host.y + TITLE_H, w: host.width - 16, h: host.height - TITLE_H - 8 };
      setDetailBounds(within);
      rect = placeNear({ x: a.x, y: a.y, w: a.width, h: a.height }, within, { w: DETAIL_WIDTH, h: detailHeight(`edu:${arg}`) }, desktop.viewport(), 14, 0.5);
    }
  }
  desktop.launch("academic", { arg, opener: el, rect, title: academicTitle(parseAcademicArg(arg)) });
}

/** The popup window's title for an argument. */
export function academicTitle(a: AcademicArg | null): string {
  if (!a) return "Education";
  switch (a.kind) {
    case "university":
      return education.institution;
    case "discipline":
      return academicDisciplines.find((d) => d.id === a.id)?.name ?? "Coursework";
    case "cert":
      return certifications.find((c) => c.id === a.id)?.title ?? "Certification";
    case "training":
      return training.find((t) => t.id === a.id)?.title ?? "Training";
    case "doc":
      return academicDocuments.find((d) => d.id === a.id)?.file ?? "Document";
    case "dir":
      return `${a.id}/`;
  }
}

