"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent } from "react";

import { academicDisciplines, academicDocuments, certifications, training } from "@/data/education";
import { asset } from "@/lib/site";
import { cn } from "@/lib/utils";
import {
  DEFAULT_OPEN,
  educationTree,
  parseAcademicArg,
  portraitBoard,
  treeKey,
  visibleRows,
  wideBoard,
  type TreeNode,
} from "@/os/education-model";
import { displayName } from "@/os/project-explorer";
import { coverOf } from "@/os/project-model";

import { useDesktop } from "../../DesktopProvider";
import { OsIcon } from "../../icons";
import { useWindow } from "../../window-context";
import { graduationProject, openAcademic } from "./education-ui";
import { Motherboard } from "./Motherboard";

/**
 * EDUCATION — the academic motherboard (approved reference, 2026-12-21).
 *
 *   left     ~/education navigator (a tree: arrow keys, Enter)
 *   header   / EDUCATION · tagline · decorative campus line art
 *   board    Birzeit University as the CPU, four discipline modules, traces
 *            with the electrical pulse (Motherboard.tsx)
 *   panels   Certifications · Currently Learning · Graduation Project
 *
 * Every item opens the academic popup (AcademicDetail.tsx) or, for the
 * graduation project, the existing case-study window. Data:
 * data/education.ts. Narrow windows fold the navigator into a drawer and
 * switch to the portrait board; panels stack.
 */

const WIDE_BOARD = wideBoard();
const PORTRAIT_BOARD = portraitBoard();

const subscribeVisibility = (cb: () => void) => {
  document.addEventListener("visibilitychange", cb);
  return () => document.removeEventListener("visibilitychange", cb);
};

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

/** The tree node an open popup corresponds to. */
function nodeForArg(arg: string | undefined): string | null {
  const a = parseAcademicArg(arg);
  if (!a) return null;
  if (a.kind === "university") return "university";
  if (a.kind === "dir") return a.id;
  return `${a.kind}-${a.id}`;
}

