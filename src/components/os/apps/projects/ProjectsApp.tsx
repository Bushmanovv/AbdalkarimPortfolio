"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { getProject, projects } from "@/data/projects";
import { asset } from "@/lib/site";
import { cn } from "@/lib/utils";
import { apps } from "@/os/apps";
import {
  areasOf,
  availableFilters,
  galleryView,
  naturalCase,
  statusLabel,
  type GalleryFilterId,
} from "@/os/project-gallery";
import { auditProject } from "@/os/project-model";
import type { Project } from "@/types";

import { useDesktop } from "../../DesktopProvider";
import { rise, ui } from "../../ui";
import { useWindow } from "../../window-context";
import { CaseStudy } from "./CaseStudy";
import { ProjectCover } from "./ProjectCover";
import { useReviewMode } from "./review";

/**
 * PROJECTS — the desktop's engineering gallery.
 *
 * Gallery: "Selected work" (featured projects) as a visual grid, then the
 * smaller labs and experiments as a compact list; one filter drives both.
 * Detail: a case study (CaseStudy.tsx) built only from the fields a project
 * actually has, with section navigation and previous / next project in the
 * gallery's current filter.
 *
 * The open project is the window's launch argument (as before), so direct
 * links (/projects/<slug>), the terminal's `open projects <slug>` and the
 * saved desktop all keep working. The filter and the gallery's scroll
 * position live in this component, so "back" returns to the same place.
 *
 * Columns follow the window's width (container queries): one when narrow,
 * two in a normal window, three when maximised on a wide screen.
 */

const FILTERS = availableFilters(projects);

/** The window's scrolling body (Window.tsx), found from inside the app. */
function scroller(el: Element | null): HTMLElement | null {
  return (el?.closest(".overflow-auto") as HTMLElement | null) ?? null;
}

const href = (p: Project) => asset(`/projects/${p.slug}`);

