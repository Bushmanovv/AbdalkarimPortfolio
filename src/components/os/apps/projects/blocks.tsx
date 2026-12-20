"use client";

import { Fragment, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import { naturalCase, statusLabel } from "@/os/project-gallery";
import type { Metric, Project, Resource, Spec } from "@/types";

import { ui } from "../../ui";

/**
 * Case-study building blocks. Every one renders from data and renders
 * nothing for empty data, so a section never appears half-filled.
 */

/** Data text uses `backticks` for file and code names. */
export function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/(`[^`]+`)/g).map((part, i) =>
        part.startsWith("`") && part.endsWith("`") ? (
          <code
            key={i}
            className="bg-fg/[0.06] px-1 font-mono text-[0.9em] text-fg/90"
          >
            {part.slice(1, -1)}
          </code>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}

export function Paragraphs({
  items,
  lead = false,
}: {
  items?: string[];
  lead?: boolean;
}) {
  if (!items?.length) return null;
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

export function Points({ items }: { items?: string[] }) {
  if (!items?.length) return null;
  return (
    <ul className="space-y-2">
      {items.map((t, i) => (
        <li key={i} className={cn(ui.body, "relative pl-4")}>
          <span
            aria-hidden
            className="absolute left-0 top-[0.7em] h-[3px] w-[3px] bg-term-green/80"
          />
          <Rich text={t} />
        </li>
      ))}
    </ul>
  );
}

/** A labelled case-study section; `id` is the section navigation's target. */
export function Block({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      data-section={id.split("--").pop()}
      aria-labelledby={`${id}-h`}
      className="grid scroll-mt-16 gap-x-10 gap-y-3 border-t border-line/60 pt-7 @[52rem]:grid-cols-[11rem_minmax(0,1fr)]"
    >
      <h2 id={`${id}-h`} className={cn(ui.heading, "@[52rem]:pt-0.5")}>
        {title}
      </h2>
      <div className="min-w-0 space-y-6">{children}</div>
    </section>
  );
}

export function Sub({
  title,
  status,
  children,
}: {
  title: string;
  status?: Project["status"];
  children: ReactNode;
}) {
  const s =
    status && status !== "completed"
      ? statusLabel({ status } as Project)
      : null;
  return (
    <div className="max-w-[40rem] space-y-2.5">
      <h3 className="font-mono text-[11.5px] text-fg-secondary">
        {naturalCase(title)}
        {s ? <span className="ml-2 text-term-yellow/90">{s}</span> : null}
      </h3>
      {children}
    </div>
  );
}

/** "In development" / "Planned" — nothing for completed work. */
export function StatusBadge({ project }: { project: Pick<Project, "status"> }) {
  const s = statusLabel(project as Project);
  if (!s) return null;
  return (
    <span className="inline-flex items-center gap-1.5 border border-term-yellow/40 px-1.5 py-px font-mono text-[11px] text-term-yellow/90">
      <span aria-hidden className="h-1.5 w-1.5 bg-term-yellow/80" />
      {s}
    </span>
  );
}

/** Key facts under the title: area, dates, role, status. */
export function Facts({
  project: p,
  areas,
}: {
  project: Project;
  areas: string;
}) {
  const rows: [string, ReactNode][] = [];
  if (areas) rows.push(["Area", areas]);
  if (p.year) rows.push(["Dates", p.year]);
  if (p.role) rows.push(["Role", p.role]);
  if (statusLabel(p))
    rows.push(["Status", <StatusBadge key="s" project={p} />]);
  if (!rows.length) return null;
  return (
    <dl
      className="grid gap-x-8 gap-y-3 @[34rem]:grid-cols-2 @[52rem]:flex @[52rem]:flex-wrap"
      data-facts=""
    >
      {rows.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className={ui.muted}>{k}</dt>
          <dd className="mt-0.5 font-sans text-[13.5px] text-fg/85">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

const shownValue = (v: string) => (/^[A-Z0-9-]+$/.test(v) ? naturalCase(v) : v);

/**
 * Metric tiles. In review mode each metric also shows its `source`, and one
 * with a `review` note is flagged; visitors see the figure and its label.
 */
export function Metrics({
  metrics,
  review,
}: {
  metrics?: Metric[];
  review: boolean;
}) {
  if (!metrics?.length) return null;
  const notes = review ? metrics.filter((m) => m.review || m.source) : [];
  return (
    <div className="space-y-4">
      <dl
        className="grid grid-cols-2 gap-x-6 gap-y-5 @[40rem]:grid-cols-4"
        data-metrics=""
      >
        {metrics.map((m) => (
          <div
            key={m.label}
            className="flex min-w-0 flex-col-reverse gap-0.5"
            data-metric-review={m.review && review ? "" : undefined}
          >
            <dt className={ui.muted}>
              {m.label}
              {review && m.review ? (
                <span className="text-term-yellow"> ⚑</span>
              ) : null}
            </dt>
            <dd
              className={cn(
                "font-sans text-[1.35rem] font-semibold tracking-[-0.02em]",
                review && m.review ? "text-term-yellow" : "text-fg",
              )}
            >
              {shownValue(m.value)}
            </dd>
          </div>
        ))}
      </dl>
      {notes.length ? (
        <ul
          className="max-w-[40rem] space-y-1.5 border-l border-term-yellow/50 pl-3"
          data-metric-notes=""
        >
          {notes.map((m) => (
            <li
              key={m.label}
              className="font-mono text-[11.5px] leading-[1.55] text-fg/70"
            >
              <span className="text-term-yellow">
                {m.review ? "⚑ Needs verification" : "Source"}
              </span>{" "}
              · {m.value} {m.label}
              {m.source ? ` — source: ${m.source}.` : "."} {m.review ?? ""}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Specifications, grouped when the data names groups. */
export function Specs({ specs }: { specs?: Spec[] }) {
  if (!specs?.length) return null;
  const groups = [...new Set(specs.map((s) => s.group ?? ""))];
  return (
    <div className="grid gap-x-8 gap-y-6 @[48rem]:grid-cols-2" data-specs="">
      {groups.map((g) => (
        <div key={g || "_"} className="min-w-0">
          {g ? (
            <h3 className="mb-2 font-mono text-[11.5px] text-fg-secondary">
              {g}
            </h3>
          ) : null}
          <dl className="divide-y divide-line/50 border-y border-line/50">
            {specs
              .filter((s) => (s.group ?? "") === g)
              .map((s) => (
                <div
                  key={s.label}
                  className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] gap-x-4 py-2"
                >
                  <dt className="font-mono text-[11.5px] text-fg-muted">
                    {s.label}
                  </dt>
                  <dd className="font-sans text-[13px] text-fg/85">
                    {s.value}
                  </dd>
                </div>
              ))}
          </dl>
        </div>
      ))}
    </div>
  );
}

export function TechStack({ items }: { items?: string[] }) {
  if (!items?.length) return null;
  return (
    <ul
      className="flex flex-wrap gap-1.5"
      aria-label="Technologies"
      data-stack=""
    >
      {items.map((t) => (
        <li
          key={t}
          className="border border-line/70 px-2 py-0.5 font-mono text-[11.5px] text-fg/75"
        >
          {t}
        </li>
      ))}
    </ul>
  );
}

const RESOURCE_LABEL: Record<Resource["kind"], string> = {
  repository: "Repository",
  documentation: "Documentation",
  report: "Report",
  pdf: "PDF",
  demo: "Live demo",
  video: "Video",
  reference: "Reference",
};

export function Resources({ items }: { items: Resource[] }) {
  if (!items.length) return null;
  return (
    <ul
      className="divide-y divide-line/50 border-y border-line/50"
      data-resources=""
    >
      {items.map((r) => {
        const external = r.href.startsWith("https://");
        return (
          <li key={r.href}>
            <a
              href={r.href}
              {...(external
                ? { target: "_blank", rel: "noopener noreferrer" }
                : {})}
              className="group flex items-baseline gap-4 py-2.5 outline-none focus-visible:bg-term-green/[0.05]"
            >
              <span className="w-28 shrink-0 font-mono text-[11.5px] text-fg-muted">
                {RESOURCE_LABEL[r.kind]}
              </span>
              <span className="min-w-0 flex-1 truncate font-sans text-[13.5px] text-fg/85 transition-colors group-hover:text-term-green">
                {r.label}
              </span>
              <span aria-hidden className="font-mono text-[12px] text-fg-muted">
                {external ? "↗" : "→"}
              </span>
              {external ? (
                <span className="sr-only">(opens in a new tab)</span>
              ) : null}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

/** Review mode only: a dashed box where content is missing. */
export function Missing({ children }: { children: ReactNode }) {
  return (
    <p
      data-missing=""
      className="border border-dashed border-term-yellow/40 px-4 py-5 font-mono text-[11.5px] text-term-yellow/80"
    >
      {children}
    </p>
  );
}
