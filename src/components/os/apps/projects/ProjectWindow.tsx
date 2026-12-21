"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent } from "react";

import { getProject, projects } from "@/data/projects";
import { cn } from "@/lib/utils";
import { accentOf, disciplinesOf, displayName, statusName, statusOf, subtitleOf } from "@/os/project-explorer";
import { neighboursIn, SECTION_LABELS, sectionsOf, type SectionId } from "@/os/project-model";
import type { Project } from "@/types";

import { useDesktop } from "../../DesktopProvider";
import { useWindow } from "../../window-context";
import { explorerOrder, savedTab, saveTab, subscribeOrder } from "./explorer-store";
import { ProjectIcon } from "./ProjectIcon";
import { ACCENT_VAR, STATUS_STYLE } from "./project-ui";
import { SectionBody } from "./project-sections";
import { useReviewMode } from "./review";

/**
 * PROJECT WINDOW — one project's case study, in its own window above the
 * Projects Explorer (the approved reference).
 *
 * Header: identity · description · metadata. A tab bar (only the sections
 * the project has content for; Overview is the dashboard), the section
 * body, and a terminal footer with Previous / Next in the explorer's
 * current order. One window per project (`perArg` in the registry); the
 * last tab shown is remembered per project for the session.
 */
export default function ProjectWindow() {
  const desktop = useDesktop();
  const win = useWindow();
  const review = useReviewMode();
  const project = win.arg ? getProject(win.arg) : undefined;

  useEffect(() => {
    desktop.retitle(win.id, project ? `${displayName(project)} — Project` : "Project");
  }, [desktop, win.id, project]);

  if (!project) {
    return (
      <div className="flex h-full flex-col items-start gap-3 bg-bg p-6 font-mono text-[12px] text-fg/80">
        <p>
          <span className="text-term-green">~ $</span> cd ~/projects/{win.arg ?? ""}
        </p>
        <p className="text-term-yellow">No such project.</p>
        <button type="button" onClick={() => desktop.launch("projects")} className="h-8 rounded-[4px] border border-term-green/50 px-3 text-term-green">
          Open the Projects Explorer
        </button>
      </div>
    );
  }

  const go = (slug: string) => {
    const other = desktop.state.windows.find((w) => w.app === "project" && w.arg === slug && w.id !== win.id);
    if (other) desktop.focus(other.id);
    else desktop.setArg(win.id, slug);
  };

  return <ProjectView key={project.slug} project={project} review={review} onGo={go} />;
}

const noOrder: string[] = [];

function ProjectView({ project: p, review, onGo }: { project: Project; review: boolean; onGo: (slug: string) => void }) {
  const sections = sectionsOf(p, { review });
  const [tab, setTab] = useState<SectionId>(() => {
    const saved = savedTab(p.slug) as SectionId | null;
    return saved && sections.includes(saved) ? saved : "overview";
  });
  const current = sections.includes(tab) ? tab : "overview";
  const order = useSyncExternalStore(subscribeOrder, explorerOrder, () => noOrder);
  const { prev, next } = neighboursIn(projects, order, p.slug);
  const body = useRef<HTMLDivElement>(null);
  const uid = useId().replace(/:/g, "");

  const show = (s: SectionId) => {
    setTab(s);
    saveTab(p.slug, s);
    if (body.current) body.current.scrollTop = 0;
    // Narrow windows scroll as a whole: bring the tab bar back to the top.
    const outer = body.current?.closest<HTMLElement>(".overflow-auto");
    const bar = body.current?.previousElementSibling as HTMLElement | null;
    if (outer && bar && outer.scrollTop > bar.offsetTop) outer.scrollTop = bar.offsetTop;
  };

  return (
    <div
      className="flex min-h-full flex-col bg-bg font-mono font-[450] text-fg @[40rem]:h-full @[40rem]:min-h-0"
      data-project-window={p.slug}
      style={{ "--c": ACCENT_VAR[accentOf(p)] } as CSSProperties}
    >
      <Header project={p} />
      <Tabs sections={sections} current={current} onSelect={show} uid={uid} />
      <div
        ref={body}
        role="tabpanel"
        id={`${uid}-panel`}
        aria-labelledby={`${uid}-tab-${current}`}
        tabIndex={-1}
        className="flex-1 px-3 py-3 outline-none @[40rem]:min-h-0 @[40rem]:overflow-y-auto @[40rem]:overscroll-contain @[40rem]:px-4"
        data-section={current}
      >
        <SectionBody section={current} project={p} review={review} onSection={show} />
      </div>
      <footer className="flex min-h-10 shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t border-term-green/25 px-4 py-1.5 text-[12px]" data-pager="">
        <span className="text-term-green">
          ~ $ <span className="caret h-[1.05em]" />
        </span>
        {prev && next ? (
          <nav aria-label="More projects" className="ml-auto flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <Pager dir="prev" project={prev} onGo={onGo} />
            <span aria-hidden className="h-4 w-px bg-line-strong" />
            <Pager dir="next" project={next} onGo={onGo} />
          </nav>
        ) : null}
      </footer>
    </div>
  );
}