export default function ProjectsApp() {
  const desktop = useDesktop();
  const win = useWindow();
  const project = win.arg ? getProject(win.arg) : undefined;
  const [filter, setFilter] = useState<GalleryFilterId>("all");
  const root = useRef<HTMLDivElement>(null);
  const galleryTop = useRef(0);
  const review = useReviewMode();
  const getScroller = useCallback(() => scroller(root.current), []);

  useEffect(() => {
    desktop.retitle(win.id, project ? `${project.shortTitle ?? project.title} — Projects` : apps.projects.title);
  }, [desktop, win.id, project]);

  // Remember the gallery's scroll position while it is shown…
  useEffect(() => {
    if (project) return;
    const el = scroller(root.current);
    if (!el) return;
    const onScroll = () => (galleryTop.current = el.scrollTop);
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [project]);

  // …a project opens at its top; returning puts the gallery back where it was.
  useLayoutEffect(() => {
    const el = scroller(root.current);
    if (el) el.scrollTop = project ? 0 : galleryTop.current;
  }, [project]);

  const open = (p: Project) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    // The window turns same-site links into app launches already; doing it
    // here as well keeps the behaviour explicit and independent of that.
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    desktop.launch("projects", { arg: p.slug, opener: e.currentTarget });
  };

  return (
    <div ref={root} data-projects-view={project ? "detail" : "gallery"}>
      {win.arg && !project ? (
        <p className={cn(ui.muted, "mx-6 mt-5 text-term-yellow")}>No project called “{win.arg}”. Showing all projects.</p>
      ) : null}
      {project ? (
        <CaseStudy
          key={project.slug}
          project={project}
          filter={filter}
          review={review}
          scroller={getScroller}
          onBack={() => desktop.launch("projects")}
          onOpen={(slug) => desktop.launch("projects", { arg: slug })}
        />
      ) : (
        <Gallery filter={filter} setFilter={setFilter} open={open} review={review} />
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────── gallery ── */

function Gallery({
  filter,
  setFilter,
  open,
  review,
}: {
  filter: GalleryFilterId;
  setFilter: (f: GalleryFilterId) => void;
  open: (p: Project) => (e: React.MouseEvent<HTMLAnchorElement>) => void;
  review: boolean;
}) {
  const view = galleryView(projects, filter);

  return (
    <div className="px-6 pb-10 pt-7 @[40rem]:px-9 @[40rem]:pt-8">
      <header className="os-rise flex flex-wrap items-end justify-between gap-x-8 gap-y-4" style={rise(0)}>
        <div className="max-w-[34rem]">
          <h1 className={ui.title}>Selected work.</h1>
          <p className={cn(ui.body, "mt-2")}>A collection of things I&apos;ve designed, built and experimented with.</p>
        </div>
        <div role="group" aria-label="Filter projects" className="-mx-2 flex flex-wrap">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              data-filter={f.id}
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={cn(
                "relative min-h-9 px-2 font-mono text-[12px] transition-colors duration-200",
                filter === f.id ? "text-fg" : "text-fg-muted hover:text-fg/80",
              )}
            >
              {f.label}
              <span
                aria-hidden
                className={cn(
                  "absolute inset-x-2 bottom-1 h-px bg-term-green transition-opacity duration-200",
                  filter === f.id ? "opacity-100" : "opacity-0",
                )}
              />
            </button>
          ))}
        </div>
      </header>

      {view.selected.length ? (
        <ul className="mt-7 grid gap-x-6 gap-y-9 @[34rem]:grid-cols-2 @[64rem]:grid-cols-3" aria-label="Selected work">
          {view.selected.map((p, i) => (
            <li key={p.slug} className="os-rise" style={rise(1 + Math.min(i, 5))}>
              <a href={href(p)} onClick={open(p)} data-project={p.slug} className="group block outline-none">
                <ProjectCover
                  project={p}
                  className="transition-[filter,opacity] duration-300 group-hover:brightness-125 group-focus-visible:outline group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-term-green"
                />
                <div className="mt-3.5">
                  <h2 className={cn(ui.heading, "text-[15.5px] transition-colors duration-200 group-hover:text-term-green")}>
                    {p.shortTitle ?? p.title}
                  </h2>
                  <p className={cn(ui.body, "mt-1 line-clamp-2 text-[13.5px]")}>{p.description}</p>
                  <Meta project={p} className="mt-2" />
                  {review ? <Gaps project={p} /> : null}
                </div>
              </a>
            </li>
          ))}
        </ul>
      ) : null}

      {view.labs.length ? (
        <section className="os-rise mt-12" style={rise(4)} aria-labelledby="labs-heading">
          <h2 id="labs-heading" className={ui.heading}>
            Labs and experiments
          </h2>
          <p className={cn(ui.body, "mt-1 text-[13.5px]")}>Smaller builds, coursework and things I tried along the way.</p>
          <ul className="mt-4 divide-y divide-line/60 border-y border-line/60" data-labs="">
            {view.labs.map((p) => (
              <li key={p.slug}>
                <a
                  href={href(p)}
                  onClick={open(p)}
                  data-project={p.slug}
                  className="group grid gap-x-6 gap-y-0.5 py-3.5 outline-none transition-colors duration-200 focus-visible:bg-term-green/[0.05] @[40rem]:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_auto] @[40rem]:items-baseline"
                >
                  <span className="truncate font-sans text-[14px] font-medium text-fg transition-colors duration-200 group-hover:text-term-green">
                    {p.shortTitle ?? p.title}
                  </span>
                  <span className={cn(ui.body, "truncate text-[13px]")}>{p.description}</span>
                  <span className={cn(ui.muted, "hidden @[40rem]:inline")}>{p.year ?? ""}</span>
                  {review ? <Gaps project={p} /> : null}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function Meta({ project, className }: { project: Project; className?: string }) {
  const status = statusLabel(project);
  return (
    <p className={cn(ui.muted, "flex flex-wrap items-center gap-x-2", className)}>
      <span>{areasOf(project).join(" · ") || naturalCase(project.categoryLabel)}</span>
      {status ? (
        <>
          <span aria-hidden>·</span>
          <span className="text-term-yellow/90">{status}</span>
        </>
      ) : null}
    </p>
  );
}

/** Review mode only: how many content gaps a project has. */
function Gaps({ project }: { project: Project }) {
  const n = auditProject(project).length;
  return (
    <p className="mt-1 font-mono text-[10.5px] text-term-yellow/80" data-gaps={n}>
      review · {n ? `${n} gaps` : "complete"}
    </p>
  );
}
