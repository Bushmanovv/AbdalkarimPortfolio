"use client";

import { useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import { disciplinesOf, statusName } from "@/os/project-explorer";
import {
  auditProject,
  challengeText,
  chartsFor,
  coverOf,
  demosOf,
  diagramOf,
  firstSentence,
  keyDetails,
  mediaOf,
  metricsFor,
  missingResources,
  resourcesOf,
  type SectionId,
} from "@/os/project-model";
import { queueTerminalCommand } from "@/os/demo-bus";
import type { Challenge, Demo, Metric, Project, Resource, ResultChart, Spec } from "@/types";

import { useDesktop } from "../../DesktopProvider";
import { OsIcon, type Glyph } from "../../icons";
import { ComponentInspector, DiagramLegend, DiagramView } from "./ArchitectureDiagram";
import { Rich } from "./blocks";
import { Demos } from "./Demos";
import { MediaGallery } from "./MediaGallery";
import { ProjectCover } from "./ProjectCover";

/**
 * The bodies of a project window's sections. Each renders only from data
 * and only what the data has; unconfirmed content (`review`) is shown in
 * review mode alone, flagged.
 */
export function SectionBody({
  section,
  project,
  review,
  onSection,
}: {
  section: SectionId;
  project: Project;
  review: boolean;
  onSection: (s: SectionId) => void;
}) {
  switch (section) {
    case "overview":
      return <Overview project={project} review={review} onSection={onSection} />;
    case "architecture":
      return <Architecture project={project} review={review} />;
    case "approach":
      return <Approach project={project} />;
    case "specifications":
      return <Specifications project={project} />;
    case "results":
      return <Results project={project} review={review} />;
    case "media":
      return <Media project={project} review={review} />;
    case "challenges":
      return <Challenges project={project} />;
    case "resources":
      return <ResourcesSection project={project} review={review} />;
  }
}

/* ─────────────────────────────────────────────────────────── panels ── */

function Panel({
  title,
  icon,
  prompt,
  aside,
  className,
  bodyClassName,
  children,
  data,
}: {
  title: string;
  icon?: Glyph;
  /** `~ $ cat overview.txt` header. */
  prompt?: boolean;
  aside?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
  data?: string;
}) {
  return (
    <section className={cn("flex min-w-0 flex-col rounded-[5px] border border-term-green/25", className)} data-panel={data ?? title}>
      <h2 className="flex h-8 shrink-0 items-center gap-2 border-b border-term-green/20 px-3 text-[12.5px] font-medium text-term-green">
        {prompt ? (
          <span>~ $ {title}</span>
        ) : (
          <>
            {icon ? <OsIcon name={icon} size={15} strokeWidth={1.4} className="shrink-0" /> : null}
            <span className={cn("truncate", !icon && "text-fg/90")}>{title}</span>
          </>
        )}
        {aside ? <span className="ml-auto text-[11px] font-normal text-fg/70">{aside}</span> : null}
      </h2>
      <div className={cn("min-h-0 flex-1 px-3 py-2.5", bodyClassName)}>{children}</div>
    </section>
  );
}

function Bullets({ items, max, className }: { items: string[]; max?: number; className?: string }) {
  return (
    <ul className={cn("space-y-1.5", className)}>
      {items.slice(0, max).map((t, i) => (
        <li key={i} className="flex gap-2.5 text-[11.5px] leading-[18px] text-fg/85">
          <span aria-hidden className="mt-[6px] h-[6px] w-[6px] shrink-0 bg-term-green/85" />
          <span className="min-w-0">
            <Rich text={t} />
          </span>
        </li>
      ))}
    </ul>
  );
}

function More({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="mt-2 text-[11px] text-term-green/85 underline decoration-term-green/30 underline-offset-4 hover:text-term-green">
      {label} →
    </button>
  );
}

/* ─────────────────────────────────────────────────────────── overview ── */

function Overview({ project: p, review, onSection }: { project: Project; review: boolean; onSection: (s: SectionId) => void }) {
  const diagram = diagramOf(p);
  const [selected, setSelected] = useState<string | null>(null);
  const details = keyDetails(p, review);
  const metrics = metricsFor(p, review);
  const challenges = (p.challenges ?? []).map((c) => firstSentence(challengeText(c)));
  const resources = resourcesOf(p);
  const missing = review ? missingResources(p) : [];
  const demos = demosOf(p);
  const lower = [!!(metrics.length || p.results?.length), challenges.length > 0, !!(resources.length || missing.length || demos.length)].filter(Boolean).length;

  return (
    <div className="space-y-3" data-overview="">
      <div className="grid gap-3 @[58rem]:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="flex min-w-0 flex-col gap-3">
          <Panel title="cat overview.txt" prompt data="overview">
            <p className="border-l-2 border-term-green/75 pl-3 text-[12px] leading-[20px] text-fg/90">
              <Rich text={p.overview?.[0] ?? p.description} />
            </p>
            {(p.overview?.length ?? 0) > 1 || p.problem?.length ? <More label="Context and problem" onClick={() => onSection("approach")} /> : null}
          </Panel>
          {details.length ? (
            <Panel title="Key Details" icon="sliders" className="flex-1" data="key-details">
              <dl className="grid grid-cols-[minmax(0,max-content)_0.9rem_minmax(0,1fr)] gap-x-1 gap-y-1.5 text-[11.5px] leading-[18px]">
                {details.map((s) => (
                  <div key={s.label} className="contents">
                    <dt className="text-fg/70">{s.label}</dt>
                    <dd aria-hidden className="text-fg/45">
                      :
                    </dd>
                    <dd className="min-w-0 text-fg/90">{s.value}</dd>
                  </div>
                ))}
              </dl>
            </Panel>
          ) : null}
        </div>

        {diagram ? (
          <Panel title="architecture.map" icon="layers" aside="[ Interactive ]" bodyClassName="@container/arch p-2.5" data="architecture">
            <div className="grid gap-2.5 @[34rem]/arch:grid-cols-[minmax(0,1fr)_minmax(0,15.5rem)]">
              <DiagramView diagram={diagram} selected={selected} onSelect={setSelected} review={review} compact />
              <ComponentInspector diagram={diagram} nodeId={selected} review={review} onClose={() => setSelected(null)} compact className="@[34rem]/arch:h-0 @[34rem]/arch:min-h-full" />
            </div>
          </Panel>
        ) : (
          <Panel title="preview" icon="tiles" bodyClassName="p-0" data="preview">
            <ProjectCover project={p} className="aspect-[16/9] w-full" eager />
            {!coverOf(p) && review ? <p className="px-3 py-1.5 text-[10.5px] text-term-yellow/85">⚑ Placeholder cover — add `cover` to this project&apos;s data.</p> : null}
            <ul className="flex flex-wrap gap-1.5 border-t border-line/60 px-3 py-2.5">
              {p.technologies.map((t) => (
                <li key={t} className="rounded-[3px] border border-line px-1.5 text-[10.5px] leading-[18px] text-fg/80">
                  {t}
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>

      {lower ? (
        <div className={cn("grid gap-3", lower === 3 ? "@[58rem]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.78fr)]" : lower === 2 ? "@[46rem]:grid-cols-2" : "")}>
          {metrics.length || p.results?.length ? (
            <Panel title="Results" icon="layers" data="results">
              {metrics.length ? <MetricTiles metrics={metrics.slice(0, 4)} review={review} compact /> : null}
              {p.results?.length ? <Bullets items={p.results} max={metrics.length ? 2 : 4} className={metrics.length ? "mt-2.5 border-t border-line/60 pt-2.5" : ""} /> : null}
              {(p.results?.length ?? 0) > (metrics.length ? 2 : 4) ? <More label="All results" onClick={() => onSection("results")} /> : null}
            </Panel>
          ) : null}
          {challenges.length ? (
            <Panel title="Challenges" icon="warning" data="challenges">
              <Bullets items={challenges} max={3} />
              <More label="How each was handled" onClick={() => onSection("challenges")} />
            </Panel>
          ) : null}
          {resources.length || missing.length || demos.length ? (
            <Panel title="Resources" icon="database" bodyClassName="px-0 py-1" data="resources">
              <ResourceRows resources={resources} missing={missing} demos={demos} onMedia={() => onSection("media")} compact />
            </Panel>
          ) : null}
        </div>
      ) : null}

      {review ? <Audit project={p} /> : null}
    </div>
  );
}

function MetricTiles({ metrics, review, compact = false }: { metrics: Metric[]; review: boolean; compact?: boolean }) {
  return (
    <dl className={cn("grid gap-x-4 gap-y-3", compact ? "grid-cols-2 @[34rem]:grid-cols-4" : "grid-cols-2 @[40rem]:grid-cols-4")} data-metrics="">
      {metrics.map((m) => {
        const flagged = review && !!m.review;
        return (
          <div key={m.label} className="flex min-w-0 flex-col-reverse items-start gap-0.5" data-metric-review={flagged ? "" : undefined}>
            <dt className="text-[10.5px] text-fg/65">
              {m.label}
              {flagged ? <span className="text-term-yellow"> ⚑</span> : null}
            </dt>
            <dd
              className={cn(
                "whitespace-nowrap font-semibold tracking-[-0.01em]",
                m.value.length > 7 ? (compact ? "text-[14px] leading-[24px]" : "text-[17px] leading-[30px]") : compact ? "text-[18px] leading-[24px]" : "text-[22px] leading-[30px]",
                flagged ? "text-term-yellow" : "text-[var(--c)]",
              )}
            >
              {/^[A-Z-]+$/.test(m.value) ? m.value.charAt(0) + m.value.slice(1).toLowerCase() : m.value}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

const RESOURCE: Record<Resource["kind"], { glyph: Glyph; label: string }> = {
  repository: { glyph: "github", label: "Source code" },
  documentation: { glyph: "book", label: "Documentation" },
  report: { glyph: "file-text", label: "Report" },
  pdf: { glyph: "file-text", label: "PDF" },
  demo: { glyph: "external", label: "Live demo" },
  video: { glyph: "play", label: "Video" },
  reference: { glyph: "link", label: "Reference" },
};

function ResourceRows({
  resources,
  missing,
  demos,
  onMedia,
  compact = false,
}: {
  resources: Resource[];
  missing: string[];
  demos: Demo[];
  /** Where a non-terminal demonstration is shown. */
  onMedia?: () => void;
  compact?: boolean;
}) {
  const desktop = useDesktop();
  const runDemo = (d: Demo, opener: HTMLElement) => {
    if (d.kind === "terminal" && d.command) {
      queueTerminalCommand(d.command);
      desktop.launch("terminal", { opener });
    } else onMedia?.();
  };
  const row = "flex min-h-9 w-full items-center gap-3 px-3 text-left text-[11.5px] outline-none transition-colors hover:bg-white/[0.03] focus-visible:bg-white/[0.05]";
  return (
    <ul className="divide-y divide-line/60" data-resources="">
      {resources.map((r) => {
        const external = r.href.startsWith("https://");
        return (
          <li key={r.href}>
            <a href={r.href} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})} className={cn(row, "group")} data-resource={r.kind}>
              <OsIcon name={RESOURCE[r.kind].glyph} size={15} className="shrink-0 text-fg/70" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-fg/90 group-hover:text-term-green">{r.label}</span>
                {!compact ? <span className="block truncate text-[10.5px] text-fg-muted">{r.href.replace(/^https:\/\//, "")}</span> : null}
              </span>
              <OsIcon name="arrow-ne" size={13} className="shrink-0 text-fg/55" />
              {external ? <span className="sr-only">(opens in a new tab)</span> : null}
            </a>
          </li>
        );
      })}
      {demos.map((d) => (
        <li key={d.id}>
          <button type="button" onClick={(e) => runDemo(d, e.currentTarget)} className={cn(row, "group")} data-resource="demo-launch">
            <OsIcon name="terminal" size={15} className="shrink-0 text-fg/70" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-fg/90 group-hover:text-term-green">{d.label}</span>
              <span className="block truncate text-[10.5px] text-term-cyan/90">{d.simulated ? "Browser simulation · no hardware" : RESOURCE.demo.label}</span>
            </span>
            {d.command && !compact ? <span className="shrink-0 text-[10.5px] text-term-green/80">$ {d.command}</span> : null}
          </button>
        </li>
      ))}
      {missing.map((m) => (
        <li key={m} className={cn(row, "text-term-yellow/85")} data-resource="missing">
          <OsIcon name="warning" size={15} className="shrink-0" />
          <span className="min-w-0 flex-1 truncate">⚑ {m}</span>
          <span className="text-[10px]">review</span>
        </li>
      ))}
    </ul>
  );
}

function Audit({ project }: { project: Project }) {
  const items = auditProject(project);
  return (
    <details className="rounded-[5px] border border-dashed border-term-yellow/45 px-3 py-2" data-audit="">
      <summary className="cursor-pointer text-[11.5px] text-term-yellow">
        Review mode · content audit · {items.length ? `${items.length} gaps` : "complete"}
      </summary>
      {items.length ? (
        <ul className="mt-2 space-y-1">
          {items.map((it, i) => (
            <li key={i} className="text-[11px] leading-[16px] text-fg/70" data-audit-item={it.key}>
              · {it.message}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-2 text-[10px] text-fg-muted">Visible only in development or with ?review in the address.</p>
    </details>
  );
}

/* ─────────────────────────────────────────────────────── architecture ── */

function Architecture({ project: p, review }: { project: Project; review: boolean }) {
  const diagram = diagramOf(p);
  const [selected, setSelected] = useState<string | null>(null);
  if (!diagram) {
    return review ? <Missing>No architecture data yet. Add `diagram` (or `architecture.nodes`) to this project in data/projects.ts.</Missing> : null;
  }
  const flagged = review ? diagram.edges.filter((e) => e.review) : [];
  return (
    <div className="@container/arch" data-architecture="">
    <div className="grid gap-3 @[56rem]/arch:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]">
      <Panel title="architecture.map" icon="layers" aside="[ Interactive ]" bodyClassName="flex flex-col gap-3 p-3" data="architecture-full">
        <DiagramView diagram={diagram} selected={selected} onSelect={setSelected} review={review} />
        <div className="space-y-1.5 border-t border-line/60 pt-2.5">
          <DiagramLegend diagram={diagram} />
          {diagram.caption ? <p className="text-[11px] text-fg-muted">{diagram.caption}</p> : null}
          {flagged.map((e) => (
            <p key={`${e.from}>${e.to}`} className="text-[11px] leading-[16px] text-term-yellow/90">
              ⚑ {e.from} → {e.to}: {e.review}
            </p>
          ))}
        </div>
      </Panel>
      <ComponentInspector diagram={diagram} nodeId={selected} review={review} onClose={() => setSelected(null)} className="@[56rem]/arch:h-0 @[56rem]/arch:min-h-full" />
    </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────── approach ── */

function Approach({ project: p }: { project: Project }) {
  const stages = p.sections ?? [];
  const goTo = (i: number) => document.getElementById(`${p.slug}-stage-${i}`)?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  return (
    <div className="space-y-3" data-approach="">
      {stages.length > 1 ? (
        <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-2 text-[11.5px]" aria-label="Implementation stages" data-pipeline="">
          {stages.map((s, i) => (
            <li key={s.title} className="flex items-center gap-1.5">
              <button type="button" onClick={() => goTo(i)} className="rounded-[3px] border border-term-green/40 px-2 py-1 text-fg/85 hover:border-term-green hover:text-term-green">
                <span className="text-term-green">{String(i + 1).padStart(2, "0")}</span> {sentenceCase(s.title)}
              </button>
              {i < stages.length - 1 ? (
                <span aria-hidden className="text-fg/40">
                  →
                </span>
              ) : null}
            </li>
          ))}
        </ol>
      ) : null}

      <div className="grid gap-3 @[50rem]:grid-cols-2">
        {p.overview?.length || p.problem?.length ? (
          <Panel title="cat problem.txt" prompt data="problem">
            {p.problem?.length ? <Prose items={p.problem} /> : null}
            {p.overview && p.overview.length > 1 ? (
              <div className={cn(!!p.problem?.length && "mt-3 border-t border-line/60 pt-3")}>
                <p className="mb-1.5 text-[11px] text-term-green">Context</p>
                <Prose items={p.overview.slice(1)} />
              </div>
            ) : null}
          </Panel>
        ) : null}
        {p.solution?.length ? (
          <Panel title="cat approach.txt" prompt data="solution">
            <Prose items={p.solution} />
          </Panel>
        ) : null}
      </div>

      {stages.map((s, i) => (
        <section key={s.title} id={`${p.slug}-stage-${i}`} className="scroll-mt-2 rounded-[5px] border border-line/80" data-stage={i + 1}>
          <h3 className="flex items-center gap-2.5 border-b border-line/70 px-3 py-2 text-[12.5px]">
            <span className="text-term-green">{String(i + 1).padStart(2, "0")}</span>
            <span className="font-semibold text-fg">{sentenceCase(s.title)}</span>
            {s.status && s.status !== "completed" ? (
              <span className="ml-auto rounded-[3px] border border-term-yellow/45 px-1.5 text-[10.5px] text-term-yellow">{s.status === "planned" ? "Planned" : "In progress"}</span>
            ) : null}
          </h3>
          <div className="grid gap-x-6 gap-y-2.5 px-3 py-2.5 @[50rem]:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            {s.body?.length ? <Prose items={s.body} /> : null}
            {s.points?.length ? <Bullets items={s.points} className={cn(!s.body?.length && "@[50rem]:col-span-2")} /> : null}
            {s.code ? (
              <figure className="@[50rem]:col-span-2">
                <pre className="overflow-x-auto rounded-[4px] border border-line bg-bg-secondary px-3 py-2 text-[11px] leading-[17px] text-fg/85">
                  <code>{s.code.text}</code>
                </pre>
                {s.code.caption ? <figcaption className="mt-1 text-[10.5px] text-fg-muted">{s.code.caption}</figcaption> : null}
              </figure>
            ) : null}
          </div>
        </section>
      ))}

      {p.features?.length ? (
        <Panel title="Highlights" icon="star" data="highlights">
          <Bullets items={p.features} className="grid gap-x-6 @[46rem]:grid-cols-2 [&>li]:mt-0" />
        </Panel>
      ) : null}
    </div>
  );
}

function Prose({ items }: { items: string[] }) {
  return (
    <div className="space-y-2.5">
      {items.map((t, i) => (
        <p key={i} className="text-[11.5px] leading-[19px] text-fg/85">
          <Rich text={t} />
        </p>
      ))}
    </div>
  );
}

const KEEP = /^(AI|ML|RTL|CPU|SoC|APB|EEG|ESP32|RISC-V|UVM|DUT|I\/O|ALU|ISA|RAG|LLM|API|UI|DV)$/i;
function sentenceCase(s: string): string {
  if (s !== s.toUpperCase()) return s;
  return s
    .split(" ")
    .map((w, i) => (KEEP.test(w) ? w.toUpperCase().replace("SOC", "SoC") : i === 0 ? w.charAt(0) + w.slice(1).toLowerCase() : w.toLowerCase()))
    .join(" ");
}

/* ───────────────────────────────────────────────────── specifications ── */

function Specifications({ project: p }: { project: Project }) {
  const specs = p.specs ?? [];
  const groups = [...new Set(specs.map((s) => s.group ?? "Specifications"))];
  const facts: Spec[] = [
    { label: "Status", value: statusName(p) },
    ...(p.year ? [{ label: "Period", value: p.year }] : []),
    ...(p.role ? [{ label: "Role", value: p.role }] : []),
    ...(disciplinesOf(p).length ? [{ label: "Disciplines", value: disciplinesOf(p).map((d) => d.label).join(" · ") }] : []),
  ];
  return (
    <div className="grid gap-3 @[50rem]:grid-cols-2" data-specs="">
      {groups.map((g) => (
        <Panel key={g} title={g} icon={GROUP_GLYPH[g.toLowerCase()] ?? "sliders"} data={`spec-${g}`}>
          <SpecTable specs={specs.filter((s) => (s.group ?? "Specifications") === g)} />
        </Panel>
      ))}
      <Panel title="Project" icon="file-text" data="spec-project">
        <SpecTable specs={facts} />
      </Panel>
      {p.technologies.length ? (
        <Panel title="Technologies" icon="code" data="spec-technologies">
          <ul className="flex flex-wrap gap-1.5" data-stack="">
            {p.technologies.map((t) => (
              <li key={t} className="rounded-[3px] border border-line px-1.5 text-[11px] leading-[20px] text-fg/85">
                {t}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </div>
  );
}

const GROUP_GLYPH: Record<string, Glyph> = { signal: "pulse", model: "brain", hardware: "chip", timing: "hourglass", software: "code", network: "server", networking: "server" };

function SpecTable({ specs }: { specs: Spec[] }) {
  return (
    <dl className="divide-y divide-line/50">
      {specs.map((s) => (
        <div key={s.label} className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)] gap-x-3 py-1.5 text-[11.5px] leading-[17px]">
          <dt className="text-fg/60">{s.label}</dt>
          <dd className="text-fg/90">{s.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ───────────────────────────────────────────────────────────── results ── */

function Results({ project: p, review }: { project: Project; review: boolean }) {
  const metrics = metricsFor(p, review);
  const notes = review ? metrics.filter((m) => m.review || m.source) : [];
  const charts = chartsFor(p, review);
  return (
    <div className="space-y-3" data-results="">
      {metrics.length ? (
        <Panel title="Key metrics" icon="pulse" data="metrics">
          <div className="@container">
            <MetricTiles metrics={metrics} review={review} />
          </div>
          {notes.length ? (
            <ul className="mt-3 space-y-1 border-l border-term-yellow/50 pl-3" data-metric-notes="">
              {notes.map((m) => (
                <li key={m.label} className="text-[11px] leading-[16px] text-fg/70">
                  <span className="text-term-yellow">{m.review ? "⚑ Needs verification" : "Source"}</span> · {m.value} {m.label}
                  {m.source ? ` — source: ${m.source}.` : "."} {m.review ?? ""}
                </li>
              ))}
            </ul>
          ) : null}
        </Panel>
      ) : null}
      {charts.map((c) => (
        <Panel key={c.title} title={c.title} icon="layers" data="chart">
          <BarChart chart={c} review={review} />
        </Panel>
      ))}
      {p.results?.length ? (
        <Panel title="Outcomes" icon="check" data="outcomes">
          <Bullets items={p.results} />
        </Panel>
      ) : null}
    </div>
  );
}

/** A minimal horizontal bar chart for measured comparisons. */
function BarChart({ chart, review }: { chart: ResultChart; review: boolean }) {
  const max = Math.max(...chart.bars.map((b) => b.value), 0) || 1;
  return (
    <figure>
      <ul className="space-y-1.5">
        {chart.bars.map((b) => (
          <li key={b.label} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] items-center gap-3 text-[11px]">
            <span className="truncate text-fg/70">{b.label}</span>
            <span className="h-2.5 bg-term-green/10">
              <span className="block h-full bg-[var(--c)]" style={{ width: `${(b.value / max) * 100}%` }} />
            </span>
            <span className="text-fg/90">
              {b.value}
              {chart.unit ?? ""}
            </span>
          </li>
        ))}
      </ul>
      {chart.source ? <figcaption className="mt-2 text-[10.5px] text-fg-muted">Source: {chart.source}</figcaption> : null}
      {review && chart.review ? <p className="mt-1 text-[10.5px] text-term-yellow">⚑ {chart.review}</p> : null}
    </figure>
  );
}

/* ─────────────────────────────────────────────────────────────── media ── */

function Media({ project: p, review }: { project: Project; review: boolean }) {
  const media = mediaOf(p);
  const demos = demosOf(p);
  return (
    <div className="space-y-3" data-media-section="">
      {media.length ? (
        <Panel title="media/" icon="file" data="gallery">
          <MediaGallery items={media} />
        </Panel>
      ) : review ? (
        <Missing>No photographs, screenshots, videos or diagrams yet. Add `media` to this project; files go in public/projects/{p.slug}/.</Missing>
      ) : null}
      {demos.length ? (
        <Panel title="Demonstrations" icon="terminal" data="demos">
          <Demos demos={demos} />
        </Panel>
      ) : null}
    </div>
  );
}

function Missing({ children }: { children: ReactNode }) {
  return (
    <p data-missing="" className="rounded-[5px] border border-dashed border-term-yellow/45 px-4 py-5 text-[11.5px] text-term-yellow/85">
      {children}
    </p>
  );
}

/* ────────────────────────────────────────────────────────── challenges ── */

function Challenges({ project: p }: { project: Project }) {
  return (
    <ol className="grid gap-3 @[50rem]:grid-cols-2" data-challenges="">
      {(p.challenges ?? []).map((c, i) => (
        <li key={i} className="rounded-[5px] border border-line/80 px-3 py-2.5">
          <p className="mb-1.5 flex items-center gap-2 text-[11.5px] text-term-green">
            <OsIcon name="warning" size={14} />
            {String(i + 1).padStart(2, "0")}
          </p>
          {typeof c === "string" ? (
            <p className="text-[11.5px] leading-[19px] text-fg/85">
              <Rich text={c} />
            </p>
          ) : (
            <Structured c={c} />
          )}
        </li>
      ))}
    </ol>
  );
}

function Structured({ c }: { c: Challenge }) {
  const rows: [string, string][] = [
    ["Problem", c.problem],
    ["Engineering decision", c.decision],
    ...(c.outcome ? ([["Outcome", c.outcome]] as [string, string][]) : []),
  ];
  return (
    <dl className="space-y-1.5 text-[11.5px] leading-[18px]">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt className="text-[10.5px] text-fg/55">{k}</dt>
          <dd className="text-fg/85">
            <Rich text={v} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

/* ─────────────────────────────────────────────────────────── resources ── */

function ResourcesSection({ project: p, review }: { project: Project; review: boolean }) {
  return (
    <Panel title="Resources" icon="database" bodyClassName="px-0 py-1" data="resources-full">
      <ResourceRows resources={resourcesOf(p)} missing={review ? missingResources(p) : []} demos={[]} />
    </Panel>
  );
}

