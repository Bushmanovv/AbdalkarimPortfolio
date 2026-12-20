"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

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
import type { Project } from "@/types";

import { useDesktop } from "../../DesktopProvider";
import { rise, ui } from "../../ui";
import { useWindow } from "../../window-context";
import { ProjectCover, coverImage } from "./ProjectCover";

/**
 * PROJECTS — the desktop's engineering gallery.
 *
 * Gallery: "Selected work" (featured projects) as a visual grid, then the
 * smaller labs and experiments as a compact list; one filter drives both.
 * Detail: a case study built only from the fields a project actually has.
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
        <Detail key={project.slug} project={project} onBack={() => desktop.launch("projects")} />
      ) : (
        <Gallery filter={filter} setFilter={setFilter} open={open} />
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────── gallery ── */

function Gallery({
  filter,
  setFilter,
  open,
}: {
  filter: GalleryFilterId;
  setFilter: (f: GalleryFilterId) => void;
  open: (p: Project) => (e: React.MouseEvent<HTMLAnchorElement>) => void;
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

/* ──────────────────────────────────────────────────────────── detail ── */

/** Data text uses `backticks` for file and code names. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/(`[^`]+`)/g).map((part, i) =>
        part.startsWith("`") && part.endsWith("`") ? (
          <code key={i} className="bg-fg/[0.06] px-1 font-mono text-[0.9em] text-fg/90">
            {part.slice(1, -1)}
          </code>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}

function Paragraphs({ items, lead = false }: { items: string[]; lead?: boolean }) {
  return (
    <div className="space-y-3.5">
      {items.map((t, i) => (
        <p key={i} className={lead && i === 0 ? ui.lead : ui.body}>
          <Rich text={t} />
        </p>
      ))}
    </div>
  );
}

function Points({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2">
      {items.map((t, i) => (
        <li key={i} className={cn(ui.body, "relative pl-4")}>
          <span aria-hidden className="absolute left-0 top-[0.7em] h-[3px] w-[3px] bg-term-green/80" />
          <Rich text={t} />
        </li>
      ))}
    </ul>
  );
}

function Block({ title, children, note }: { title: string; children: ReactNode; note?: string | null }) {
  return (
    <section className="grid gap-x-10 gap-y-3 border-t border-line/60 pt-7 @[52rem]:grid-cols-[11rem_minmax(0,1fr)]">
      <h2 className={cn(ui.heading, "@[52rem]:pt-0.5")}>
        {title}
        {note ? <span className="mt-1 block font-mono text-[11px] font-normal text-term-yellow/90">{note}</span> : null}
      </h2>
      <div className="min-w-0 max-w-[40rem] space-y-5">{children}</div>
    </section>
  );
}

function Sub({ title, status, children }: { title: string; status?: Project["status"]; children: ReactNode }) {
  const s = status && status !== "completed" ? statusLabel({ status } as Project) : null;
  return (
    <div className="space-y-2.5">
      <h3 className="font-mono text-[11.5px] text-fg-secondary">
        {naturalCase(title)}
        {s ? <span className="ml-2 text-term-yellow/90">{s}</span> : null}
      </h3>
      {children}
    </div>
  );
}

function Detail({ project: p, onBack }: { project: Project; onBack: () => void }) {
  const status = statusLabel(p);
  const image = coverImage(p);
  const gallery = p.gallery?.filter((g) => g.src !== image?.src) ?? [];
  const resources = [
    p.github ? { label: "Source code", href: p.github } : null,
    p.demo ? { label: "Live demo", href: p.demo } : null,
    p.report ? { label: "Report", href: p.report } : null,
  ].filter((r): r is { label: string; href: string } => r !== null);

  const meta = [areasOf(p).join(" · "), p.year].filter(Boolean).join("  ·  ");
  let i = 0;
  const next = () => rise(Math.min(++i, 6));

  return (
    <article className="px-6 pb-12 pt-4 @[40rem]:px-9">
      <button
        type="button"
        onClick={onBack}
        data-back=""
        className="group -ml-1 inline-flex min-h-10 items-center gap-2 px-1 font-mono text-[12px] text-fg-secondary transition-colors duration-200 hover:text-fg"
      >
        <span aria-hidden className="transition-transform duration-200 group-hover:-translate-x-0.5">
          ←
        </span>
        Selected work
      </button>

      <header className="os-rise mt-4 max-w-[44rem]" style={rise(0)}>
        <p className={ui.muted}>{naturalCase(p.categoryLabel)}</p>
        <h1 className={cn(ui.title, "mt-2")}>{p.title}</h1>
        <p className={cn(ui.lead, "mt-3")}>{p.description}</p>
        <p className={cn(ui.muted, "mt-4 flex flex-wrap gap-x-2")}>
          <span>{meta}</span>
          {status ? <span className="text-term-yellow/90">· {status}</span> : null}
        </p>
        {p.statusNote ? <p className={cn(ui.body, "mt-3 border-l border-term-yellow/50 pl-3 text-[13px]")}>{p.statusNote}</p> : null}
      </header>

      {image || p.architecture ? (
        <div className="os-rise mt-8" style={rise(1)}>
          <ProjectCover project={p} large className="@[52rem]:aspect-[16/7]" />
          {!image && p.architecture?.caption ? <p className={cn(ui.muted, "mt-2.5")}>{p.architecture.caption}</p> : null}
        </div>
      ) : null}

      <div className="mt-10 space-y-10">
        {p.overview?.length || p.problem?.length ? (
          <div className="os-rise" style={next()}>
            <Block title="Overview">
              {p.overview?.length ? <Paragraphs items={p.overview} lead /> : null}
              {p.problem?.length ? (
                <Sub title="The problem">
                  <Paragraphs items={p.problem} />
                </Sub>
              ) : null}
            </Block>
          </div>
        ) : null}

        {p.solution?.length || p.sections?.length || p.features?.length ? (
          <div className="os-rise" style={next()}>
            <Block title="Engineering approach">
              {p.solution?.length ? <Paragraphs items={p.solution} /> : null}
              {/* The hero already draws the path when there is no photo. */}
              {image && p.architecture?.nodes.length ? (
                <Sub title="System path">
                  <ol className="flex flex-wrap items-center gap-x-2 gap-y-1.5 font-mono text-[12px] text-fg/75">
                    {p.architecture.nodes.map((n, k) => (
                      <li key={n.label} className="flex items-center gap-2">
                        {k > 0 ? <span aria-hidden className="text-term-green/60">→</span> : null}
                        <span title={n.detail}>{n.label.toLowerCase()}</span>
                        {n.branches?.length ? <span className="text-fg-muted">(+ {n.branches.join(", ").toLowerCase()})</span> : null}
                      </li>
                    ))}
                  </ol>
                </Sub>
              ) : null}
              {p.sections?.map((s) => (
                <Sub key={s.title} title={s.title} status={s.status}>
                  {s.body?.length ? <Paragraphs items={s.body} /> : null}
                  {s.points?.length ? <Points items={s.points} /> : null}
                </Sub>
              ))}
              {p.features?.length ? (
                <Sub title="Highlights">
                  <Points items={p.features} />
                </Sub>
              ) : null}
            </Block>
          </div>
        ) : null}

        {gallery.length ? (
          <div className="os-rise" style={next()}>
            <Block title="Visual documentation">
              <div className="grid gap-4 @[40rem]:grid-cols-2">
                {gallery.map((g) => (
                  <figure key={g.src}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- static export */}
                    <img src={asset(g.src)} alt={g.alt} loading="lazy" className="aspect-[16/10] w-full bg-bg-secondary object-cover" />
                    {g.caption ? <figcaption className={cn(ui.muted, "mt-2")}>{g.caption}</figcaption> : null}
                  </figure>
                ))}
              </div>
            </Block>
          </div>
        ) : null}

        {p.technologies.length || p.role ? (
          <div className="os-rise" style={next()}>
            <Block title="Technical details">
              {p.role ? (
                <p className={ui.body}>
                  <span className="text-fg-muted">Role </span>
                  {p.role}
                </p>
              ) : null}
              {p.technologies.length ? <p className={cn(ui.body, "font-mono text-[12.5px] leading-[1.9]")}>{p.technologies.join("  ·  ")}</p> : null}
            </Block>
          </div>
        ) : null}

        {p.metrics?.length || p.results?.length ? (
          <div className="os-rise" style={next()}>
            <Block title="Results">
              {p.metrics?.length ? (
                <dl className="grid grid-cols-2 gap-x-6 gap-y-4 @[40rem]:grid-cols-4">
                  {p.metrics.map((m) => (
                    <div key={m.label} className="flex flex-col-reverse gap-0.5">
                      <dt className={ui.muted}>{m.label}</dt>
                      <dd className="font-sans text-[1.35rem] font-semibold tracking-[-0.02em] text-fg">
                        {/^[A-Z0-9-]+$/.test(m.value) ? naturalCase(m.value) : m.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              {p.results?.length ? <Points items={p.results} /> : null}
            </Block>
          </div>
        ) : null}

        {p.challenges?.length ? (
          <div className="os-rise" style={next()}>
            <Block title="Challenges and limits">
              <Points items={p.challenges} />
            </Block>
          </div>
        ) : null}

        {resources.length ? (
          <div className="os-rise" style={next()}>
            <Block title="Resources">
              <ul className="flex flex-wrap gap-x-6">
                {resources.map((r) => (
                  <li key={r.href}>
                    <a href={r.href} target="_blank" rel="noopener noreferrer" className={cn(ui.quiet, "text-[13px]")}>
                      {r.label} ↗
                    </a>
                  </li>
                ))}
              </ul>
            </Block>
          </div>
        ) : null}
      </div>
    </article>
  );
}
