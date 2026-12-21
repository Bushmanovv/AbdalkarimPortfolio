"use client";

import { useState, type CSSProperties, type ReactNode } from "react";

import { asset } from "@/lib/site";
import { cn } from "@/lib/utils";
import { displayName } from "@/os/project-explorer";
import { coverOf } from "@/os/project-model";
import { disciplineInfo, EVIDENCE, relatedOf, skillPath, TYPE_LABEL } from "@/os/skills-model";
import type { Skill } from "@/types";

import { useDesktop } from "../../DesktopProvider";
import { OsIcon, type Glyph } from "../../icons";
import { evidenceFor, linksFor, openCertification, openCourse, openExperience, openProject, openTraining } from "./skills-ui";

/**
 * The Technology Inspector: identity, application areas, evidence and the
 * projects, roles and education a technology is linked to. Every list comes
 * from the data; a section with nothing verified is left out.
 */
export function Inspector({
  skill,
  all,
  review,
  onSelect,
  onBack,
}: {
  skill: Skill;
  all: readonly Skill[];
  review: boolean;
  onSelect: (id: string) => void;
  /** Narrow windows: the inspector is an overlay with a back button. */
  onBack?: () => void;
}) {
  const desktop = useDesktop();
  const [allProjects, setAllProjects] = useState<string | null>(null);
  const d = disciplineInfo(skill.discipline);
  const links = linksFor(skill);
  const evidence = evidenceFor(skill);
  const related = relatedOf(skill, all);
  const showAll = allProjects === skill.id;
  const projects = showAll ? links.projects : links.projects.slice(0, 4);
  const education = links.courses.length + links.certifications.length + links.training.length;

  return (
    <section
      className="flex h-full min-h-0 flex-col rounded-[6px] border border-term-green/25 bg-[#070b0a]"
      aria-label="Technology Inspector"
      style={{ "--c": d.color } as CSSProperties}
      data-inspector={skill.id}
    >
      <header className="flex h-10 shrink-0 items-center gap-3 border-b border-term-green/20 px-4">
        {onBack ? (
          <button type="button" onClick={onBack} className="-ml-1 flex h-8 items-center gap-1.5 rounded-[4px] px-1.5 text-[12px] text-term-green hover:bg-term-green/10" data-inspector-back="">
            <OsIcon name="chevron" size={13} strokeWidth={2} className="rotate-180" />
            Back
          </button>
        ) : (
          <OsIcon name="code" size={18} className="text-term-green" />
        )}
        <h2 className="text-[14px] text-fg">Technology Inspector</h2>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4" aria-live="polite">
        {/* Identity */}
        <div className="flex gap-4 pt-4">
          <span className="sk-tile grid size-[80px] shrink-0 place-items-center text-[30px] font-semibold" aria-pressed="true" aria-hidden>
            <span className="sk-sym">{skill.symbol}</span>
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-[18px] font-semibold leading-tight text-fg" data-inspector-name="">
              {skill.name}
            </h3>
            <p className="mt-1 truncate text-[11.5px] text-fg/70" title={skillPath(skill)}>
              {skillPath(skill)}
            </p>
            <p className="mt-2">
              <span className="inline-block rounded-[4px] border px-2 py-[3px] text-[11px]" style={{ borderColor: d.color, color: d.color }}>
                {TYPE_LABEL[skill.type]}
              </span>
            </p>
          </div>
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]" data-inspector-discipline={skill.discipline}>
          <span aria-hidden className="size-2.5 rounded-[2px] border-[1.5px]" style={{ borderColor: d.color }} />
          <span style={{ color: d.color }}>{d.name}</span>
          {skill.secondary?.map((id) => (
            <span key={id} className="text-fg/55">
              · <span style={{ color: disciplineInfo(id).color }}>{disciplineInfo(id).name}</span>
            </span>
          ))}
        </p>
        <div className="mt-3 border-b border-line/70" />

        {skill.applications?.length ? (
          <Section icon="flask" title="Application areas">
            <ul className="flex flex-wrap gap-2">
              {skill.applications.map((a) => (
                <li key={a} className="sk-tag px-2.5 py-1 text-[11.5px] text-fg/90">
                  {a}
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        {links.projects.length ? (
          <Section icon="folder" title="Related projects" count={links.projects.length}>
            <ul className="space-y-1.5">
              {projects.map((p) => {
                const cover = coverOf(p);
                return (
                  <li key={p.slug}>
                    <button
                      type="button"
                      onClick={(e) => openProject(desktop, p.slug, e.currentTarget)}
                      className="group flex h-10 w-full items-center gap-3 rounded-[5px] border border-line px-2.5 text-left text-[12.5px] hover:border-term-green/55 focus-visible:outline-2 focus-visible:outline-dashed focus-visible:outline-term-green"
                      data-related-project={p.slug}
                    >
                      {cover ? (
                        // eslint-disable-next-line @next/next/no-img-element -- static export
                        <img src={asset(cover.src)} alt="" className="h-6 w-9 shrink-0 rounded-[3px] object-cover" />
                      ) : (
                        <OsIcon name="folder" size={17} className="shrink-0 text-term-green" />
                      )}
                      <span className="min-w-0 flex-1 truncate">{displayName(p)}</span>
                      <OsIcon name="external" size={14} className="shrink-0 text-fg/60 group-hover:text-term-green" />
                    </button>
                  </li>
                );
              })}
            </ul>
            {links.projects.length > 4 ? (
              <button type="button" onClick={() => setAllProjects(showAll ? null : skill.id)} className="mt-2 text-[11px] text-term-green hover:underline">
                {showAll ? "Show fewer" : `Show all ${links.projects.length}`}
              </button>
            ) : null}
          </Section>
        ) : null}

        {links.experience.length ? (
          <Section icon="experience" title="Related experience">
            <ul className="space-y-1.5">
              {links.experience.map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={(ev) => openExperience(desktop, e.id, ev.currentTarget)}
                    className="group w-full rounded-[5px] px-1 py-1 text-left text-[12px] leading-[17px] text-fg/85 hover:bg-white/[0.04] focus-visible:outline-2 focus-visible:outline-dashed focus-visible:outline-term-green"
                    data-related-experience={e.id}
                  >
                    <span className="text-fg">{e.company}</span> — {e.role}
                    <OsIcon name="external" size={12} className="ml-1.5 inline text-fg/50 group-hover:text-term-green" />
                  </button>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        <Section icon="check" title="Practical evidence">
          {evidence.length ? (
            <ul className="flex flex-wrap gap-1.5" data-evidence={evidence.join(" ")}>
              {EVIDENCE.filter((e) => evidence.includes(e.id)).map((e) => (
                <li key={e.id} className="flex items-center gap-1.5 rounded-[4px] border border-term-green/40 px-2 py-[3px] text-[10.5px] text-term-green">
                  <OsIcon name="check" size={12} strokeWidth={2.2} />
                  {e.label}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[11.5px] leading-[17px] text-fg-muted" data-evidence="">
              Listed in the résumé&apos;s skills; no project, role or course is linked yet.
            </p>
          )}
        </Section>

        {education ? (
          <Section icon="education" title="Related education">
            <ul className="space-y-1">
              {links.courses.map((c) => (
                <EduRow key={c.name} icon="education" label={c.name} note="course" onOpen={(el) => openCourse(desktop, c.discipline, el)} data={`course:${c.name}`} />
              ))}
              {links.certifications.map((c) => (
                <EduRow key={c.id} icon="award" label={`${c.issuer} — ${c.title}`} note="certification" onOpen={(el) => openCertification(desktop, c.id, el)} data={`cert:${c.id}`} />
              ))}
              {links.training.map((t) => (
                <EduRow key={t.id} icon="book" label={t.label} note="learning" onOpen={(el) => openTraining(desktop, t.id, el)} data={`training:${t.id}`} />
              ))}
            </ul>
          </Section>
        ) : null}

        {related.length ? (
          <Section icon="nodes" title="Related technologies">
            <ul className="flex flex-wrap gap-1.5">
              {related.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(r.id)}
                    className="sk-tag px-2 py-[3px] text-[11px] text-fg/85"
                    style={{ "--c": disciplineInfo(r.discipline).color } as CSSProperties}
                    data-related-skill={r.id}
                  >
                    {r.name}
                  </button>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        {skill.description ? (
          <Section icon="file-text" title="About">
            <p className="text-[11.5px] leading-[17px] text-fg/75">{skill.description}</p>
          </Section>
        ) : null}

        {review && skill.review ? (
          <p className="mt-3 rounded-[4px] border border-term-yellow/50 px-2.5 py-2 text-[11px] leading-[16px] text-term-yellow" data-review-note="">
            ⚑ review: {skill.review}
          </p>
        ) : null}
      </div>
    </section>
  );
}

function Section({ icon, title, count, children }: { icon: Glyph; title: string; count?: number; children: ReactNode }) {
  return (
    <section className="border-b border-line/70 py-3 last:border-b-0">
      <h4 className="mb-2.5 flex items-center gap-2.5 text-[13.5px] text-fg">
        <OsIcon name={icon} size={17} className="text-term-green" />
        {title}
        {count !== undefined ? <span className="text-[11px] text-fg-muted">{count}</span> : null}
      </h4>
      {children}
    </section>
  );
}

function EduRow({ icon, label, note, onOpen, data }: { icon: Glyph; label: string; note: string; onOpen: (el: Element) => void; data: string }) {
  return (
    <li>
      <button
        type="button"
        onClick={(e) => onOpen(e.currentTarget)}
        className={cn(
          "group flex w-full items-center gap-2 rounded-[5px] px-1 py-1 text-left text-[12px] text-fg/85 hover:bg-white/[0.04]",
          "focus-visible:outline-2 focus-visible:outline-dashed focus-visible:outline-term-green",
        )}
        data-related-education={data}
      >
        <OsIcon name={icon} size={14} className="shrink-0 text-fg/60" />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span className="shrink-0 text-[10px] text-fg-muted">{note}</span>
      </button>
    </li>
  );
}
