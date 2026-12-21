"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";

import { skills } from "@/data/skills";
import { cn } from "@/lib/utils";
import { treeKey, visibleRows } from "@/os/education-model";
import {
  disciplineInfo,
  featured,
  filtersActive,
  filterSkills,
  navFor,
  SKILLS_DEFAULT_OPEN,
  skillsTree,
  sortSkills,
  TYPE_GROUPS,
  VIEWS,
  type SkillNode,
  type SkillsState,
  type SkillsView,
} from "@/os/skills-model";
import type { SkillDisciplineId } from "@/types";

import { OsIcon, type Glyph } from "../../icons";
import { useReviewMode } from "../projects/review";
import { Inspector } from "./Inspector";
import { SkillMap } from "./SkillMap";
import { countsFor, evidenceFor, loadSkillsState, saveSkillsState, visibleSkills } from "./skills-ui";
import { Legend, PackageFilters, PackageTable, Panel, StackView, TileGrid } from "./views";

/**
 * SKILLS — the engineering knowledge matrix (approved reference, 2026-12-21).
 *
 *   left    ~/skills navigator (a tree: arrow keys, Enter)
 *   header  / SKILLS · tagline · schematic line art
 *   tabs    Knowledge Matrix · Package Manager · Skill Map · Stack View
 *   main    the selected view (all four read data/skills.ts)
 *   right   Technology Inspector
 *
 * Selection, view and filters persist (localStorage, validated on load).
 * Narrow windows fold the navigator into a drawer and the inspector into
 * an overlay with a back button.
 */

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

const ALL_IDS = skills.map((s) => s.id);

