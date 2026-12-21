"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import {
  captionOf,
  disciplineInfo,
  EVIDENCE,
  gridKey,
  relatedOf,
  shortApplications,
  SKILL_DISCIPLINES,
  STACK_LAYERS,
  TYPE_GROUPS,
  TYPE_LABEL,
  type SkillsState,
  type SortKey,
  type TypeFilter,
} from "@/os/skills-model";
import type { Skill, SkillDisciplineId, SkillEvidence } from "@/types";

import { OsIcon, type Glyph } from "../../icons";
import { countsFor, evidenceFor } from "./skills-ui";

const tint = (s: Skill) => ({ "--c": disciplineInfo(s.discipline).color }) as CSSProperties;

/* ──────────────────────────────────────────────────────────── panel ── */

export function Panel({
  icon,
  title,
  path,
  aside,
  className,
  bodyClassName,
  children,
}: {
  icon: Glyph;
  title: string;
  path?: string;
  aside?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("flex min-h-0 flex-col rounded-[6px] border border-term-green/25 bg-[#070b0a]", className)} aria-label={title}>
      <header className="flex h-10 shrink-0 items-center gap-3 border-b border-term-green/20 px-4">
        <OsIcon name={icon} size={18} className="shrink-0 text-term-green" />
        <h2 className="shrink-0 text-[14px] text-fg">{title}</h2>
        {path ? <span className="truncate text-[12px] text-fg/60">{path}</span> : null}
        {aside ? <div className="ml-auto flex min-w-0 items-center gap-2">{aside}</div> : null}
      </header>
      <div className={cn("min-h-0 flex-1 p-3", bodyClassName)}>{children}</div>
    </section>
  );
}

/* ──────────────────────────────────────────────────────────── tiles ── */

/**
 * Periodic-table tiles. Hovering one lifts it and its verified relations
 * and dims the rest (never below legibility); arrow keys move between
 * tiles, Enter or Space selects.
 */
