"use client";

import { lazy, Suspense, type ComponentType, type CSSProperties } from "react";

import { cn } from "@/lib/utils";
import { experimentsFor, MODULE_IDS, type AsgardExperiment, type AsgardModuleId, type AsgardView } from "@/os/asgard-model";

import { OsIcon } from "../../icons";
import { ClassBadge, StatusPill } from "./badges";
import { colorOf, EXPERIMENTS, moduleById, projectExists, projectTitle, useAsgard } from "./asgard-ui";
import { Footer, Header } from "./Chrome";
import { ExperimentViewer } from "./ExperimentViewer";
import { ModuleIcon } from "./ModuleIcon";
import { Yggdrasil } from "./Yggdrasil";

/** Each module's signature visualisation, loaded when the module opens. */
const VIZ: Record<Exclude<AsgardModuleId, "yggdrasil">, ComponentType> = {
  odin: lazy(() => import("./viz/OdinViz")),
  thor: lazy(() => import("./viz/ThorViz")),
  loki: lazy(() => import("./viz/LokiViz")),
  freya: lazy(() => import("./viz/FreyaViz")),
  heimdall: lazy(() => import("./viz/HeimdallViz")),
  tyr: lazy(() => import("./viz/TyrViz")),
  hermod: lazy(() => import("./viz/HermodViz")),
  mimir: lazy(() => import("./viz/MimirJournal")),
  baldr: lazy(() => import("./viz/BaldrViz")),
};

const VIZ_LABEL: Record<AsgardModuleId, string> = {
  odin: "Monitoring dashboard",
  thor: "Compute rack",
  loki: "Log stream",
  freya: "Storage architecture",
  heimdall: "Network topology",
  tyr: "Access-control matrix",
  hermod: "Deployment pipeline",
  mimir: "Engineering archive",
  baldr: "Backup & recovery timeline",
  yggdrasil: "Architecture tree",
};

export function ModuleView({ view }: { view: AsgardView }) {
  const id = view.module!;
  const m = moduleById(id);
  const c = colorOf(m);
  const entries = experimentsFor(id, EXPERIMENTS);
  const current = view.experiment ? EXPERIMENTS.find((e) => e.slug === view.experiment) : undefined;
  const Viz = id === "yggdrasil" ? null : VIZ[id];

  return (
    <div className="mx-auto flex min-h-full max-w-[90rem] flex-col px-4 pb-3 pt-5 @[48rem]/asg:px-7" style={{ "--c": c } as CSSProperties}>
      <Header trail={view} />

      <div className="mt-4 grid flex-1 gap-4 @[62rem]/asg:grid-cols-[12.5rem_minmax(0,1fr)] @[62rem]/asg:gap-5">
        <Rail active={id} />

        <main className="min-w-0" aria-labelledby="asg-module">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
            <span className="grid size-11 place-items-center border asg-live" style={{ borderColor: c, color: c, background: `color-mix(in srgb, ${c} 8%, transparent)` }}>
              <ModuleIcon id={id} size={28} />
            </span>
            <div className="min-w-0">
              <h2 id="asg-module" className="text-[20px] font-bold leading-none tracking-[0.12em] @[48rem]/asg:text-[24px]">
                <span aria-hidden className="mr-1.5" style={{ color: c }}>/</span>
                {m.name}
              </h2>
              <p className="mt-1 text-[12px] text-fg-secondary">{m.subtitle}</p>
            </div>
          </div>

          {current ? (
            <ExperimentViewer e={current} module={id} />
          ) : (
            <>
              <p className="mt-3 max-w-[78ch] text-[12px] leading-[18px] text-fg/85">{m.summary}</p>

              <section className="asg-panel relative mt-4 border border-line p-3 @[48rem]/asg:p-4" aria-label={VIZ_LABEL[id]} data-viz={id}>
                <div className="mb-3 flex items-center gap-2 text-[10.5px] uppercase tracking-[0.16em]">
                  <span style={{ color: c }}>{VIZ_LABEL[id]}</span>
                  {id !== "mimir" ? (
                    <span className="ml-auto border border-line-strong px-1.5 py-0.5 text-[9.5px] tracking-[0.18em] text-fg-secondary" data-simulated="">
                      {id === "yggdrasil" ? "Conceptual model" : "Simulated · synthetic data"}
                    </span>
                  ) : null}
                </div>
                {Viz ? (
                  <Suspense fallback={<p className="py-10 text-center text-[11px] text-fg-muted">Loading {m.name}…</p>}>
                    <Viz />
                  </Suspense>
                ) : (
                  <Yggdrasil variant="full" />
                )}
              </section>

              <div className={cn("mt-4 grid gap-4", id !== "mimir" && "@[56rem]/asg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]")}>
                <ModuleFacts id={id} />
                {id !== "mimir" ? <Entries entries={entries} module={id} /> : null}
              </div>
            </>
          )}
        </main>
      </div>

      <Footer />
    </div>
  );
}

