"use client";

import type { CSSProperties } from "react";

import { cn } from "@/lib/utils";
import { disciplinesOf, statusName, statusOf, type DisciplineId, type StatusId } from "@/os/project-explorer";
import type { Accent, Project } from "@/types";

import { OsIcon, type Glyph } from "../../icons";

/** Colours, glyphs and small marks shared by the explorer and project windows. */

export const ACCENT_VAR: Record<Accent, string> = {
  green: "var(--color-term-green)",
  cyan: "var(--color-term-cyan)",
  purple: "var(--color-term-purple)",
  yellow: "var(--color-term-yellow)",
  neutral: "var(--color-fg-muted)",
};

export const DISCIPLINE_GLYPH: Record<DisciplineId, Glyph> = {
  software: "code",
  hardware: "chip",
  ai: "brain",
  networking: "server",
  systems: "server",
  embedded: "circuit",
};

export const STATUS_STYLE: Record<StatusId, { glyph: Glyph; color: string }> = {
  completed: { glyph: "check", color: "text-term-green" },
  "in-development": { glyph: "hourglass", color: "text-term-yellow" },
  planned: { glyph: "square", color: "text-fg-muted" },
};

export function DisciplineTags({ project, max = 2 }: { project: Project; max?: number }) {
  return (
    <>
      {disciplinesOf(project)
        .slice(0, max)
        .map((d) => (
          <span key={d.id} className="proj-tag shrink-0 rounded-[3px] border px-1 text-[10px] leading-[15px]" style={{ "--c": ACCENT_VAR[d.accent] } as CSSProperties}>
            {d.label}
          </span>
        ))}
    </>
  );
}

export function StatusMark({ project, className }: { project: Project; className?: string }) {
  const s = STATUS_STYLE[statusOf(project)];
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 text-[10px]", s.color, className)} data-status-mark={statusOf(project)}>
      <OsIcon name={s.glyph} size={11} />
      {statusName(project)}
    </span>
  );
}