export function TileGrid({
  list,
  all,
  selected,
  onSelect,
  size = "matrix",
  label,
}: {
  list: readonly Skill[];
  all: readonly Skill[];
  selected: string;
  onSelect: (id: string, open?: boolean) => void;
  size?: "matrix" | "small";
  label: string;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const grid = useRef<HTMLUListElement>(null);
  const lit = useMemo(() => {
    const h = list.find((s) => s.id === hover);
    return h ? new Set([h.id, ...relatedOf(h, all).map((r) => r.id)]) : null;
  }, [hover, list, all]);
  const tabStop = list.some((s) => s.id === (focus ?? selected)) ? (focus ?? selected) : list[0]?.id;

  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect(list[i].id, true);
      return;
    }
    const cols = grid.current ? getComputedStyle(grid.current).gridTemplateColumns.split(" ").length : 6;
    const to = gridKey(i, e.key, cols, list.length);
    if (to === null) return;
    e.preventDefault();
    setFocus(list[to].id);
    grid.current?.querySelectorAll<HTMLButtonElement>("[data-skill]")[to]?.focus();
  };

  if (!list.length) return <p className="px-1 py-6 text-center text-[12px] text-fg-muted">No technology matches these filters.</p>;

  return (
    <ul
      ref={grid}
      aria-label={label}
      onMouseLeave={() => setHover(null)}
      className={cn(
        "grid gap-2",
        size === "matrix" ? "grid-cols-3 @[22rem]/sk:grid-cols-4 @[31rem]/sk:grid-cols-6" : "grid-cols-3 @[26rem]/sk:grid-cols-5 @[40rem]/sk:grid-cols-7 @[52rem]/sk:grid-cols-9",
      )}
      data-tiles={list.length}
    >
      {list.map((s, i) => (
        <li key={s.id}>
          <button
            type="button"
            className={cn("sk-tile flex w-full flex-col items-center justify-center gap-0.5 px-0.5 text-center", size === "matrix" ? "h-[56px]" : "h-[50px]")}
            style={tint(s)}
            aria-pressed={s.id === selected}
            aria-label={`${s.name} — ${disciplineInfo(s.discipline).name}`}
            title={s.reviewOnly ? `${s.name} — unconfirmed (review mode only)` : s.name}
            data-review={s.reviewOnly ? "" : undefined}
            tabIndex={s.id === tabStop ? 0 : -1}
            data-skill={s.id}
            data-related={lit && lit.has(s.id) && s.id !== hover ? "" : undefined}
            data-dim={lit && !lit.has(s.id) ? "" : undefined}
            onMouseEnter={() => setHover(s.id)}
            onFocus={() => {
              setFocus(s.id);
              setHover(s.id);
            }}
            onBlur={() => setHover(null)}
            onKeyDown={(e) => onKey(e, i)}
            onClick={() => onSelect(s.id, true)}
          >
            <span className={cn("sk-sym font-semibold leading-none", size === "matrix" ? "text-[21px]" : "text-[16px]")}>{s.symbol}</span>
            <span className={cn("w-full truncate text-fg/85", size === "matrix" ? "text-[10.5px] tracking-[-0.01em]" : "text-[10px]")}>{captionOf(s)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function Legend({ list }: { list: readonly Skill[] }) {
  const general = list.some((s) => s.discipline === "general");
  return (
    <ul className="mt-2.5 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[10px] tracking-[-0.02em] text-fg/75" aria-label="Discipline colours">
      {[...SKILL_DISCIPLINES, ...(general ? [disciplineInfo("general")] : [])].map((d) => (
        <li key={d.id} className="flex items-center gap-1.5">
          <span aria-hidden className="size-2 rounded-[2px] border-[1.5px]" style={{ borderColor: d.color }} />
          {d.name}
        </li>
      ))}
    </ul>
  );
}

/* ───────────────────────────────────────────────── package manager ── */

export interface PackageProps {
  list: readonly Skill[];
  total: number;
  state: SkillsState;
  set: (patch: Partial<SkillsState>) => void;
  onSelect: (id: string, open?: boolean) => void;
  expanded?: boolean;
}

const SORTABLE: { key: SortKey; label: string; expandedOnly?: boolean; className: string }[] = [
  { key: "name", label: "Package", className: "" },
  { key: "discipline", label: "Discipline", className: "" },
  { key: "type", label: "Type", expandedOnly: true, className: "hidden @[48rem]/sk:block" },
];

export function PackageFilters({ state, set, expanded, count, total }: { state: SkillsState; set: PackageProps["set"]; expanded?: boolean; count: number; total: number }) {
  const active = !!state.q || state.discipline !== "all" || state.type !== "all" || state.evidence !== "all";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative min-w-[12rem] flex-[1_1_14rem]">
        <span className="sr-only">Search technologies</span>
        <OsIcon name="search" size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-fg/60" />
        <input
          type="search"
          value={state.q}
          onChange={(e) => set({ q: e.target.value })}
          onKeyDown={(e) => e.key === "Escape" && state.q && (e.stopPropagation(), set({ q: "" }))}
          placeholder="Search technologies..."
          className="h-8 w-full rounded-[4px] border border-line-strong bg-transparent pl-8 pr-2 text-[12.5px] text-fg outline-none placeholder:text-fg/55 focus:border-term-green/70"
          data-pkg-search=""
        />
      </label>
      <Select
        label="Discipline"
        value={state.discipline}
        onChange={(v) => set({ discipline: v as SkillDisciplineId | "all" })}
        options={[{ value: "all", label: "All disciplines" }, ...SKILL_DISCIPLINES.map((d) => ({ value: d.id, label: d.name }))]}
        data="discipline"
      />
      {expanded ? (
        <>
          <Select
            label="Type"
            value={state.type}
            onChange={(v) => set({ type: v as TypeFilter })}
            options={[
              { value: "all", label: "All types" },
              { value: "technologies", label: "Technologies" },
              ...TYPE_GROUPS.map((g) => ({ value: g.id, label: g.label })),
            ]}
            data="type"
          />
          <Select
            label="Evidence"
            value={state.evidence}
            onChange={(v) => set({ evidence: v as SkillEvidence | "all" })}
            options={[{ value: "all", label: "All evidence" }, ...EVIDENCE.map((e) => ({ value: e.id, label: e.label }))]}
            data="evidence"
          />
        </>
      ) : null}
      {active ? (
        <button
          type="button"
          onClick={() => set({ q: "", discipline: "all", type: "all", evidence: "all" })}
          className="flex h-8 items-center gap-1.5 rounded-[4px] border border-line px-2.5 text-[12px] text-fg/80 hover:border-term-green/60 hover:text-term-green"
          data-clear-filters=""
        >
          <OsIcon name="close" size={13} />
          Clear
        </button>
      ) : null}
      {expanded ? (
        <span className="ml-auto text-[11px] text-fg-muted" aria-live="polite" data-pkg-count={count}>
          {count === total ? `${total} packages` : `${count} of ${total} packages`}
        </span>
      ) : null}
    </div>
  );
}

function Select({ label, value, onChange, options, data }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; data: string }) {
  return (
    <label className="relative flex-[0_1_13rem]">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 w-full appearance-none rounded-[4px] border border-line-strong bg-bg pl-3 pr-8 text-[12.5px] text-fg outline-none focus:border-term-green/70"
        data-pkg-filter={data}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <OsIcon name="chevron" size={13} strokeWidth={2} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rotate-90 text-fg/70" />
    </label>
  );
}

const EVIDENCE_SHORT: Record<SkillEvidence, string> = { professional: "pro", project: "proj", academic: "acad", learning: "learn" };

/** The package table: sortable headers, arrow keys move the selection. */
export function PackageTable({ list, state, set, onSelect, expanded }: PackageProps) {
  const body = useRef<HTMLDivElement>(null);
  // Keep the selected row in view inside the table only (never the window).
  useEffect(() => {
    const b = body.current;
    const row = b?.querySelector<HTMLElement>(`[data-pkg="${state.selected}"]`);
    if (!b || !row || b.scrollHeight <= b.clientHeight) return;
    if (row.offsetTop < b.scrollTop) b.scrollTop = row.offsetTop;
    else if (row.offsetTop + row.offsetHeight > b.scrollTop + b.clientHeight) b.scrollTop = row.offsetTop + row.offsetHeight - b.clientHeight;
  }, [state.selected]);
  const cols = expanded
    ? "grid-cols-[minmax(0,1.1fr)_minmax(0,1.3fr)] @[36rem]/sk:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1.5fr)] @[48rem]/sk:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.3fr)_7rem_3rem_3rem]"
    : "grid-cols-[minmax(0,1.1fr)_minmax(0,1.3fr)] @[36rem]/sk:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)_minmax(0,1.3fr)]";

  const sortBy = (key: SortKey) => set(state.sort === key ? { dir: state.dir === 1 ? -1 : 1 } : { sort: key, dir: key === "projects" || key === "experience" ? -1 : 1 });
  const ariaSort = (key: SortKey) => (state.sort === key ? (state.dir === 1 ? "ascending" : "descending") : "none");
  const arrow = (key: SortKey) => (state.sort === key ? (state.dir === 1 ? " ↑" : " ↓") : "");

  const move = (e: KeyboardEvent<HTMLElement>, i: number) => {
    let to = -1;
    if (e.key === "ArrowDown") to = Math.min(list.length - 1, i + 1);
    else if (e.key === "ArrowUp") to = Math.max(0, i - 1);
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = list.length - 1;
    else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect(list[i].id, true);
      return;
    }
    if (to < 0) return;
    e.preventDefault();
    onSelect(list[to].id);
    body.current?.querySelectorAll<HTMLElement>("[role=row]")[to]?.focus();
  };

  const header = (key: SortKey, label: string, className = "") => (
    <div key={key} role="columnheader" aria-sort={ariaSort(key)} className={className}>
      <button type="button" onClick={() => sortBy(key)} className="uppercase tracking-[0.04em] hover:text-fg" data-sort={key}>
        {label}
        {arrow(key)}
      </button>
    </div>
  );

  return (
    <div role="grid" aria-label="Packages" aria-rowcount={list.length} className="text-[12.5px]" data-pkg-table={expanded ? "expanded" : "compact"}>
      <div role="row" className={cn("grid gap-3 border-b border-line-strong px-2 pb-2 text-[11px] text-fg/65", cols)}>
        {SORTABLE.filter((c) => expanded || !c.expandedOnly).map((c) => header(c.key, c.label, c.className))}
        <div role="columnheader" className={cn("hidden uppercase tracking-[0.04em] @[36rem]/sk:block")}>
          Application
        </div>
        {expanded ? (
          <>
            <div role="columnheader" className="hidden uppercase tracking-[0.04em] @[48rem]/sk:block">
              Evidence
            </div>
            {header("projects", "Proj", "hidden text-right @[48rem]/sk:block")}
            {header("experience", "Exp", "hidden text-right @[48rem]/sk:block")}
          </>
        ) : null}
      </div>
      <div ref={body} className={cn("relative", !expanded && "max-h-[122px] overflow-y-auto overscroll-contain")} data-pkg-body="">
        {list.length ? (
          list.map((s, i) => {
            const d = disciplineInfo(s.discipline);
            const sel = s.id === state.selected;
            const c = countsFor(s);
            return (
              <div
                key={s.id}
                role="row"
                aria-selected={sel}
                tabIndex={sel || (i === 0 && !list.some((x) => x.id === state.selected)) ? 0 : -1}
                onClick={() => onSelect(s.id, true)}
                onKeyDown={(e) => move(e, i)}
                className={cn("sk-row grid h-[29px] cursor-pointer items-center gap-3 rounded-[3px] border-b border-line/50 px-2", cols)}
                style={tint(s)}
                data-pkg={s.id}
              >
                <div role="gridcell" className="truncate" style={{ color: d.color }}>
                  {s.id}
                  {s.reviewOnly ? <span className="ml-1.5 text-term-yellow" title="Unconfirmed: review mode only">⚑</span> : null}
                </div>
                <div role="gridcell" className="flex min-w-0 items-center gap-2 text-fg/85">
                  <span aria-hidden className="size-3 shrink-0 rounded-[2px] border-[1.5px]" style={{ borderColor: d.color }} />
                  <span className="truncate">{d.name}</span>
                </div>
                {expanded ? (
                  <div role="gridcell" className="hidden truncate text-fg/75 @[48rem]/sk:block">
                    {TYPE_LABEL[s.type]}
                  </div>
                ) : null}
                <div role="gridcell" className="hidden truncate text-fg/85 @[36rem]/sk:block">
                  {shortApplications(s) || <span className="text-fg-muted">—</span>}
                </div>
                {expanded ? (
                  <>
                    <div role="gridcell" className="hidden truncate text-[11px] text-fg/70 @[48rem]/sk:block">
                      {evidenceFor(s).map((e) => EVIDENCE_SHORT[e]).join(" · ") || <span className="text-fg-muted">—</span>}
                    </div>
                    <div role="gridcell" className="hidden text-right tabular-nums text-fg/80 @[48rem]/sk:block">
                      {c.projects || <span className="text-fg-muted">0</span>}
                    </div>
                    <div role="gridcell" className="hidden text-right tabular-nums text-fg/80 @[48rem]/sk:block">
                      {c.experience || <span className="text-fg-muted">0</span>}
                    </div>
                  </>
                ) : null}
              </div>
            );
          })
        ) : (
          <p className="px-2 py-4 text-[12px] text-fg-muted">No package matches these filters.</p>
        )}
      </div>
    </div>
  );
}

/* ───────────────────────────────────────────────────────── stack ── */

/**
 * Stack View: six conceptual layers, top (intelligence) to bottom
 * (silicon). Expandable; the selected technology's layer starts open.
 */
export function StackView({ list, all, selected, onSelect }: { list: readonly Skill[]; all: readonly Skill[]; selected: string; onSelect: (id: string, open?: boolean) => void }) {
  const selLayer = all.find((s) => s.id === selected)?.layer;
  const [open, setOpen] = useState<Set<string>>(() => new Set(selLayer ? [selLayer] : [STACK_LAYERS[0].id]));
  const outside = list.filter((s) => !s.layer);
  const toggle = (id: string) =>
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <div className="space-y-2" data-stack="">
      <p className="px-1 text-[11.5px] text-fg/65">A conceptual organisation of engineering capabilities, from intelligence down to silicon — not a software architecture.</p>
      {STACK_LAYERS.map((l, i) => {
        const items = list.filter((s) => s.layer === l.id);
        const isOpen = open.has(l.id);
        const color = disciplineInfo(l.accent).color;
        return (
          <section key={l.id} className="rounded-[6px] border border-line bg-[#070b0a]" style={{ "--c": color } as CSSProperties} data-layer={l.id}>
            <h3>
              <button
                type="button"
                onClick={() => toggle(l.id)}
                aria-expanded={isOpen}
                className="flex w-full items-center gap-3 rounded-[6px] py-2.5 pl-0 pr-3 text-left hover:bg-white/[0.03] focus-visible:outline-2 focus-visible:outline-dashed focus-visible:outline-term-green"
              >
                <span aria-hidden className="h-9 w-[3px] shrink-0 rounded-r-[2px]" style={{ background: color }} />
                <span className="w-7 shrink-0 text-[12px] tabular-nums" style={{ color }}>
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13.5px] text-fg">{l.name}</span>
                  <span className="block truncate text-[11px] text-fg/60">{l.blurb}</span>
                </span>
                <span className="shrink-0 text-[11px] text-fg-muted">{items.length}</span>
                <OsIcon name="chevron" size={13} strokeWidth={2} className={cn("shrink-0 text-fg/60 transition-transform motion-reduce:transition-none", isOpen && "rotate-90")} />
              </button>
            </h3>
            {isOpen ? (
              <div className="border-t border-line/70 p-3">
                <TileGrid list={items} all={all} selected={selected} onSelect={onSelect} size="small" label={l.name} />
              </div>
            ) : null}
          </section>
        );
      })}
      {outside.length ? (
        <p className="flex flex-wrap items-center gap-1.5 px-1 pt-1 text-[11px] text-fg/60" data-stack-outside="">
          <span className="mr-1">Outside the layers (tools &amp; competencies):</span>
          {outside.map((s) => (
            <button key={s.id} type="button" onClick={() => onSelect(s.id, true)} className="sk-tag px-1.5 py-[1px] text-fg/80" style={tint(s)}>
              {s.name}
            </button>
          ))}
        </p>
      ) : null}
    </div>
  );
}