/** Module navigation: a column on wide windows, a scrolling strip on narrow ones. */
function Rail({ active }: { active: AsgardModuleId }) {
  const { go } = useAsgard();
  const item = "flex items-center gap-2.5 whitespace-nowrap border px-2.5 py-1.5 text-[11.5px] focus-visible:outline-1 focus-visible:outline-dashed";
  return (
    <nav aria-label="ASGARD modules" className="-mx-1 overflow-x-auto px-1 pb-1 @[62rem]/asg:mx-0 @[62rem]/asg:overflow-visible @[62rem]/asg:p-0">
      <ul className="flex gap-1.5 @[62rem]/asg:sticky @[62rem]/asg:top-0 @[62rem]/asg:flex-col @[62rem]/asg:gap-1">
        <li>
          <button type="button" onClick={() => go({ module: null })} className={cn(item, "w-full border-transparent text-fg-secondary hover:text-fg")} data-rail="overview">
            <OsIcon name="grid" size={15} />
            Overview
          </button>
        </li>
        {MODULE_IDS.map((id) => {
          const c = colorOf(id);
          const on = id === active;
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => go({ module: id })}
                aria-current={on ? "page" : undefined}
                className={cn(item, "w-full", on ? "font-semibold text-fg" : "border-transparent text-fg-secondary hover:text-fg")}
                style={on ? { borderColor: c, background: `color-mix(in srgb, ${c} 12%, transparent)`, outlineColor: c } : { outlineColor: c }}
                data-rail={id}
              >
                <span style={{ color: c }}>
                  <ModuleIcon id={id} size={16} />
                </span>
                {moduleById(id).name}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function ModuleFacts({ id }: { id: AsgardModuleId }) {
  const { openProject } = useAsgard();
  const m = moduleById(id);
  const c = colorOf(m);
  const projects = m.projects.filter((p) => projectExists(p.slug));
  return (
    <section className="border border-line p-3.5" aria-label={`${m.name}: what it covers`}>
      <h3 className="text-[10.5px] uppercase tracking-[0.16em] text-fg-muted">Covers</h3>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {m.topics.map((t) => (
          <li key={t} className="border border-line-strong px-2 py-0.5 text-[11px] text-fg/85">
            {t}
          </li>
        ))}
      </ul>
      <h3 className="mt-4 text-[10.5px] uppercase tracking-[0.16em] text-fg-muted">In portfolio projects</h3>
      {projects.length ? (
        <ul className="mt-1.5 space-y-1">
          {projects.map((p) => (
            <li key={p.slug}>
              <button
                type="button"
                onClick={(e) => openProject(p.slug, e.currentTarget)}
                className="group flex w-full items-start gap-2 py-1 text-left text-[11.5px] focus-visible:outline-1 focus-visible:outline-dashed"
                style={{ outlineColor: c }}
                data-project={p.slug}
              >
                <span style={{ color: c }}>▸</span>
                <span>
                  <span className="text-fg group-hover:underline">{projectTitle(p.slug)}</span>
                  <span className="block text-[10.5px] text-fg-secondary">{p.why}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1.5 text-[11px] text-fg-muted">No published project covers this area yet.</p>
      )}
    </section>
  );
}

function Entries({ entries, module }: { entries: AsgardExperiment[]; module: AsgardModuleId }) {
  const { go, review } = useAsgard();
  return (
    <section className="border border-line p-3.5" aria-label="Experiments and simulations">
      <h3 className="text-[10.5px] uppercase tracking-[0.16em] text-fg-muted">Entries</h3>
      {entries.length ? (
        <ul className="mt-2 divide-y divide-line/70">
          {entries.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => go({ module, experiment: e.slug })}
                className="group flex w-full flex-col gap-1 py-2 text-left focus-visible:outline-1 focus-visible:outline-dashed"
                style={{ outlineColor: "var(--c)" }}
                data-entry={e.slug}
              >
                <span className="flex flex-wrap items-center gap-2">
                  <ClassBadge e={e} />
                  <StatusPill e={e} />
                  {e.module !== module ? <span className="text-[10px] text-fg-muted">via {moduleById(e.module).name}</span> : null}
                  {review && e.review ? <span className="border border-dashed border-term-yellow/70 px-1 text-[9.5px] text-term-yellow" title={e.review}>review</span> : null}
                </span>
                <span className="text-[12.5px] font-semibold text-fg group-hover:underline">{e.title}</span>
                <span className="line-clamp-2 text-[11px] leading-[16px] text-fg-secondary">{e.description}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-[11px] text-fg-muted">Nothing documented here yet.</p>
      )}
    </section>
  );
}
