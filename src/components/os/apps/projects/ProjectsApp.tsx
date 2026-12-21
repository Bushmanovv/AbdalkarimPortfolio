"use client";

import { useEffect, useId, useMemo, useState, type CSSProperties } from "react";

import { projects } from "@/data/projects";
import { asset } from "@/lib/site";
import { cn } from "@/lib/utils";
import {
  accentOf,
  COLLECTIONS,
  counts as countAll,
  DISCIPLINES,
  displayName,
  EMPTY_QUERY,
  explore,
  isFiltered,
  primaryDiscipline,
  SORTS,
  stats as statsOf,
  statusName,
  STATUSES,
  type CollectionId,
  type ExplorerQuery,
  type ExplorerState,
  type SortId,
} from "@/os/project-explorer";
import { auditProject } from "@/os/project-model";
import type { Project } from "@/types";

import { useDesktop } from "../../DesktopProvider";
import { OsIcon, type Glyph } from "../../icons";
import { useWindow } from "../../window-context";
import { loadExplorer, saveExplorer, setExplorerOrder } from "./explorer-store";
import { ProjectCover } from "./ProjectCover";
import { ACCENT_VAR, DISCIPLINE_GLYPH, DisciplineTags, StatusMark } from "./project-ui";
import { useReviewMode } from "./review";

/**
 * PROJECTS EXPLORER — the approved reference.
 *
 * A persistent sidebar (collections, discipline and status filters, live
 * `projects --stats`) beside `ls ~/projects`: search, grid / list view,
 * sorting and the project cards. Every count comes from the data
 * (os/project-explorer.ts). Filters combine; one button resets them.
 *
 * A project opens in its own window above the explorer (ProjectWindow), so
 * the explorer keeps its search, filters, sort and scroll position. The
 * explorer's state is kept for the session (explorer-store.ts).
 *
 * Layout follows the window, not the screen: below 42rem the sidebar folds
 * into a Filters panel; the grid takes 1 to 4 columns with the space it has.
 */

const COLLECTION_GLYPH: Record<CollectionId, Glyph> = { all: "tiles", selected: "star", labs: "flask", experiments: "rocket" };

const COUNTS = countAll(projects);
const STATS = statsOf(projects);

