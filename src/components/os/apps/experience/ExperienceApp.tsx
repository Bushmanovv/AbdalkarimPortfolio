"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";

import { experience } from "@/data/experience";
import { projects } from "@/data/projects";
import { asset } from "@/lib/site";
import { cn } from "@/lib/utils";
import { careerOrder, EXPERIENCE_KEY, EXPERIENCE_SELECT_EVENT, initials, recordLabel, relatedProjects, resourcesOf, selectedId } from "@/os/experience-model";
import { displayName } from "@/os/project-explorer";
import { coverOf } from "@/os/project-model";
import type { Accent, ExperienceItem } from "@/types";

import { useDesktop } from "../../DesktopProvider";
import { OsIcon } from "../../icons";
import { useReviewMode } from "../projects/review";

/**
 * EXPERIENCE — the Career Explorer (approved reference).
 *
 * Career history on the left (most recent first, selection follows the
 * keyboard), the selected position's profile on the right: identity,
 * overview, responsibilities, technologies and competencies, related
 * projects and verified resources. Every value comes from
 * data/experience.ts; the record count is computed.
 *
 * Narrow windows (below 46rem) become master–detail: the history first,
 * a position opens its profile, Back returns to the history. The selected
 * position is remembered between visits.
 */

const ORDER = careerOrder(experience);
const KEY = EXPERIENCE_KEY;

const ACCENT: Record<Accent, string> = {
  green: "var(--color-term-green)",
  cyan: "var(--color-term-cyan)",
  purple: "var(--color-term-purple)",
  yellow: "var(--color-term-yellow)",
  neutral: "var(--color-fg-muted)",
};

function readSaved(): string {
  try {
    return selectedId(experience, localStorage.getItem(KEY));
  } catch {
    return selectedId(experience, null);
  }
}