function Header({ project: p }: { project: Project }) {
  const subtitle = subtitleOf(p);
  const status = STATUS_STYLE[statusOf(p)];
  const meta: [string, React.ReactNode][] = [
    [
      "Status",
      <span key="s" className="inline-flex items-center gap-1.5">
        {statusName(p)}
        <span aria-hidden className={cn("inline-block h-[7px] w-[7px] rounded-full bg-current", status.color)} />
      </span>,
    ],
  ];
  if (p.year) meta.push(["Period", p.year]);
  const areas = disciplinesOf(p).map((d) => d.label);
  if (areas.length) meta.push(["Area", areas.join(" · ")]);
  if (p.role) meta.push(["Role", p.role]);

  return (
    <header className="grid shrink-0 gap-x-6 gap-y-3 border-b border-line/80 px-4 py-3 @[62rem]:grid-cols-[auto_1px_minmax(0,1fr)_1px_minmax(0,auto)] @[62rem]:items-center" data-project-header="">
      <div className="flex min-w-0 items-center gap-3.5">
        <ProjectIcon domain={p.category[0]} size={44} className="shrink-0 text-[var(--c)]" />
        <div className="min-w-0">
          <h1 className="truncate text-[21px] font-semibold leading-tight tracking-[-0.01em]">{displayName(p)}</h1>
          {subtitle ? <p className="mt-1 truncate text-[12.5px] text-term-green">{subtitle}</p> : null}
        </div>
      </div>
      <span aria-hidden className="hidden h-12 w-px bg-term-green/50 @[62rem]:block" />
      <div className="min-w-0">
        <p className="text-[12px] leading-[19px] text-fg/85">{p.description}</p>
        {p.statusNote ? <p className="mt-1 text-[10.5px] leading-[15px] text-term-yellow/85">{p.statusNote}</p> : null}
      </div>
      <span aria-hidden className="hidden h-12 w-px bg-term-green/50 @[62rem]:block" />
      <dl className="grid grid-cols-[3.75rem_0.9rem_minmax(0,1fr)] gap-y-0.5 text-[11.5px] leading-[17px] @[62rem]:max-w-[24rem]" data-project-meta="">
        {meta.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-term-green">{k}</dt>
            <dd aria-hidden className="text-fg/50">
              :
            </dd>
            <dd className="min-w-0 text-fg/85">{v}</dd>
          </div>
        ))}
      </dl>
    </header>
  );
}

function Tabs({ sections, current, onSelect, uid }: { sections: SectionId[]; current: SectionId; onSelect: (s: SectionId) => void; uid: string }) {
  const row = useRef<HTMLDivElement>(null);
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const step: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };
    let to = -1;
    if (e.key in step) to = (i + step[e.key] + sections.length) % sections.length;
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = sections.length - 1;
    if (to < 0) return;
    e.preventDefault();
    onSelect(sections[to]);
    row.current?.querySelectorAll<HTMLButtonElement>("[role=tab]")[to]?.focus();
  };

  // Keep the current tab in view when the row scrolls sideways.
  useEffect(() => {
    row.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [current]);

  return (
    <div
      ref={row}
      role="tablist"
      aria-label="Case study sections"
      className="sticky top-0 z-10 flex shrink-0 overflow-x-auto border-b border-line/80 bg-bg px-2 @[40rem]:static [scrollbar-width:none] @[62rem]:justify-between @[62rem]:px-4 [&::-webkit-scrollbar]:hidden"
      data-section-bar=""
    >
      {sections.map((s, i) => {
        const on = s === current;
        return (
          <button
            key={s}
            type="button"
            role="tab"
            id={`${uid}-tab-${s}`}
            aria-selected={on}
            aria-controls={`${uid}-panel`}
            tabIndex={on ? 0 : -1}
            data-nav={s}
            onClick={() => onSelect(s)}
            onKeyDown={(e) => onKey(e, i)}
            className={cn(
              "relative shrink-0 whitespace-nowrap px-3 py-2 text-[12.5px] outline-none transition-colors focus-visible:bg-white/[0.04]",
              on ? "text-fg" : "text-fg/60 hover:text-fg/90",
            )}
          >
            {SECTION_LABELS[s]}
            <span aria-hidden className={cn("absolute inset-x-2 bottom-0 h-[2px] bg-term-green transition-opacity", on ? "opacity-100" : "opacity-0")} />
          </button>
        );
      })}
    </div>
  );
}

function Pager({ dir, project, onGo }: { dir: "prev" | "next"; project: Project; onGo: (slug: string) => void }) {
  return (
    <button
      type="button"
      data-pager-link={dir}
      onClick={() => onGo(project.slug)}
      className="group inline-flex min-w-0 items-center gap-1.5 text-[12px] outline-none focus-visible:underline"
    >
      {dir === "prev" ? <span className="text-term-green">← Previous:</span> : <span className="text-term-green">Next:</span>}
      <span className="truncate text-fg/85 group-hover:text-fg">{displayName(project)}</span>
      {dir === "next" ? (
        <span aria-hidden className="text-term-green">
          →
        </span>
      ) : null}
    </button>
  );
}

