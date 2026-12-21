"use client";

import type { CSSProperties, KeyboardEvent } from "react";

import { displayName } from "@/os/project-explorer";
import { disciplineInfo, mapLayout, relatedOf, SKILL_DISCIPLINES, type MapNode } from "@/os/skills-model";
import type { Skill, SkillDisciplineId } from "@/types";

import { useDesktop } from "../../DesktopProvider";
import { linksFor, openCertification, openCourse, openExperience, openProject, openTraining } from "./skills-ui";

/**
 * Skill Map: a focus graph around the selected technology. Disciplines
 * above, related technologies left, projects right, roles and education
 * below; every line is a link that exists in the data. Clicking a
 * technology re-centres the map; anything else opens its record.
 */
export function SkillMap({
  skill,
  all,
  portrait,
  onSelect,
  onDiscipline,
}: {
  skill: Skill;
  all: readonly Skill[];
  portrait: boolean;
  onSelect: (id: string) => void;
  onDiscipline: (id: SkillDisciplineId) => void;
}) {
  const desktop = useDesktop();
  const layout = mapLayout({ skill, related: relatedOf(skill, all), links: linksFor(skill), projectName: displayName }, portrait);

  const activate = (n: MapNode, el: Element) => {
    if (!n.target) return;
    switch (n.kind) {
      case "skill":
        return onSelect(n.target);
      case "discipline":
        return n.target !== "general" && onDiscipline(n.target as SkillDisciplineId);
      case "project":
        return openProject(desktop, n.target, el);
      case "experience":
        return openExperience(desktop, n.target, el);
      case "course":
        return openCourse(desktop, n.target, el);
      case "cert":
        return openCertification(desktop, n.target, el);
      case "training":
        return openTraining(desktop, n.target, el);
    }
  };

  const onKey = (e: KeyboardEvent<SVGGElement>, n: MapNode) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      activate(n, e.currentTarget);
    }
  };

  const interactive = (n: MapNode) => n.kind !== "center" && n.kind !== "more" && !(n.kind === "discipline" && n.target === "general");

  return (
    <div data-skill-map={skill.id}>
      <svg
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="block h-auto w-full"
        role="group"
        aria-label={`Relationships of ${skill.name}`}
        style={{ maxHeight: portrait ? undefined : "min(62vh, 560px)" }}
      >
        <defs>
          <pattern id="sk-dots" width="22" height="22" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="0.9" fill="rgb(255 255 255 / 0.08)" />
          </pattern>
        </defs>
        <rect width={layout.width} height={layout.height} fill="url(#sk-dots)" />
        {layout.edges.map((e) => (
          <path key={e.key} d={e.d} fill="none" stroke={e.color} strokeOpacity={0.5} strokeWidth={1.4} className="sk-edge" />
        ))}
        {layout.labels.map((l) => (
          <text key={l.text} x={l.x} y={l.y} textAnchor={l.anchor} fontSize={11.5} letterSpacing="0.12em" fill="rgb(255 255 255 / 0.45)">
            {l.text}
          </text>
        ))}
        {layout.nodes.map((n) => {
          const live = interactive(n);
          const center = n.kind === "center";
          return (
            <g
              key={n.key}
              className={live ? "sk-node cursor-pointer" : undefined}
              style={{ "--c": n.color } as CSSProperties}
              role={live ? "button" : undefined}
              tabIndex={live ? 0 : undefined}
              aria-label={live ? `${n.label}${n.sub && n.kind !== "skill" ? ` — ${n.sub}` : ""}` : undefined}
              onClick={live ? (e) => activate(n, e.currentTarget) : undefined}
              onKeyDown={live ? (e) => onKey(e, n) : undefined}
              data-map-node={n.kind}
              data-target={n.target}
            >
              {n.kind === "more" ? (
                <text x={n.x + 4} y={n.y + 15} fontSize={12} fill={n.color}>
                  {n.label}
                </text>
              ) : (
                <>
                  <rect
                    x={n.x}
                    y={n.y}
                    width={n.w}
                    height={n.h}
                    rx={center ? 8 : 5}
                    fill={center ? `color-mix(in srgb, ${n.color} 16%, #090c0b)` : "#090c0b"}
                    stroke={n.color}
                    strokeOpacity={center ? 1 : 0.75}
                    strokeWidth={center ? 2 : 1.2}
                  />
                  {center ? (
                    <>
                      <text x={n.x + n.w / 2} y={n.y + 38} textAnchor="middle" fontSize={28} fontWeight={600} fill={n.color}>
                        {n.sub}
                      </text>
                      <text x={n.x + n.w / 2} y={n.y + 62} textAnchor="middle" fontSize={14} fill="rgb(255 255 255 / 0.9)">
                        {n.label.length > 18 ? `${n.label.slice(0, 17)}…` : n.label}
                      </text>
                    </>
                  ) : n.kind === "skill" ? (
                    <>
                      <text x={n.x + 10} y={n.y + n.h / 2 + 5} fontSize={13.5} fontWeight={600} fill={n.color}>
                        {n.sub}
                      </text>
                      <text x={n.x + 52} y={n.y + n.h / 2 + 5} fontSize={13.5} fill="rgb(255 255 255 / 0.9)">
                        {n.label}
                      </text>
                    </>
                  ) : n.sub ? (
                    <>
                      <text x={n.x + 10} y={n.y + 19} fontSize={13.5} fill="rgb(255 255 255 / 0.92)">
                        {n.label}
                      </text>
                      <text x={n.x + 10} y={n.y + 35} fontSize={11.5} fill="rgb(255 255 255 / 0.6)">
                        {n.sub}
                      </text>
                    </>
                  ) : (
                    <text
                      x={n.kind === "discipline" ? n.x + n.w / 2 : n.x + 10}
                      y={n.y + n.h / 2 + 5}
                      textAnchor={n.kind === "discipline" ? "middle" : "start"}
                      fontSize={13.5}
                      fill={n.kind === "discipline" ? n.color : "rgb(255 255 255 / 0.9)"}
                    >
                      {n.label}
                    </text>
                  )}
                </>
              )}
            </g>
          );
        })}
      </svg>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 px-1 text-[11px] text-fg/65" aria-label="Legend">
        {SKILL_DISCIPLINES.map((d) => (
          <li key={d.id} className="flex items-center gap-2">
            <span aria-hidden className="size-2.5 rounded-[2px] border-[1.5px]" style={{ borderColor: d.color }} />
            {d.short}
          </li>
        ))}
        <li className="flex items-center gap-2">
          <span aria-hidden className="size-2.5 rounded-[2px] border-[1.5px] border-fg/70" />
          project
        </li>
        <li className="ml-auto text-fg/50">click a technology to re-centre · anything else opens it</li>
      </ul>
      {/* screen-reader summary */}
      <p className="sr-only">
        {skill.name}: {disciplineInfo(skill.discipline).name}.
      </p>
    </div>
  );
}