export default function ExperienceApp() {
  const review = useReviewMode();
  const [id, setId] = useState<string>(readSaved);
  const [detailOpen, setDetailOpen] = useState(false);
  const tabs = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const item = ORDER.find((e) => e.id === id) ?? ORDER[0];
  const detail = useRef<HTMLElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, id);
    } catch {
      /* private mode: selection is not remembered */
    }
  }, [id]);

  // Another app (Skills) asks for a record: select it and open its profile.
  useEffect(() => {
    const onSelect = (e: Event) => {
      const next = (e as CustomEvent<string>).detail;
      if (!ORDER.some((x) => x.id === next)) return;
      setId(next);
      setDetailOpen(true);
    };
    window.addEventListener(EXPERIENCE_SELECT_EVENT, onSelect);
    return () => window.removeEventListener(EXPERIENCE_SELECT_EVENT, onSelect);
  }, []);

  // Narrow windows: opening a profile moves focus to it.
  useEffect(() => {
    if (detailOpen && back.current?.offsetParent) heading.current?.focus({ preventScroll: true });
  }, [detailOpen, id]);

  const select = (next: string, open = false) => {
    setId(next);
    if (detail.current) detail.current.scrollTop = 0;
    if (open) setDetailOpen(true);
  };

  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    let to = -1;
    if (e.key === "ArrowDown") to = Math.min(ORDER.length - 1, i + 1);
    else if (e.key === "ArrowUp") to = Math.max(0, i - 1);
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = ORDER.length - 1;
    if (to < 0) return;
    e.preventDefault();
    select(ORDER[to].id);
    tabs.current?.querySelectorAll<HTMLButtonElement>("[role=tab]")[to]?.focus();
  };

  const closeDetail = () => {
    setDetailOpen(false);
    requestAnimationFrame(() => tabs.current?.querySelector<HTMLButtonElement>(`[data-record="${id}"]`)?.focus());
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-bg font-mono font-[450] text-fg" data-experience="">
      <header className="shrink-0 border-b border-line/80 px-5 py-3">
        <h1 className="text-[17px] font-semibold text-term-green">~ $ ls ~/experience</h1>
        <p className="mt-1 text-[12.5px] text-fg/75">Professional journey &amp; engineering experience</p>
      </header>

      <div className="grid min-h-0 flex-1 @[46rem]:grid-cols-[minmax(17rem,35%)_minmax(0,1fr)]">
        <aside
          aria-label="Career history"
          className={cn("min-h-0 overflow-y-auto overscroll-contain px-4 py-4 @[46rem]:block @[46rem]:border-r @[46rem]:border-line/80", detailOpen ? "hidden" : "block")}
          data-history=""
        >
          <div className="mb-3 flex items-baseline justify-between px-1">
            <h2 className="text-[13px] tracking-[0.06em] text-fg/85">CAREER HISTORY</h2>
            <span className="text-[12px] text-fg/65" data-record-count={ORDER.length}>
              {recordLabel(ORDER.length)}
            </span>
          </div>
          <div ref={tabs} role="tablist" aria-orientation="vertical" aria-label="Positions" className="space-y-2.5">
            {ORDER.map((e, i) => (
              <Record key={e.id} item={e} selected={e.id === item.id} onSelect={() => select(e.id, true)} onKeyDown={(ev) => onKey(ev, i)} />
            ))}
          </div>
        </aside>

        <section
          ref={detail}
          role="tabpanel"
          id="experience-detail"
          aria-labelledby={`record-${item.id}`}
          className={cn("min-h-0 overflow-y-auto overscroll-contain px-4 py-4 @[46rem]:block @[46rem]:px-5", detailOpen ? "block" : "hidden")}
          data-detail={item.id}
          style={{ "--c": ACCENT[item.discipline.accent] } as CSSProperties}
        >
          <button
            ref={back}
            type="button"
            onClick={closeDetail}
            data-back=""
            className="mb-3 inline-flex h-8 items-center gap-2 rounded-[4px] border border-line px-2.5 text-[12px] text-fg/85 hover:border-term-green/60 hover:text-term-green @[46rem]:hidden"
          >
            ← Career history
          </button>
          <Detail item={item} review={review} headingRef={heading} />
        </section>
      </div>

      <footer className="flex h-11 shrink-0 items-center gap-5 border-t border-line/80 px-5 text-[12.5px]">
        <span className="text-term-green">~ $</span>
        <span className="text-fg/80">
          {ORDER.length} experience {ORDER.length === 1 ? "record" : "records"}
        </span>
        <span className="ml-auto text-fg/70">experience.log</span>
      </footer>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────── records ── */

function Record({
  item: e,
  selected,
  onSelect,
  onKeyDown,
}: {
  item: ExperienceItem;
  selected: boolean;
  onSelect: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      id={`record-${e.id}`}
      aria-selected={selected}
      aria-controls="experience-detail"
      tabIndex={selected ? 0 : -1}
      data-record={e.id}
      onClick={onSelect}
      onKeyDown={onKeyDown}
      className={cn("exp-record flex w-full items-center gap-3.5 rounded-[6px] border p-2.5 text-left outline-none", selected && "is-selected")}
      style={{ "--c": ACCENT[e.discipline.accent] } as CSSProperties}
    >
      <Logo item={e} box="size-12 @[62rem]:size-[60px]" text="text-[15px] @[62rem]:text-[18px]" glyph={30} />
      <span className="min-w-0 flex-1">
        <span className="flex items-start gap-2">
          <span className="min-w-0 flex-1 text-[14.5px] font-semibold leading-tight text-fg">{e.company}</span>
          {e.current ? (
            <span className="hidden @[62rem]:inline-flex">
              <Active compact />
            </span>
          ) : null}
        </span>
        <span className="mt-1 block text-[12.5px] leading-snug text-fg/80">{e.role}</span>
        <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-[var(--c)]">
          {e.period}
          {e.current ? (
            <span className="@[62rem]:hidden">
              <Active compact />
            </span>
          ) : null}
        </span>
      </span>
    </button>
  );
}

function Active({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 text-term-green",
        compact ? "rounded-[5px] border border-term-green/45 px-1.5 text-[11px] leading-[19px]" : "text-[13px]",
      )}
      data-active=""
    >
      <span aria-hidden className="h-[7px] w-[7px] rounded-full bg-term-green" />
      Active
    </span>
  );
}