export default function EducationApp() {
  const desktop = useDesktop();
  const win = useWindow();
  const pageHidden = useSyncExternalStore(subscribeVisibility, () => document.hidden, () => false);
  const [rootRef, rootW] = useWidth<HTMLDivElement>();
  const [mainRef, mainW] = useWidth<HTMLDivElement>();
  const [navOpen, setNavOpen] = useState(false);
  const [navSel, setNavSel] = useState("overview");

  const grad = graduationProject();
  const tree = useMemo(
    () =>
      educationTree({
        disciplines: academicDisciplines,
        certifications,
        training,
        documents: academicDocuments,
        graduationProject: grad ? { slug: grad.slug, dir: (grad.name ?? grad.slug).toLowerCase() } : undefined,
      }),
    [grad],
  );

  const popup = desktop.state.windows.find((w) => w.app === "academic" && !w.minimized);
  const popupArg = parseAcademicArg(popup?.arg);
  const selected = popupArg?.kind === "university" ? "university" : popupArg?.kind === "discipline" ? popupArg.id : undefined;
  const treeSel = nodeForArg(popup?.arg) ?? navSel;

  const wideNav = rootW === 0 || rootW >= 960;
  const board = mainW > 0 && mainW < 640 ? PORTRAIT_BOARD : WIDE_BOARD;

  const activate = (node: TreeNode, el: Element) => {
    setNavSel(node.id);
    const a = node.action;
    if (a.type === "overview") {
      const popupWin = desktop.state.windows.find((w) => w.app === "academic");
      if (popupWin) desktop.close(popupWin.id);
      mainRef.current?.scrollTo({ top: 0 });
    } else if (a.type === "popup") openAcademic(desktop, a.arg, el);
    else if (a.type === "project") desktop.launch("project", { arg: a.slug, opener: el });
    if (!wideNav) setNavOpen(false);
  };

  return (
    <div ref={rootRef} className="relative flex h-full min-h-0 bg-bg font-mono font-[450] text-fg" data-education="">
      {/* Navigator */}
      {wideNav ? (
        <aside className="w-[clamp(15rem,20%,19rem)] shrink-0 overflow-y-auto border-r border-line/80 p-3" aria-label="Education files">
          <Navigator tree={tree} selected={treeSel} onActivate={activate} />
        </aside>
      ) : navOpen ? (
        <>
          <button type="button" aria-label="Close navigator" className="absolute inset-0 z-10 bg-black/50" onClick={() => setNavOpen(false)} />
          <aside
            className="absolute inset-y-0 left-0 z-20 w-[min(19rem,86%)] overflow-y-auto border-r border-line bg-bg p-3 shadow-2xl"
            aria-label="Education files"
            onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), setNavOpen(false))}
          >
            <Navigator tree={tree} selected={treeSel} onActivate={activate} autoFocus />
          </aside>
        </>
      ) : null}

      {/* Main */}
      <div ref={mainRef} className="@container/edu min-w-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 pt-3 @[40rem]/edu:px-5" data-edu-main="">
        <header className="flex items-center gap-4 border-b border-line/70 pb-3">
          {!wideNav ? (
            <button
              type="button"
              onClick={() => setNavOpen(true)}
              aria-expanded={navOpen}
              className="flex h-9 shrink-0 items-center gap-2 rounded-[4px] border border-line px-2.5 text-[12px] text-term-green hover:border-term-green/60"
              data-nav-toggle=""
            >
              <OsIcon name="folder" size={16} />
              <span className="hidden @[30rem]/edu:inline">~/education</span>
            </button>
          ) : null}
          <h1 className="flex shrink-0 items-baseline gap-3 text-[26px] font-bold leading-none tracking-[0.02em] @[40rem]/edu:text-[34px]">
            <span aria-hidden className="text-term-green">/</span>
            EDUCATION
          </h1>
          <span aria-hidden className="hidden h-10 w-px bg-line-strong @[46rem]/edu:block" />
          <p className="hidden max-w-[34ch] text-[12px] leading-[18px] text-fg/70 @[46rem]/edu:block">
            Academic foundation, engineering knowledge &amp; continuous learning.
          </p>
          <CampusLines className="ml-auto hidden h-[52px] w-auto shrink-0 @[54rem]/edu:block" />
        </header>
        <p className="mt-2 text-[12px] text-fg/70 @[46rem]/edu:hidden">Academic foundation, engineering knowledge &amp; continuous learning.</p>

        <div className={cn("mx-auto mt-3", board === PORTRAIT_BOARD && "max-w-[30rem]")}>
          <Motherboard
            layout={board}
            paused={!win.visible || pageHidden}
            selected={selected}
            onCpu={(el) => openAcademic(desktop, "university", el)}
            onModule={(d, el) => openAcademic(desktop, `discipline:${d.id}`, el)}
            onBar={(item, el) => {
              if (item === "coursework") openAcademic(desktop, "university", el);
              else if (item === "certifications") openAcademic(desktop, "dir:certifications", el);
              else desktop.launch("projects", { opener: el });
            }}
          />
        </div>

        <div className="mt-4 grid gap-4 @[40rem]/edu:grid-cols-2 @[54rem]/edu:grid-cols-[1fr_1.05fr_0.95fr]">
          <Panel icon="award" title="Certifications" action={{ label: "All certifications", icon: "external", run: (el) => openAcademic(desktop, "dir:certifications", el) }}>
            <ul className="space-y-2" data-certifications="">
              {certifications.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={(e) => openAcademic(desktop, `cert:${c.id}`, e.currentTarget)} className="edu-row" data-cert={c.id} aria-label={`${c.issuer} — ${c.title}: details`}>
                    <span className="min-w-0 flex-1 truncate">
                      {c.issuer} — {c.title.replace(/\s+(Nanodegree|Program)$/i, "")}
                    </span>
                    <span aria-hidden className="grid size-[18px] shrink-0 place-items-center rounded-[3px] border border-term-green text-term-green">
                      <OsIcon name="check" size={13} strokeWidth={2.2} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel icon="education" title="Currently Learning" action={{ label: "All training", icon: "power", run: (el) => openAcademic(desktop, "dir:training", el) }}>
            <ul className="space-y-2" data-training="">
              {training.map((t) => (
                <li key={t.id}>
                  <button type="button" onClick={(e) => openAcademic(desktop, `training:${t.id}`, e.currentTarget)} className="edu-row" data-training-item={t.id}>
                    <span className="min-w-0 flex-1 truncate">{t.label}</span>
                    <Indicator progress={t.progress} />
                  </button>
                </li>
              ))}
            </ul>
          </Panel>

          {grad ? (
            <Panel icon="code" title="Graduation Project" className="@[40rem]/edu:col-span-2 @[54rem]/edu:col-span-1">
              <button
                type="button"
                onClick={(e) => desktop.launch("project", { arg: grad.slug, opener: e.currentTarget })}
                className="group relative flex h-[146px] w-full overflow-hidden rounded-[6px] border border-term-green/70 bg-[#050807] text-left outline-none transition-colors hover:border-term-green focus-visible:ring-2 focus-visible:ring-term-green"
                data-graduation={grad.slug}
                aria-label={`${displayName(grad)}: open the case study`}
              >
                {coverOf(grad) ? (
                  // eslint-disable-next-line @next/next/no-img-element -- static export: no image optimiser
                  <img src={asset(coverOf(grad)!.src)} alt="" className="absolute inset-y-0 right-0 h-full w-[62%] object-cover object-[60%_50%] opacity-90" />
                ) : null}
                <span className="relative z-[1] flex max-w-[66%] flex-col justify-center gap-1.5 bg-[linear-gradient(90deg,#050807_70%,transparent)] py-3 pl-4 pr-6">
                  <span className="text-[19px] font-semibold text-fg">{displayName(grad)}</span>
                  <span className="line-clamp-3 text-[11px] leading-[15px] text-fg/75">{grad.name ? grad.title : grad.description}</span>
                </span>
                <OsIcon name="external" size={15} className="absolute right-2.5 top-2.5 z-[1] text-fg/80 group-hover:text-term-green" />
              </button>
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────── navigator ── */

const NODE_ICON: Record<TreeNode["icon"], "education" | "folder" | "file" | "file-text"> = {
  education: "education",
  folder: "folder",
  file: "file",
  "file-text": "file-text",
};

function Navigator({ tree, selected, onActivate, autoFocus }: { tree: TreeNode[]; selected: string; onActivate: (n: TreeNode, el: Element) => void; autoFocus?: boolean }) {
  const [open, setOpen] = useState<Set<string>>(() => new Set(DEFAULT_OPEN));
  const [focus, setFocus] = useState(selected);
  const ref = useRef<HTMLUListElement>(null);
  const rows = visibleRows(tree, open);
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

  const onKey = (e: KeyboardEvent<HTMLElement>, node: TreeNode) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (node.dir && node.children?.length && !open.has(node.id)) toggle(node.id);
      onActivate(node, e.currentTarget);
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
    <nav aria-label="~/education">
      <p className="mb-2 flex items-center gap-2.5 border-b border-line/70 px-2 pb-2.5 text-[14px] text-term-green">
        <OsIcon name="folder" size={18} />
        ~/education
      </p>
      <ul ref={ref} role="tree" aria-label="~/education" className="text-[12.5px]" data-tree="">
        {rows.map(({ node, depth }) => {
          const expandable = node.dir && !!node.children?.length;
          const isOpen = open.has(node.id);
          const isSel = node.id === selected;
          return (
            <li
              key={node.id}
              role="treeitem"
              aria-level={depth + 1}
              aria-expanded={expandable ? isOpen : undefined}
              aria-selected={isSel}
              aria-disabled={node.unavailable ? true : undefined}
              tabIndex={node.id === focusId ? 0 : -1}
              data-node={node.id}
              onFocus={() => setFocus(node.id)}
              onKeyDown={(e) => onKey(e, node)}
              onClick={(e) => {
                if (expandable && !isOpen) toggle(node.id);
                onActivate(node, e.currentTarget);
              }}
              title={node.unavailable ? `${node.name}: ${node.unavailable}` : undefined}
              className={cn(
                "flex h-[30px] cursor-pointer items-center gap-1.5 rounded-[4px] pr-2 outline-none",
                "hover:bg-white/[0.04] focus-visible:ring-1 focus-visible:ring-term-green/70",
                isSel && "border border-term-green/55 bg-term-green/[0.12] text-term-green",
                !isSel && "border border-transparent",
                node.unavailable && "text-fg/55",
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
              <OsIcon name={NODE_ICON[node.icon]} size={16} strokeWidth={1.4} className={cn("shrink-0", isSel ? "text-term-green" : "text-fg/75")} />
              <span className="min-w-0 flex-1 truncate">{node.name}</span>
              {node.unavailable ? <span className="shrink-0 text-[9.5px] text-fg-muted">n/a</span> : null}
              {node.dir && node.children && node.children.length === 0 ? <span className="shrink-0 text-[9.5px] text-fg-muted">empty</span> : null}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/* ─────────────────────────────────────────────────────────────── panels ── */

function Panel({
  icon,
  title,
  action,
  className,
  children,
}: {
  icon: "award" | "education" | "code";
  title: string;
  action?: { label: string; icon: "external" | "power"; run: (el: Element) => void };
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("rounded-[6px] border border-term-green/25 bg-[#070b0a]", className)} aria-label={title}>
      <header className="flex h-12 items-center gap-3 border-b border-term-green/20 px-4">
        <OsIcon name={icon} size={19} className="text-term-green" />
        <h2 className="flex-1 text-[14px] text-fg">{title}</h2>
        {action ? (
          <button type="button" onClick={(e) => action.run(e.currentTarget)} aria-label={action.label} className="grid size-7 place-items-center rounded-[4px] text-term-green hover:bg-term-green/10">
            <OsIcon name={action.icon} size={17} />
          </button>
        ) : null}
      </header>
      <div className="p-3">{children}</div>
    </section>
  );
}

/**
 * Progress only when a figure was supplied (IBS: halfway); otherwise a
 * restrained activity indicator, never an invented percentage.
 */
function Indicator({ progress }: { progress?: { label: string; fraction: number } }) {
  if (progress) {
    const filled = progress.fraction * 5;
    return (
      <span className="flex shrink-0 items-center gap-2" role="img" aria-label={`Progress: ${progress.label}`} title={progress.label} data-progress={progress.fraction}>
        <span className="text-[10px] text-term-green">{progress.label.toLowerCase()}</span>
        <span className="flex gap-[3px]">
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className="relative h-[10px] w-[15px] overflow-hidden rounded-[2px] border border-term-green/45">
              <span className="absolute inset-y-0 left-0 bg-term-green" style={{ width: `${Math.max(0, Math.min(1, filled - i)) * 100}%` }} />
            </span>
          ))}
        </span>
      </span>
    );
  }
  return (
    <span className="edu-activity flex shrink-0 gap-[3px]" role="img" aria-label="In progress" title="In progress" data-activity="">
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className="h-[10px] w-[15px] rounded-[2px] bg-term-green" style={{ animationDelay: `${i * 0.18}s` }} />
      ))}
    </span>
  );
}

/**
 * Decorative campus line art: a tree, a clock tower, arcades and a dome.
 * Generic, not a drawing of any real building.
 */
function CampusLines({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 300 70" className={cn("text-term-green", className)} aria-hidden fill="none" stroke="currentColor" strokeWidth={1.1} strokeLinejoin="round" opacity={0.75}>
      <path d="M2 66H298" opacity={0.5} />
      {/* tree */}
      <path d="M92 66V44M92 50L84 44M92 47L100 41" />
      <path d="M70 40c-4-6 2-12 8-10 1-7 10-9 14-4 4-5 13-3 14 4 7-1 11 6 7 11-2 4-8 5-12 3-4 4-12 4-16 0-5 2-12 1-15-4z" />
      {/* tower */}
      <path d="M130 66V22h12v44M128 22l8-12 8 12M136 10V4M130 34h12M133 27h6v4h-6z" />
      {/* arcade with dome */}
      <path d="M168 66V42h86v24M168 42h86M200 42c0-14 22-14 22 0M211 28v-5" />
      {[176, 192, 208, 224, 240].map((x) => (
        <path key={x} d={`M${x} 66V55a5 5 0 0 1 10 0v11`} />
      ))}
      {/* low buildings */}
      <path d="M8 66V52h20v14M34 66V46h24v20M262 66V50h30v16M12 57h12M40 54h12M268 56h18" opacity={0.8} />
    </svg>
  );
}
