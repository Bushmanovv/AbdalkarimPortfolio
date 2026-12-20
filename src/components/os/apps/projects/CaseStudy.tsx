"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import { projects } from "@/data/projects";
import { asset } from "@/lib/site";
import { cn } from "@/lib/utils";
import { areasOf, naturalCase, type GalleryFilterId } from "@/os/project-gallery";
import {
  auditProject,
  coverOf,
  demosOf,
  diagramOf,
  mediaOf,
  neighbours,
  resourcesOf,
  SECTION_LABELS,
  sectionsOf,
  type SectionId,
} from "@/os/project-model";
import type { Project } from "@/types";

import { rise, ui } from "../../ui";
import { ArchitectureDiagram } from "./ArchitectureDiagram";
import { Block, Facts, Metrics, Missing, Paragraphs, Points, Resources, Specs, Sub, TechStack } from "./blocks";
import { Demos } from "./Demos";
import { MediaGallery } from "./MediaGallery";
import { ProjectCover } from "./ProjectCover";

/**
 * One project's case study.
 *
 * Section order: title and introduction → key facts → hero media →
 * overview → problem → architecture → approach → specifications → results
 * → media and demonstrations → challenges → resources. A section exists
 * only when its data does (`sectionsOf`), and the section bar is built from
 * the same list. In review mode, missing hero / diagram / media show as
 * dashed placeholders and a content audit closes the page.
 */
export function CaseStudy({
  project: p,
  filter,
  review,
  scroller,
  onBack,
  onOpen,
}: {
  project: Project;
  filter: GalleryFilterId;
  review: boolean;
  scroller: () => HTMLElement | null;
  onBack: () => void;
  onOpen: (slug: string) => void;
}) {
  const uid = useId().replace(/:/g, "");
  const sid = (s: SectionId) => `${uid}--${s}`;
  const sections = sectionsOf(p, { review });
  const cover = coverOf(p);
  const diagram = diagramOf(p);
  const media = mediaOf(p);
  const demos = demosOf(p);
  const { prev, next } = neighbours(projects, p.slug, filter);
  const areas = areasOf(p).join(" · ") || naturalCase(p.categoryLabel);

  let n = 0;
  const step = () => rise(Math.min(++n, 6));

  const body: Record<SectionId, () => ReactNode> = {
    overview: () => <Paragraphs items={p.overview} lead />,
    problem: () => <Paragraphs items={p.problem} />,
    architecture: () =>
      diagram ? (
        <ArchitectureDiagram diagram={diagram} />
      ) : (
        <Missing>No architecture data yet. Add `diagram` (or `architecture.nodes`) to this project in data/projects.ts.</Missing>
      ),
    approach: () => (
      <>
        <div className="max-w-[40rem]">
          <Paragraphs items={p.solution} />
        </div>
        {p.sections?.map((s) => (
          <Sub key={s.title} title={s.title} status={s.status}>
            <Paragraphs items={s.body} />
            <Points items={s.points} />
          </Sub>
        ))}
        {p.features?.length ? (
          <Sub title="Highlights">
            <Points items={p.features} />
          </Sub>
        ) : null}
      </>
    ),
    specifications: () => (
      <>
        <Specs specs={p.specs} />
        {p.technologies.length ? (
          <div className="space-y-2.5">
            <h3 className="font-mono text-[11.5px] text-fg-secondary">Technologies</h3>
            <TechStack items={p.technologies} />
          </div>
        ) : null}
      </>
    ),
    results: () => (
      <>
        <Metrics metrics={p.metrics} review={review} />
        <div className="max-w-[40rem]">
          <Points items={p.results} />
        </div>
      </>
    ),
    media: () => (
      <>
        {media.length ? <MediaGallery items={media} /> : review ? <Missing>No photos, screenshots or videos yet.</Missing> : null}
        {demos.length ? (
          <div className="space-y-2.5">
            <h3 className="font-mono text-[11.5px] text-fg-secondary">Demonstrations</h3>
            <Demos demos={demos} />
          </div>
        ) : null}
      </>
    ),
    challenges: () => (
      <div className="max-w-[40rem]">
        <Points items={p.challenges} />
      </div>
    ),
    resources: () => <Resources items={resourcesOf(p)} />,
  };

  return (
    <article className="pb-12" data-case-study={p.slug}>
      <SectionBar sections={sections} uid={uid} scroller={scroller} onBack={onBack} />

      <div className="px-6 @[40rem]:px-9">
        <header className="os-rise mt-6 max-w-[46rem]" style={rise(0)}>
          <p className={ui.muted}>{naturalCase(p.categoryLabel)}</p>
          <h1 className={cn(ui.title, "mt-2")}>{p.title}</h1>
          <p className={cn(ui.lead, "mt-3")}>{p.description}</p>
          <div className="mt-6">
            <Facts project={p} areas={areas} />
          </div>
          {p.statusNote ? <p className={cn(ui.body, "mt-4 border-l border-term-yellow/50 pl-3 text-[13px]")}>{p.statusNote}</p> : null}
        </header>

        {cover || review ? (
          <div className="os-rise mt-8" style={rise(1)} data-hero="">
            <ProjectCover project={p} size="hero" eager className="@[52rem]:aspect-[16/7]" />
            {cover?.caption ? <p className={cn(ui.muted, "mt-2.5")}>{cover.caption}</p> : null}
            {!cover ? <p className="mt-2 font-mono text-[11px] text-term-yellow/80">Review: no cover image — visitors see no hero here.</p> : null}
          </div>
        ) : null}

        <div className="mt-10 space-y-10">
          {sections.map((s) => (
            <div key={s} className="os-rise" style={step()}>
              <Block id={sid(s)} title={SECTION_LABELS[s]}>
                {body[s]()}
              </Block>
            </div>
          ))}
        </div>

        {review ? <Audit project={p} /> : null}

        {prev && next ? (
          <nav aria-label="More projects" className="mt-14 grid gap-3 border-t border-line/60 pt-6 @[34rem]:grid-cols-2" data-pager="">
            <Pager dir="prev" project={prev} onOpen={onOpen} />
            <Pager dir="next" project={next} onOpen={onOpen} />
          </nav>
        ) : null}
      </div>
    </article>
  );
}