/**
 * The company logo, or a placeholder: initials (a code glyph for the
 * freelance position). Logos keep their own colours and are never cropped
 * (object-fit: contain); a file that fails to load falls back too.
 */
function Logo({ item: e, box, text: textSize, glyph }: { item: ExperienceItem; box: string; text: string; glyph: number }) {
  const [failed, setFailed] = useState<string | null>(null);
  const text = initials(e);
  const show = e.logo && failed !== e.logo;
  return (
    <span
      className={cn("grid shrink-0 place-items-center overflow-hidden rounded-[6px] border border-line-strong/80 bg-bg-secondary", box)}
      style={show && e.logoBackground ? { backgroundColor: e.logoBackground } : undefined}
      data-logo={show ? "image" : "placeholder"}
    >
      {show ? (
        // eslint-disable-next-line @next/next/no-img-element -- static export: no image optimiser
        <img src={asset(e.logo!)} alt={`${e.company} logo`} onError={() => setFailed(e.logo!)} className="h-full w-full object-contain p-1" />
      ) : text ? (
        <span role="img" aria-label={`${e.company} (logo placeholder)`} className={cn("font-semibold tracking-[0.04em] text-fg/85", textSize)}>
          {text}
        </span>
      ) : (
        <OsIcon name="code" size={glyph} strokeWidth={1.3} className="text-[var(--c)]" />
      )}
    </span>
  );
}

/* ──────────────────────────────────────────────────────────── details ── */