export default function ProjectsApp() {
  const desktop = useDesktop();
  const win = useWindow();
  const review = useReviewMode();
  const [state, setState] = useState<ExplorerState>(loadExplorer);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { query, sort, view } = state;
  const list = useMemo(() => explore(projects, query, sort), [query, sort]);

  useEffect(() => saveExplorer(state), [state]);
  useEffect(() => setExplorerOrder(list.map((p) => p.slug)), [list]);

  // A saved desktop from an earlier version may still hold a project in the
  // explorer's own argument: open it in its own window instead.
  useEffect(() => {
    if (!win.arg) return;
    desktop.launch("project", { arg: win.arg });
    desktop.setArg(win.id, undefined);
  }, [desktop, win.arg, win.id]);

  const setQuery = (q: Partial<ExplorerQuery>) => setState((s) => ({ ...s, query: { ...s.query, ...q } }));
  const reset = () => setState((s) => ({ ...s, query: EMPTY_QUERY }));
  const filtered = isFiltered(query);

  const open = (p: Project) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    desktop.launch("project", { arg: p.slug, opener: e.currentTarget });
  };

  const sidebar = <Sidebar query={query} setQuery={setQuery} />;

  return (
    <div className="flex h-full min-h-0 bg-bg font-mono font-[450] text-fg" data-projects-view="explorer">
      <aside
        aria-label="Project explorer"
        className="hidden w-[12.75rem] shrink-0 overflow-y-auto overscroll-contain border-r border-line/80 @[42rem]:block @[64rem]:w-[13.75rem]"
      >
        {sidebar}
      </aside>

      <main className="@container/main min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain" data-explorer-main="">
        <div className="px-4 pb-6 pt-4 @[40rem]/main:px-5">
          <header>
            <h1 className="text-[17px] font-semibold text-term-green">~ $ ls ~/projects</h1>
            <p className="mt-1 text-[11.5px] leading-[17px] text-fg/65">
              A collection of systems, hardware and software projects, from academic work to personal builds.
            </p>
          </header>

          <div className="mt-3.5 flex flex-wrap items-center gap-2" role="toolbar" aria-label="Search, view and sort">
            <label className="flex h-8 min-w-[12rem] flex-1 items-center gap-2 rounded-[4px] border border-line bg-bg-secondary/60 px-2.5 focus-within:border-term-green/60 @[40rem]/main:max-w-[38rem]">
              <OsIcon name="search" size={14} className="shrink-0 text-fg-muted" />
              <span className="sr-only">Search projects</span>
              <input
                type="search"
                value={query.search}
                onChange={(e) => setQuery({ search: e.target.value })}
                onKeyDown={(e) => e.key === "Escape" && query.search && (e.stopPropagation(), setQuery({ search: "" }))}
                placeholder="Search projects…"
                data-explorer-search=""
                className="h-full min-w-0 flex-1 bg-transparent text-[12px] text-fg outline-none placeholder:text-fg-muted"
              />
            </label>
            <button
              type="button"
              onClick={() => setFiltersOpen((o) => !o)}
              aria-expanded={filtersOpen}
              data-filters-toggle=""
              className={cn(
                "flex h-8 items-center gap-1.5 rounded-[4px] border px-2.5 text-[11.5px] @[42rem]:hidden",
                filtersOpen || filtered ? "border-term-green/60 text-term-green" : "border-line text-fg/80",
              )}
            >
              <OsIcon name="sliders" size={14} />
              Filters
            </button>
            <div className="ml-auto flex items-center gap-2">
              <div role="group" aria-label="View" className="flex h-8 overflow-hidden rounded-[4px] border border-line">
                {(["grid", "list"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    aria-label={v === "grid" ? "Grid view" : "List view"}
                    data-view={v}
                    onClick={() => setState((s) => ({ ...s, view: v }))}
                    className={cn(
                      "grid w-9 place-items-center transition-colors",
                      view === v ? "bg-term-green/[0.12] text-term-green shadow-[inset_0_0_0_1px_rgb(57_255_136/0.45)]" : "text-fg/60 hover:text-fg",
                    )}
                  >
                    <OsIcon name={v === "grid" ? "tiles" : "list"} size={15} />
                  </button>
                ))}
              </div>
              <label className="relative flex h-8 items-center rounded-[4px] border border-line pl-2.5 pr-6 text-[11.5px] text-fg/80 focus-within:border-term-green/60">
                <span aria-hidden>Sort:&nbsp;</span>
                <select
                  value={sort}
                  aria-label="Sort projects"
                  data-sort=""
                  onChange={(e) => setState((s) => ({ ...s, sort: e.target.value as SortId }))}
                  className="appearance-none bg-transparent text-fg outline-none"
                >
                  {SORTS.map((s) => (
                    <option key={s.id} value={s.id} className="bg-panel">
                      {s.label}
                    </option>
                  ))}
                </select>
                <OsIcon name="chevron" size={12} className="pointer-events-none absolute right-2 rotate-90 text-fg-muted" />
              </label>
            </div>
          </div>

          {filtersOpen ? (
            <div className="mt-3 rounded-[4px] border border-line/80 @[42rem]:hidden" data-filters-panel="">
              {sidebar}
            </div>
          ) : null}

          <p className="mt-3 flex min-h-5 flex-wrap items-center gap-x-3 text-[11px] text-fg-muted" aria-live="polite" data-result-count={list.length}>
            <span>
              {filtered ? `${list.length} of ${COUNTS.collections.all}` : list.length} {list.length === 1 ? "project" : "projects"}
            </span>
            {filtered ? (
              <button type="button" onClick={reset} data-reset="" className="text-term-green underline decoration-term-green/40 underline-offset-4 hover:decoration-term-green">
                Reset filters
              </button>
            ) : null}
          </p>

          {list.length === 0 ? (
            <Empty search={query.search} onReset={reset} />
          ) : view === "grid" ? (
            <ul className="mt-2 grid gap-3 @[30rem]/main:grid-cols-2 @[46rem]/main:grid-cols-3 @[60rem]/main:grid-cols-4" data-grid="">
              {list.map((p) => (
                <li key={p.slug} className="flex">
                  <Card project={p} onOpen={open(p)} review={review} />
                </li>
              ))}
            </ul>
          ) : (
            <ul className="mt-2 divide-y divide-line/70 border-y border-line/70" data-list="">
              {list.map((p) => (
                <li key={p.slug}>
                  <Row project={p} onOpen={open(p)} review={review} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────── sidebar ── */

function Sidebar({ query, setQuery }: { query: ExplorerQuery; setQuery: (q: Partial<ExplorerQuery>) => void }) {
  const toggle = <T extends string>(list: T[], id: T) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  return (
    <div className="px-3 py-4 text-[12px]" data-sidebar="">
      <h2 className="px-1.5 text-[11.5px] tracking-[0.06em] text-fg/70">PROJECT EXPLORER</h2>
      <ul className="mt-2 space-y-0.5">
        {COLLECTIONS.map((c) => {
          const active = query.collection === c.id;
          return (
            <li key={c.id}>
              <button
                type="button"
                aria-pressed={active}
                data-collection={c.id}
                onClick={() => setQuery({ collection: c.id })}
                className={cn(
                  "flex h-[30px] w-full items-center gap-2.5 rounded-[3px] border px-2 text-left transition-colors",
                  active ? "border-term-green/55 bg-term-green/[0.09] text-fg" : "border-transparent text-fg/80 hover:bg-white/[0.03] hover:text-fg",
                )}
              >
                <OsIcon name={COLLECTION_GLYPH[c.id]} size={15} className={active ? "text-term-green" : "text-fg/60"} />
                <span className="flex-1 truncate">{c.label}</span>
                <span className="text-[11px] text-fg/60">{COUNTS.collections[c.id]}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mt-3 border-t border-line/80 pt-3">
        <h2 className="px-1.5 text-[11.5px] tracking-[0.06em] text-fg/70">FILTERS</h2>
        <fieldset className="mt-2.5">
          <legend className="px-1.5 text-[12px] text-term-cyan">Discipline</legend>
          <ul className="mt-1.5">
            {DISCIPLINES.map((d) => (
              <li key={d.id}>
                <Check
                  label={d.label}
                  count={COUNTS.disciplines[d.id]}
                  color={ACCENT_VAR[d.accent]}
                  checked={query.disciplines.includes(d.id)}
                  onChange={() => setQuery({ disciplines: toggle(query.disciplines, d.id) })}
                  data={{ "data-discipline": d.id }}
                />
              </li>
            ))}
          </ul>
        </fieldset>
        <fieldset className="mt-2 border-t border-line/80 pt-2">
          <legend className="px-1.5 text-[12px] text-term-cyan">Status</legend>
          <ul className="mt-1.5">
            {STATUSES.map((s) => (
              <li key={s.id}>
                <Check
                  label={s.label}
                  count={COUNTS.statuses[s.id]}
                  color="var(--color-term-green)"
                  checked={query.statuses.includes(s.id)}
                  onChange={() => setQuery({ statuses: toggle(query.statuses, s.id) })}
                  data={{ "data-status": s.id }}
                />
              </li>
            ))}
          </ul>
        </fieldset>
      </div>

      <div className="mt-3 border-t border-line/80 px-1.5 pt-3" data-stats="">
        <p className="text-[12px] text-term-green">~ $ projects --stats</p>
        <dl className="mt-1.5 grid grid-cols-[6.5rem_1rem_auto] gap-y-0.5 text-[11.5px] text-fg/80">
          {STATS.map((s) => (
            <div key={s.label} className="contents">
              <dt>{s.label}</dt>
              <dd aria-hidden>:</dd>
              <dd data-stat={s.label}>{s.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

function Check({
  label,
  count,
  color,
  checked,
  onChange,
  data,
}: {
  label: string;
  count: number;
  color: string;
  checked: boolean;
  onChange: () => void;
  data: Record<string, string>;
}) {
  const id = useId();
  const empty = count === 0 && !checked;
  return (
    <label
      htmlFor={id}
      className={cn("flex h-[25px] items-center gap-2.5 rounded-[3px] px-1.5", empty ? "cursor-default opacity-45" : "cursor-pointer hover:bg-white/[0.03]")}
      style={{ "--c": color } as CSSProperties}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={empty}
        onChange={onChange}
        {...data}
        className="proj-check h-[13px] w-[13px] shrink-0 appearance-none rounded-[2px] border"
      />
      <span className="flex-1 truncate text-fg/85">{label}</span>
      <span className="text-[11px] text-fg/55">{count}</span>
    </label>
  );
}

/* ───────────────────────────────────────────────────────────── cards ── */

const href = (p: Project) => asset(`/projects/${p.slug}`);

function Card({ project: p, onOpen, review }: { project: Project; onOpen: (e: React.MouseEvent<HTMLAnchorElement>) => void; review: boolean }) {
  const primary = primaryDiscipline(p);
  return (
    <a
      href={href(p)}
      onClick={onOpen}
      data-project={p.slug}
      aria-label={`${displayName(p)} — ${statusName(p)}. ${p.description}`}
      className="proj-card group flex w-full flex-col overflow-hidden rounded-[6px] border bg-panel/50 outline-none"
      style={{ "--c": ACCENT_VAR[accentOf(p)] } as CSSProperties}
    >
      <ProjectCover project={p} className="aspect-[16/9] border-b border-line/70" />
      <div className="flex flex-1 flex-col px-3 pb-2.5 pt-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
          <DisciplineTags project={p} />
          <StatusMark project={p} className="ml-auto pl-1" />
        </div>
        <h3 className="mt-2 truncate text-[15px] font-semibold leading-tight text-fg">{displayName(p)}</h3>
        <p className="mt-1 line-clamp-3 text-[11.5px] leading-[17px] text-fg/70">{p.description}</p>
        {review ? <Gaps project={p} /> : null}
        <div className="mt-auto flex items-center gap-2 pt-2.5 text-[11px] text-fg/75">
          <OsIcon name={primary ? DISCIPLINE_GLYPH[primary.id] : "code"} size={14} className="shrink-0" />
          <span className="min-w-0 flex-1 truncate">{p.technologies.slice(0, 3).join(" · ")}</span>
          <OsIcon name="arrow-ne" size={14} className="shrink-0 text-fg/60 transition-colors group-hover:text-[var(--c)]" />
        </div>
      </div>
    </a>
  );
}

function Row({ project: p, onOpen, review }: { project: Project; onOpen: (e: React.MouseEvent<HTMLAnchorElement>) => void; review: boolean }) {
  const primary = primaryDiscipline(p);
  return (
    <a
      href={href(p)}
      onClick={onOpen}
      data-project={p.slug}
      className="proj-row group grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-3 px-1.5 py-2.5 outline-none @[44rem]/main:grid-cols-[1.25rem_minmax(0,13rem)_minmax(0,1fr)_auto_auto_5.5rem]"
      style={{ "--c": ACCENT_VAR[accentOf(p)] } as CSSProperties}
    >
      <OsIcon name={primary ? DISCIPLINE_GLYPH[primary.id] : "code"} size={15} className="text-[var(--c)]" />
      <span className="min-w-0">
        <span className="block truncate text-[13px] font-semibold text-fg group-hover:text-[var(--c)]">{displayName(p)}</span>
        <span className="block truncate text-[11px] text-fg/60 @[44rem]/main:hidden">{p.description}</span>
        {review ? <Gaps project={p} /> : null}
      </span>
      <span className="hidden truncate text-[11.5px] text-fg/65 @[44rem]/main:block">{p.description}</span>
      <span className="hidden items-center gap-1.5 @[44rem]/main:flex">
        <DisciplineTags project={p} />
      </span>
      <StatusMark project={p} />
      <span className="hidden text-right text-[11px] text-fg/55 @[44rem]/main:block">{p.year ?? "—"}</span>
    </a>
  );
}

function Empty({ search, onReset }: { search: string; onReset: () => void }) {
  return (
    <div className="mt-4 rounded-[4px] border border-dashed border-line-strong px-5 py-8 text-[12px]" data-empty="">
      <p className="text-fg/80">
        <span className="text-term-green">~ $</span> ls ~/projects{search.trim() ? ` | grep "${search.trim()}"` : ""}
      </p>
      <p className="mt-2 text-fg-muted">No project matches these filters.</p>
      <button type="button" onClick={onReset} className="mt-4 h-8 rounded-[4px] border border-term-green/50 px-3 text-[11.5px] text-term-green hover:bg-term-green/[0.08]">
        Reset filters
      </button>
    </div>
  );
}

/** Review mode only: how many content gaps a project has. */
function Gaps({ project }: { project: Project }) {
  const n = auditProject(project).length;
  return (
    <p className="mt-1 text-[10.5px] text-term-yellow/85" data-gaps={n}>
      review · {n ? `${n} gaps` : "complete"}
    </p>
  );
}
