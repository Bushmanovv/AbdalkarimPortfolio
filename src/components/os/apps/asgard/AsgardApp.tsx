"use client";

import { useCallback, useEffect, useMemo, useRef, type CSSProperties } from "react";

import { cn } from "@/lib/utils";
import { countLabel, GRID, moduleCounts, parseView, viewArg, type AsgardView } from "@/os/asgard-model";

import { useDesktop } from "../../DesktopProvider";
import { useWindow } from "../../window-context";
import { useReviewMode } from "../projects/review";
import { AsgardContext, colorOf, EXPERIMENTS, MODULES, useAsgard, usePageHidden, useReducedMotion, type AsgardCtx } from "./asgard-ui";
import { Footer, Header } from "./Chrome";
import { ModuleIcon } from "./ModuleIcon";
import { ModuleView } from "./ModuleView";
import { Yggdrasil } from "./Yggdrasil";

/**
 * ASGARD — Infrastructure Engineering Laboratory (replaces Home Lab).
 *
 *   overview  header · 3 × 3 module navigator · YGGDRASIL panel · footer
 *   module    rail of modules · signature visualisation · entries
 *
 * The window argument is the view ("", "odin", "odin/<slug>"): the terminal
 * (`asgard open odin`) and the file system open views by launching with an
 * argument, and the window records where the visitor is for the next visit.
 * Everything runs locally on synthetic data; see os/asgard-sim.ts.
 */
export default function AsgardApp() {
  const desktop = useDesktop();
  const win = useWindow();
  const hidden = usePageHidden();
  const reduced = useReducedMotion();
  const review = useReviewMode();
  const view = useMemo(() => parseView(win.arg ?? "", EXPERIMENTS), [win.arg]);
  const scroller = useRef<HTMLDivElement>(null);

  const { setArg, launch } = desktop;
  const go = useCallback((v: AsgardView) => setArg(win.id, viewArg(v) || undefined), [setArg, win.id]);
  const visible = win.visible && !hidden;
  const live = visible && !reduced;

  const ctx: AsgardCtx = useMemo(
    () => ({ go, live, visible, reduced, review, openProject: (slug, el) => launch("project", { arg: slug, opener: el }) }),
    [go, live, visible, reduced, review, launch],
  );

  // A new view starts at the top.
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [view.module, view.experiment]);

  return (
    <AsgardContext.Provider value={ctx}>
      <div
        ref={scroller}
        className={cn("asg @container/asg h-full overflow-y-auto overscroll-contain bg-bg font-mono font-[450] text-fg", !visible ? "asg-paused" : "")}
        data-asgard={view.module ?? "overview"}
      >
        {view.module ? <ModuleView view={view} /> : <Overview />}
      </div>
    </AsgardContext.Provider>
  );
}

function Overview() {
  return (
    <div className="mx-auto flex min-h-full max-w-[84rem] flex-col px-4 pb-3 pt-5 @[48rem]/asg:px-8 @[48rem]/asg:pt-6">
      <Header />

      <nav aria-label="ASGARD modules" className="mt-5">
        <ul className="grid grid-cols-3 gap-2 @[40rem]/asg:gap-3">
          {GRID.map((id) => (
            <li key={id}>
              <ModuleCard id={id} />
            </li>
          ))}
        </ul>
      </nav>

      <section className="asg-panel relative mt-3 border border-line p-3 @[48rem]/asg:mt-4 @[48rem]/asg:p-4" aria-labelledby="asg-ygg">
        <YggTitle />
        <div className="mt-3">
          <Yggdrasil variant="panel" />
        </div>
      </section>

      <Footer />
    </div>
  );
}

function YggTitle() {
  const { go } = useAsgard();
  const c = colorOf("yggdrasil");
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span style={{ color: c }}>
        <ModuleIcon id="yggdrasil" size={22} />
      </span>
      <h2 id="asg-ygg" className="text-[14px] font-bold tracking-[0.12em]">
        YGGDRASIL
      </h2>
      <span className="text-[11.5px] text-fg-secondary">Infrastructure Topology</span>
      <button
        type="button"
        onClick={() => go({ module: "yggdrasil" })}
        className="ml-auto text-[11px] text-fg-secondary underline-offset-4 hover:text-fg hover:underline focus-visible:outline-1 focus-visible:outline-dashed"
        data-open-module="yggdrasil"
      >
        Open full view →
      </button>
    </div>
  );
}

function ModuleCard({ id }: { id: (typeof GRID)[number] }) {
  const { go } = useAsgard();
  const m = MODULES.find((x) => x.id === id)!;
  const c = colorOf(m);
  const count = countLabel(moduleCounts(id, EXPERIMENTS));
  return (
    <button
      type="button"
      onClick={() => go({ module: id })}
      className="asg-card group relative flex h-full w-full flex-col items-center gap-1.5 border px-2 py-3 text-center @[40rem]/asg:flex-row @[40rem]/asg:items-start @[40rem]/asg:gap-3.5 @[40rem]/asg:px-4 @[40rem]/asg:py-3.5 @[40rem]/asg:text-left"
      style={{ "--c": c } as CSSProperties}
      data-module={id}
    >
      <span className="shrink-0" style={{ color: c }}>
        <ModuleIcon id={id} size={34} />
      </span>
      <span className="min-w-0">
        <span className="block text-[13px] font-bold tracking-[0.1em] @[40rem]/asg:text-[15px]">{m.name}</span>
        <span className="mt-0.5 block text-[10px] leading-[14px] text-fg-secondary @[40rem]/asg:text-[11.5px] @[40rem]/asg:leading-[16px]">{m.subtitle}</span>
        {count ? <span className="mt-1.5 hidden text-[10px] text-fg-muted @[40rem]/asg:block" data-count="">{count}</span> : null}
      </span>
      <span aria-hidden className="absolute right-2.5 top-2 hidden text-[13px] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 @[40rem]/asg:block" style={{ color: c }}>
        ↗
      </span>
    </button>
  );
}