export default function SkillsApp() {
  const review = useReviewMode();
  const list = useMemo(() => visibleSkills(review), [review]);
  const [state, setState] = useState<SkillsState>(() => loadSkillsState(ALL_IDS));
  const [rootRef, rootW] = useWidth<HTMLDivElement>();
  const [mainRef, mainW] = useWidth<HTMLDivElement>();
  const [navOpen, setNavOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const opener = useRef<string | null>(null);

  useEffect(() => saveSkillsState(state), [state]);

  const set = (patch: Partial<SkillsState>) => setState((s) => ({ ...s, ...patch }));
  const skill = list.find((s) => s.id === state.selected) ?? list[0];

  const wideNav = rootW === 0 || rootW >= 1100;
  const inspectorCol = rootW === 0 || rootW >= 840;
  const scrollAll = rootW > 0 && rootW < 640;

  const select = (id: string, open = false) => {
    set({ selected: id });
    if (open && !inspectorCol) {
      opener.current = id;
      setInspectorOpen(true);
    }
  };

  const closeInspector = () => {
    setInspectorOpen(false);
    const id = opener.current;
    requestAnimationFrame(() => rootRef.current?.querySelector<HTMLElement>(`[data-skill="${id}"], [data-pkg="${id}"]`)?.focus());
  };

  const filtered = useMemo(() => filterSkills(list, state, evidenceFor), [list, state]);
  const packages = useMemo(() => sortSkills(filtered, state.sort, state.dir, countsFor), [filtered, state.sort, state.dir]);
  const active = filtersActive(state);
  const matrix = useMemo(
    () => (active ? sortSkills(filtered, "featured", 1, countsFor) : state.all ? sortSkills(list, "featured", 1, countsFor) : featured(list)),
    [active, filtered, list, state.all],
  );

  const tree = useMemo(() => skillsTree(list), [list]);
  const toolIds = useMemo(() => list.filter((s) => s.type === "tool").map((s) => s.id), [list]);
  const activate = (node: SkillNode) => {
    const a = node.action;
    const leaveMap = state.view === "map" ? { view: "matrix" as SkillsView } : {};
    if (a.type === "overview") set({ view: "matrix", q: "", discipline: "all", type: "all", evidence: "all" });
    else if (a.type === "discipline") set({ ...leaveMap, discipline: a.id, type: "all" });
    else if (a.type === "filter") set({ view: "packages", type: a.filter, discipline: "all" });
    else if (a.type === "skill") {
      set({ ...leaveMap, selected: a.id, type: "tools", discipline: "all" });
      if (!inspectorCol) {
        opener.current = a.id;
        setInspectorOpen(true);
      }
    } else if (a.type === "map") set({ view: "map" });
    if (!wideNav && a.type !== "none") setNavOpen(false);
  };

  const scope = state.discipline !== "all" ? disciplineInfo(state.discipline) : null;
  const typeLabel = state.type === "technologies" ? "technologies" : state.type !== "all" ? TYPE_GROUPS.find((g) => g.id === state.type)!.label.toLowerCase() : null;
  const onDiscipline = (id: SkillDisciplineId) => set({ view: "matrix", discipline: id, type: "all" });

  const views = (
    <>
      {state.view === "matrix" ? (
        <div className="space-y-3">
          <Panel
            icon="grid"
            title="Engineering Skills Matrix"
            aside={
              <>
                {scope || typeLabel || state.q ? (
                  <span className="truncate text-[11px] text-fg/70" data-matrix-scope="">
                    {[scope ? `${scope.dir}/` : null, typeLabel, state.q ? `“${state.q}”` : null].filter(Boolean).join(" · ")} · {matrix.length}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => set({ all: !state.all })}
                    aria-pressed={state.all}
                    className="shrink-0 rounded-[4px] border border-line px-2 py-[3px] text-[11px] text-fg/75 hover:border-term-green/60 hover:text-term-green"
                    data-matrix-all=""
                  >
                    {state.all ? "featured 24" : `all ${list.length}`}
                  </button>
                )}
                <span className="hidden shrink-0 text-[11.5px] text-fg/65 @[40rem]/sk:inline">Click a technology to inspect →</span>
              </>
            }
          >
            <TileGrid list={matrix} all={list} selected={skill.id} onSelect={select} label="Engineering skills" />
            <Legend list={matrix} />
          </Panel>
          <Panel icon="terminal" title="Package Manager" path="~/skills/pkg" bodyClassName="space-y-3">
            <PackageFilters state={state} set={set} count={packages.length} total={list.length} />
            <PackageTable list={packages} total={list.length} state={state} set={set} onSelect={select} />
          </Panel>
        </div>
      ) : state.view === "packages" ? (
        <Panel icon="terminal" title="Package Manager" path="~/skills/pkg" bodyClassName="space-y-3">
          <PackageFilters state={state} set={set} expanded count={packages.length} total={list.length} />
          <PackageTable list={packages} total={list.length} state={state} set={set} onSelect={select} expanded />
          <p className="px-2 text-[10.5px] leading-[15px] text-fg-muted">
            Evidence and counts are derived from the projects, roles, courses and training linked to each package. No versions, sizes or proficiency scores: this is a
            portfolio explorer, not an installer.
          </p>
        </Panel>
      ) : state.view === "map" ? (
        <Panel
          icon="nodes"
          title="Skill Map"
          path="~/skills/skill-map"
          aside={
            <label className="flex min-w-0 items-center gap-2 text-[11.5px] text-fg/70">
              <span className="hidden @[34rem]/sk:inline">focus</span>
              <select
                value={skill.id}
                onChange={(e) => select(e.target.value)}
                className="h-8 min-w-0 max-w-[12rem] rounded-[4px] border border-line-strong bg-bg px-2 text-[12px] text-fg outline-none focus:border-term-green/70"
                data-map-focus=""
              >
                {[...list].sort((a, b) => a.name.localeCompare(b.name)).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          }
        >
          <SkillMap skill={skill} all={list} portrait={mainW > 0 && mainW < 520} onSelect={select} onDiscipline={onDiscipline} />
        </Panel>
      ) : (
        <Panel icon="layers" title="Stack View" path="~/skills/stack">
          <StackView list={active ? filtered : list} all={list} selected={skill.id} onSelect={select} />
        </Panel>
      )}
    </>
  );

  return (
    <div
      ref={rootRef}
      className="relative flex h-full min-h-0 bg-bg font-mono font-[450] text-fg"
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        if (inspectorOpen) {
          e.stopPropagation();
          closeInspector();
        } else if (navOpen) {
          e.stopPropagation();
          setNavOpen(false);
        }
      }}
      data-skills=""
    >
      {/* Navigator */}
      {wideNav ? (
        <aside className="w-[clamp(13rem,17%,16.5rem)] shrink-0 overflow-y-auto border-r border-line/80 p-3" aria-label="Skills files">
          <Navigator tree={tree} selected={navFor(state, toolIds)} onActivate={activate} />
        </aside>
      ) : navOpen ? (
        <>
          <button type="button" aria-label="Close navigator" className="absolute inset-0 z-10 bg-black/50" onClick={() => setNavOpen(false)} />
          <aside className="absolute inset-y-0 left-0 z-20 w-[min(17rem,86%)] overflow-y-auto border-r border-line bg-bg p-3 shadow-2xl" aria-label="Skills files">
            <Navigator tree={tree} selected={navFor(state, toolIds)} onActivate={activate} autoFocus />
          </aside>
        </>
      ) : null}

      {/* Content */}
      <div className={cn("@container/skh flex min-w-0 flex-1 flex-col px-4 pt-3", scrollAll ? "overflow-y-auto pb-4" : "min-h-0")}>
        <header className="flex shrink-0 items-center gap-4 border-b border-line/70 pb-2.5">
          {!wideNav ? (
            <button
              type="button"
              onClick={() => setNavOpen(true)}
              aria-expanded={navOpen}
              className="flex h-9 shrink-0 items-center gap-2 rounded-[4px] border border-line px-2.5 text-[12px] text-term-green hover:border-term-green/60"
              data-nav-toggle=""
            >
              <OsIcon name="folder" size={16} />
              <span className="hidden @[30rem]/skh:inline">~/skills</span>
            </button>
          ) : null}
          <h1 className="flex shrink-0 items-baseline gap-3 text-[26px] font-bold leading-none tracking-[0.02em] @[40rem]/skh:text-[32px]">
            <span aria-hidden className="text-term-green">/</span>
            SKILLS
          </h1>
          <span aria-hidden className="hidden h-9 w-px bg-line-strong @[46rem]/skh:block" />
          <p className="hidden min-w-0 text-[12px] leading-[18px] text-fg/75 @[46rem]/skh:block">Engineering capabilities, technologies &amp; practical application.</p>
          <SchematicArt className="ml-auto hidden h-[46px] w-auto shrink-0 @[60rem]/skh:block" />
        </header>
        <p className="mt-2 shrink-0 text-[12px] text-fg/70 @[46rem]/skh:hidden">Engineering capabilities, technologies &amp; practical application.</p>

        <Tabs view={state.view} onChange={(view) => set({ view })} />

        <div className={cn("mt-3 flex gap-3", !scrollAll && "min-h-0 flex-1")}>
          <div ref={mainRef} className={cn("@container/sk min-w-0 flex-1", !scrollAll && "overflow-y-auto overscroll-contain pb-4")} data-skills-main={state.view}>
            {views}
          </div>
          {inspectorCol && skill ? (
            <div className="w-[clamp(18rem,33%,26rem)] shrink-0 pb-4">
              <Inspector skill={skill} all={list} review={review} onSelect={select} />
            </div>
          ) : null}
        </div>
      </div>

      {/* Narrow windows: the inspector as an overlay */}
      {!inspectorCol && inspectorOpen && skill ? (
        <>
          <button type="button" aria-label="Close inspector" className="absolute inset-0 z-30 bg-black/55" onClick={closeInspector} />
          <div className="absolute inset-y-0 right-0 z-40 w-[min(26rem,100%)] bg-bg p-2 shadow-2xl" role="dialog" aria-modal="true" aria-label={`${skill.name}: Technology Inspector`} data-inspector-overlay="">
            <Inspector skill={skill} all={list} review={review} onSelect={(id) => set({ selected: id })} onBack={closeInspector} />
          </div>
        </>
      ) : null}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────── tabs ── */

function Tabs({ view, onChange }: { view: SkillsView; onChange: (v: SkillsView) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    let to = -1;
    if (e.key === "ArrowRight") to = (i + 1) % VIEWS.length;
    else if (e.key === "ArrowLeft") to = (i + VIEWS.length - 1) % VIEWS.length;
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = VIEWS.length - 1;
    if (to < 0) return;
    e.preventDefault();
    onChange(VIEWS[to].id);
    ref.current?.querySelectorAll<HTMLButtonElement>("[role=tab]")[to]?.focus();
  };
  return (
    <div ref={ref} role="tablist" aria-label="Skills views" className="mt-2.5 grid shrink-0 grid-cols-2 gap-2 @[44rem]/skh:grid-cols-4 @[44rem]/skh:gap-3">
      {VIEWS.map((v, i) => (
        <button
          key={v.id}
          type="button"
          role="tab"
          aria-selected={view === v.id}
          tabIndex={view === v.id ? 0 : -1}
          onClick={() => onChange(v.id)}
          onKeyDown={(e) => onKey(e, i)}
          className="sk-tab flex h-10 items-center justify-center gap-2.5 rounded-[5px] border border-line-strong px-2 text-[12.5px] text-fg/80 hover:border-term-green/50 hover:text-fg @[44rem]/skh:h-10 @[44rem]/skh:text-[13.5px]"
          data-view-tab={v.id}
        >
          <OsIcon name={v.icon as Glyph} size={19} strokeWidth={1.5} className={view === v.id ? "text-term-green" : "text-fg/75"} />
          <span className="truncate">{v.label}</span>
        </button>
      ))}
    </div>
  );
}

/* ────────────────────────────────────────────────────────── navigator ── */

const NODE_ICON: Record<SkillNode["icon"], Glyph> = { skills: "skills", folder: "folder", file: "file", nodes: "nodes" };

function Navigator({ tree, selected, onActivate, autoFocus }: { tree: SkillNode[]; selected: string; onActivate: (n: SkillNode) => void; autoFocus?: boolean }) {
  const [open, setOpen] = useState<Set<string>>(() => new Set(SKILLS_DEFAULT_OPEN));
  const [focus, setFocus] = useState(selected);
  const ref = useRef<HTMLUListElement>(null);
  const rows = visibleRows<SkillNode>(tree, open);
  const focusId = rows.some((r) => r.node.id === focus) ? focus : rows[0]?.node.id;

  const toggle = (id: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  useEffect(() => {
    if (autoFocus) ref.current?.querySelector<HTMLElement>(`[data-node="${focusId}"]`)?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onKey = (e: KeyboardEvent<HTMLElement>, node: SkillNode) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (node.dir && node.children?.length && !open.has(node.id)) toggle(node.id);
      onActivate(node);
      return;
    }
    const r = treeKey(rows, open, node.id, e.key);
    if (!r) return;
    e.preventDefault();
    if (r.toggle) toggle(r.toggle);
    setFocus(r.focus);
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>(`[data-node="${r.focus}"]`)?.focus());
  };

  return (
    <nav aria-label="~/skills">
      <p className="mb-2 flex items-center gap-2.5 border-b border-line/70 px-2 pb-2.5 text-[14px] text-term-green">
        <OsIcon name="folder" size={18} />
        ~/skills
      </p>
      <ul ref={ref} role="tree" aria-label="~/skills" className="text-[12.5px]" data-tree="">
        {rows.map(({ node, depth }) => {
          const expandable = node.dir && !!node.children?.length;
          const isOpen = open.has(node.id);
          const isSel = node.id === selected;
          const disc = node.action.type === "discipline" ? disciplineInfo(node.action.id) : null;
          return (
            <li
              key={node.id}
              role="treeitem"
              aria-level={depth + 1}
              aria-expanded={expandable ? isOpen : undefined}
              aria-selected={isSel}
              tabIndex={node.id === focusId ? 0 : -1}
              data-node={node.id}
              onFocus={() => setFocus(node.id)}
              onKeyDown={(e) => onKey(e, node)}
              onClick={() => {
                if (expandable && (!isOpen || node.action.type === "none")) toggle(node.id);
                onActivate(node);
              }}
              className={cn(
                "flex h-[30px] cursor-pointer items-center gap-1.5 rounded-[4px] border pr-2 outline-none",
                "hover:bg-white/[0.04] focus-visible:ring-1 focus-visible:ring-term-green/70",
                isSel ? "border-term-green/55 bg-term-green/[0.12] text-term-green" : "border-transparent",
              )}
              style={{ paddingLeft: 6 + depth * 16 } as CSSProperties}
            >
              {expandable ? (
                <span
                  aria-hidden
                  onClick={(e) => {
                    e.stopPropagation();
                    toggle(node.id);
                  }}
                  className="grid size-4 shrink-0 place-items-center text-fg/60 hover:text-fg"
                >
                  <OsIcon name="chevron" size={12} strokeWidth={2} className={cn("transition-transform motion-reduce:transition-none", isOpen && "rotate-90")} />
                </span>
              ) : (
                <span aria-hidden className="size-4 shrink-0" />
              )}
              <span className="flex shrink-0" style={{ color: !isSel && disc ? disc.color : undefined }}>
                <OsIcon name={NODE_ICON[node.icon]} size={16} strokeWidth={1.4} />
              </span>
              <span className={cn("min-w-0 flex-1 truncate", !isSel && "text-fg/90")}>{node.name}</span>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/* ─────────────────────────────────────────────────────────────── art ── */

/** Decorative schematic: circuit traces, a bar chart, two gears and a layer stack. */
function SchematicArt({ className }: { className?: string }) {
  const gear = (cx: number, cy: number, r: number, teeth: number) => {
    const pts: string[] = [];
    for (let i = 0; i < teeth * 2; i++) {
      const a = (Math.PI * i) / teeth;
      const rr = i % 2 ? r : r + r * 0.28;
      const a2 = a + Math.PI / teeth;
      pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)} ${(cy + rr * Math.sin(a)).toFixed(1)}`, `${(cx + rr * Math.cos(a2)).toFixed(1)} ${(cy + rr * Math.sin(a2)).toFixed(1)}`);
    }
    return `M${pts.join("L")}Z`;
  };
  return (
    <svg viewBox="0 0 330 70" className={cn("text-term-green", className)} aria-hidden fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinejoin="round" opacity={0.8}>
      <path d="M0 62H70l6-6h20l5 5h36M40 66h60l5-4" opacity={0.45} />
      <path d="M104 62V48h10v14M118 62V40h8v22M130 62V30h8v32" opacity={0.7} />
      <path d="M144 62h20l6-8h14" opacity={0.5} />
      <path d={gear(206, 30, 15, 8)} />
      <circle cx={206} cy={30} r={6} />
      <path d={gear(240, 48, 9, 7)} />
      <circle cx={240} cy={48} r={3.5} />
      <path d="M272 18l26-11 26 11-26 11z" />
      <path d="M272 30l26 11 26-11M272 42l26 11 26-11M272 54l26 11 26-11" />
      <path d="M252 62h18M230 64h8" opacity={0.45} />
    </svg>
  );
}