function Detail({ item: e, review, headingRef }: { item: ExperienceItem; review: boolean; headingRef: React.Ref<HTMLHeadingElement> }) {
  const desktop = useDesktop();
  const related = relatedProjects(e, projects);
  const resources = resourcesOf(e);
  const tags = e.tags ?? [];
  const meta: { glyph: "calendar" | "pin" | "experience"; text: string }[] = [
    { glyph: "calendar", text: e.period },
    { glyph: "pin", text: e.location },
    ...(e.employmentType ? [{ glyph: "experience" as const, text: e.employmentType }] : []),
  ];

  return (
    <div className="space-y-3.5" data-profile={e.id}>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-5 gap-y-3 @[34rem]:grid-cols-[auto_1px_minmax(0,1fr)]">
        <Logo item={e} box="size-16 @[34rem]:size-24" text="text-[20px] @[34rem]:text-[29px]" glyph={44} />
        <span aria-hidden className="hidden h-20 w-px bg-line-strong @[34rem]:block" />
        <div className="min-w-0">
          <h2 ref={headingRef} tabIndex={-1} className="text-[21px] font-semibold leading-tight outline-none @[40rem]:text-[24px]">
            {e.company}
          </h2>
          <p className="mt-1 text-[15px] text-[var(--c)] @[40rem]:text-[17px]">{e.role}</p>
          <ul className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-fg/85" data-meta="">
            {meta.map((m, i) => (
              <li key={m.glyph} className="flex items-center gap-2">
                {i > 0 ? <span aria-hidden className="mr-2 hidden h-4 w-px bg-line-strong @[52rem]:inline-block" /> : null}
                <OsIcon name={m.glyph} size={15} className="shrink-0 text-fg/70" />
                <span className="sr-only">{m.glyph === "calendar" ? "Period:" : m.glyph === "pin" ? "Location:" : "Employment type:"}</span>
                {m.text}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {tags.length || e.current ? (
        <ul className="flex flex-wrap items-center gap-2" aria-label="Disciplines" data-tags="">
          {tags.map((t, i) => (
            <li
              key={t}
              className={cn(
                "rounded-[4px] border px-2.5 text-[12px] leading-[26px]",
                i === 0 ? "border-[color-mix(in_srgb,var(--c)_75%,transparent)] bg-[color-mix(in_srgb,var(--c)_7%,transparent)] text-[var(--c)]" : "border-line-strong text-fg/90",
              )}
            >
              {t}
            </li>
          ))}
          {e.current ? (
            <li className="ml-2">
              <Active />
            </li>
          ) : null}
        </ul>
      ) : null}

      <Panel title="~/experience/overview.txt">
        <p className="text-[12.5px] leading-[20px] text-fg/90">{e.summary}</p>
      </Panel>

      {e.highlights.length ? (
        <Panel title="~/experience/responsibilities">
          <ul className="space-y-1" data-responsibilities="">
            {e.highlights.map((h) => (
              <li key={h} className="flex gap-3 text-[12.5px] leading-[20px] text-fg/90">
                <OsIcon name="chevron" size={13} strokeWidth={2} className="mt-[4px] shrink-0 text-term-green" />
                {h}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {e.technologies.length || e.competencies?.length ? (
        <section aria-labelledby={`tc-${e.id}`}>
          <h3 id={`tc-${e.id}`} className="mb-2 text-[12.5px] tracking-[0.06em] text-fg/85">
            TECHNOLOGIES &amp; COMPETENCIES
          </h3>
          <ul className="flex flex-wrap gap-2" data-stack="">
            {e.technologies.map((t) => (
              <li key={t} data-kind="technology" className="rounded-[4px] border border-line-strong px-2.5 text-[12px] leading-[26px] text-fg/90">
                {t}
              </li>
            ))}
            {(e.competencies ?? []).map((t) => (
              <li key={t} data-kind="competency" className="rounded-[4px] border border-line-strong px-2.5 text-[12px] leading-[26px] text-fg/90">
                {t}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {related.length ? (
        <Panel title="RELATED PROJECTS" plain>
          <ul className="space-y-2" data-related="">
            {related.map((p) => (
              <li key={p.slug}>
                <button
                  type="button"
                  data-related-project={p.slug}
                  onClick={(ev) => desktop.launch("project", { arg: p.slug, opener: ev.currentTarget })}
                  className="group flex min-h-10 w-full items-center gap-3 rounded-[5px] border border-line/80 px-3 py-1.5 text-left outline-none transition-colors hover:border-[color-mix(in_srgb,var(--c)_60%,transparent)] focus-visible:border-[var(--c)]"
                >
                  {coverOf(p) ? (
                    // eslint-disable-next-line @next/next/no-img-element -- static export: no image optimiser
                    <img src={asset(coverOf(p)!.src)} alt="" loading="lazy" className="h-9 w-14 shrink-0 rounded-[3px] border border-line/80 object-cover" />
                  ) : (
                    <OsIcon name="folder" size={17} className="shrink-0 text-[var(--c)]" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] text-fg group-hover:text-[var(--c)]">{displayName(p)}</span>
                    <span className="block truncate text-[11px] text-fg/60">{p.description}</span>
                  </span>
                  <OsIcon name="arrow-ne" size={14} className="shrink-0 text-fg/60" />
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {resources.length ? (
        <Panel title="RESOURCES" plain>
          <ul className="space-y-2" data-resources="">
            {resources.map((r) => (
              <li key={r.href}>
                <a
                  href={r.href}
                  {...(r.href.startsWith("https://") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  className="flex min-h-10 items-center gap-3 rounded-[5px] border border-line/80 px-3 text-[12.5px] text-fg/90 hover:text-[var(--c)]"
                >
                  <OsIcon name="file-text" size={16} className="shrink-0 text-fg/70" />
                  <span className="min-w-0 flex-1 truncate">{r.label}</span>
                  <OsIcon name="arrow-ne" size={14} className="shrink-0 text-fg/60" />
                </a>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {review && e.review ? (
        <p className="rounded-[5px] border border-dashed border-term-yellow/45 px-3 py-2 text-[11.5px] leading-[17px] text-term-yellow/90" data-review-note="">
          ⚑ Review: {e.review}
        </p>
      ) : null}
    </div>
  );
}

function Panel({ title, plain = false, children }: { title: string; plain?: boolean; children: React.ReactNode }) {
  return (
    <section className="rounded-[6px] border border-line/90 px-4 py-2.5">
      <h3 className={cn("mb-2 text-[13px]", plain ? "tracking-[0.06em] text-fg/85" : "text-term-green")}>{title}</h3>
      {children}
    </section>
  );
}