function Pager({ dir, project, onOpen }: { dir: "prev" | "next"; project: Project; onOpen: (slug: string) => void }) {
  return (
    <a
      href={asset(`/projects/${project.slug}`)}
      rel={dir}
      data-pager-link={dir}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        onOpen(project.slug);
      }}
      className={cn("group block py-2 outline-none focus-visible:bg-term-green/[0.05]", dir === "next" && "@[34rem]:text-right")}
    >
      <span className={ui.muted}>{dir === "prev" ? "← Previous" : "Next →"}</span>
      <span className="mt-1 block truncate font-sans text-[14.5px] font-medium text-fg transition-colors group-hover:text-term-green">
        {project.shortTitle ?? project.title}
      </span>
    </a>
  );
}

function Audit({ project }: { project: Project }) {
  const items = auditProject(project);
  return (
    <aside className="mt-12 border border-dashed border-term-yellow/40 p-5" aria-label="Content audit (review mode)" data-audit="">
      <p className="font-mono text-[11.5px] text-term-yellow">Review mode · content audit · {items.length ? `${items.length} gaps` : "complete"}</p>
      {items.length ? (
        <ul className="mt-3 space-y-1.5">
          {items.map((it, i) => (
            <li key={i} className="font-mono text-[11.5px] leading-[1.55] text-fg/70" data-audit-item={it.key}>
              · {it.message}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-3 font-mono text-[10.5px] text-fg-muted">Visible only in development or with ?review in the address.</p>
    </aside>
  );
}

/* ───────────────────────────────────────────────── section navigation ── */

/**
 * Sticky bar at the top of the window body: back to the gallery, then one
 * chip per section. The chip of the section being read is highlighted
 * (IntersectionObserver on the window's own scroller); clicking a chip
 * scrolls the window body — smoothly, unless reduced motion is on. The
 * chip row scrolls sideways on narrow windows and follows the active chip.
 */
function SectionBar({
  sections,
  uid,
  scroller,
  onBack,
}: {
  sections: SectionId[];
  uid: string;
  scroller: () => HTMLElement | null;
  onBack: () => void;
}) {
  const sid = (s: SectionId) => `${uid}--${s}`;
  const [active, setActive] = useState<SectionId | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLUListElement>(null);
  // While a chip-initiated scroll runs, the sections it passes must not
  // light up one after another: hold the clicked one until it settles.
  const hold = useRef<{ section: SectionId; until: number } | null>(null);
  const key = sections.join(",");

  useEffect(() => {
    const root = scroller();
    if (!root) return;
    const els = sections.map((s) => document.getElementById(sid(s))).filter((e): e is HTMLElement => !!e);
    const visible = new Map<string, boolean>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) visible.set(e.target.id, e.isIntersecting);
        if (hold.current && performance.now() < hold.current.until) return;
        hold.current = null;
        // At the very bottom, the last section counts even if short.
        const atEnd = root.scrollTop + root.clientHeight >= root.scrollHeight - 4;
        const first = atEnd ? els[els.length - 1] : els.find((el) => visible.get(el.id));
        setActive(first ? (first.dataset.section as SectionId) : null);
      },
      { root, rootMargin: "-56px 0px -55% 0px", threshold: 0 },
    );
    els.forEach((el) => io.observe(el));
    // When a held scroll ends, take the real position again.
    const settle = () => {
      if (!hold.current) return;
      hold.current = null;
      const atEnd = root.scrollTop + root.clientHeight >= root.scrollHeight - 4;
      const first = atEnd ? els[els.length - 1] : els.find((el) => visible.get(el.id));
      if (first) setActive(first.dataset.section as SectionId);
    };
    root.addEventListener("scrollend", settle);
    return () => {
      io.disconnect();
      root.removeEventListener("scrollend", settle);
    };
    // `key` stands for the section list; `sid` derives from `uid`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, scroller, uid]);

  // Keep the active chip in view inside the sideways-scrolling row.
  useEffect(() => {
    const r = row.current;
    const chip = r?.querySelector<HTMLElement>(`[data-nav="${active}"]`);
    if (!r || !chip) return;
    const left = chip.offsetLeft - r.clientWidth / 2 + chip.clientWidth / 2;
    r.scrollTo({ left, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [active]);

  /** `at`: the click's timestamp (same clock as performance.now). */
  const go = (s: SectionId, at: number) => {
    const root = scroller();
    const el = document.getElementById(sid(s));
    if (!root || !el) return;
    const top = el.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop - (bar.current?.offsetHeight ?? 0) - 12;
    hold.current = { section: s, until: at + 1200 };
    root.scrollTo({ top, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    setActive(s);
    // Move focus to the section heading for keyboard and screen-reader users.
    document.getElementById(`${sid(s)}-h`)?.setAttribute("tabindex", "-1");
    document.getElementById(`${sid(s)}-h`)?.focus({ preventScroll: true });
  };

  return (
    <div ref={bar} className="sticky top-0 z-10 border-b border-line/60 bg-panel/90 backdrop-blur-md" data-section-bar="">
      <div className="flex items-center gap-3 px-4 @[40rem]:px-7">
        <button
          type="button"
          onClick={onBack}
          data-back=""
          className="group inline-flex min-h-10 shrink-0 items-center gap-2 px-1 font-mono text-[12px] text-fg-secondary transition-colors duration-200 hover:text-fg"
        >
          <span aria-hidden className="transition-transform duration-200 group-hover:-translate-x-0.5">
            ←
          </span>
          <span className="hidden @[30rem]:inline">Selected work</span>
          <span className="sr-only @[30rem]:hidden">Back to projects</span>
        </button>
        {sections.length > 1 ? (
          <nav aria-label="Sections" className="min-w-0 flex-1">
            <ul ref={row} className="flex overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {sections.map((s) => (
                <li key={s} className="shrink-0">
                  {/* Buttons, not #links: the window turns same-site links into app launches. */}
                  <button
                    type="button"
                    data-nav={s}
                    aria-controls={sid(s)}
                    aria-current={active === s ? "true" : undefined}
                    onClick={(e) => go(s, e.timeStamp)}
                    className={cn(
                      "relative block whitespace-nowrap px-2.5 py-3 font-mono text-[11.5px] transition-colors duration-200 outline-none focus-visible:text-fg",
                      active === s ? "text-fg" : "text-fg-muted hover:text-fg/80",
                    )}
                  >
                    {SECTION_LABELS[s]}
                    <span
                      aria-hidden
                      className={cn(
                        "absolute inset-x-2.5 bottom-0 h-px bg-term-green transition-opacity duration-200",
                        active === s ? "opacity-100" : "opacity-0",
                      )}
                    />
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </div>
    </div>
  );
}
