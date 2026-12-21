"use client";

import { useLayoutEffect, useRef } from "react";

import {
  disciplineById,
  statusLabel,
  visibleItems,
  type Discipline,
  type KnowledgeStatus,
  type RelatedItem,
} from "@/data/engineering";
import { projects } from "@/data/projects";
import { apps, type AppId } from "@/os/apps";
import { TITLE_H, usableArea } from "@/os/window-manager";
import { cn } from "@/lib/utils";

import { useDesktop } from "../../DesktopProvider";
import { OsIcon } from "../../icons";
import { useWindow } from "../../window-context";
import { useReviewMode } from "../projects/review";
import { detailBounds, rememberDetailHeight } from "./detail-size";

/**
 * ENGINEERING DETAIL — one window for all six disciplines (data/engineering.ts).
 *
 * Opened from the About Me map with the discipline id as its argument; a new
 * selection re-targets the same window (singleton). Its height follows its
 * content, up to the desktop's height; beyond that the window body scrolls.
 * Title bar icon, path and accent frame come from window-chrome.ts.
 *
 * Unverified entries (`review`) appear only in review mode, flagged.
 */

const ACCENT = {
  green: { text: "text-term-green", bg: "bg-term-green", line: "border-term-green/25" },
  cyan: { text: "text-term-cyan", bg: "bg-term-cyan", line: "border-term-cyan/25" },
  purple: { text: "text-term-purple", bg: "bg-term-purple", line: "border-term-purple/25" },
  yellow: { text: "text-term-yellow", bg: "bg-term-yellow", line: "border-term-yellow/25" },
  neutral: { text: "text-fg-secondary", bg: "bg-fg-secondary", line: "border-line" },
} as const;

const STATUS_CLASS: Record<KnowledgeStatus, string> = {
  studied: "text-fg-muted",
  applied: "text-term-green",
  learning: "text-term-yellow",
};

export default function EngineeringDetail() {
  const win = useWindow();
  const desktop = useDesktop();
  const review = useReviewMode();
  const rootRef = useRef<HTMLDivElement>(null);
  const d = disciplineById(win.arg);

  const state = desktop.state.windows.find((w) => w.id === win.id);
  const mode = state?.mode;
  const title = state?.title;

  // Keep the title in step with the argument (e.g. a restored window).
  useLayoutEffect(() => {
    if (d && title !== d.name) desktop.retitle(win.id, d.name);
  }, [d, title, desktop, win.id]);

  // Fit the window to its content, within the desktop.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const current = desktop.state.windows.find((w) => w.id === win.id);
    if (!root || !d || !current || current.mode !== "normal" || desktop.compact) return;
    const vp = desktop.viewport();
    const max = usableArea(vp).h - 24;
    const want = Math.min(Math.ceil(root.getBoundingClientRect().height) + TITLE_H + 2, max);
    rememberDetailHeight(d.id, want);
    // Grown past the bottom of the About window it was placed in: move up.
    const b = detailBounds();
    let y = current.rect.y;
    if (b && y + want > b.y + b.h) y = Math.max(b.y, b.y + b.h - want);
    if (Math.abs(current.rect.h - want) > 1 || y !== current.rect.y) desktop.resize(win.id, { ...current.rect, y, h: want });
    // Re-fit when the discipline, the review flags or the mode change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d?.id, review, mode, desktop.compact]);

  if (!d) {
    return (
      <div ref={rootRef} className="p-5 font-mono text-[12px] text-fg-muted">
        Choose a discipline on the engineering map in About Me.
      </div>
    );
  }

  return (
    <div ref={rootRef} className="font-mono font-[450]">
      <Detail d={d} review={review} />
    </div>
  );
}

function Detail({ d, review }: { d: Discipline; review: boolean }) {
  const desktop = useDesktop();
  const a = ACCENT[d.accent];
  const knowledge = visibleItems(d.knowledge, review);
  const tools = visibleItems(d.tools, review);
  const related = visibleItems(d.related, review).filter((r) => resolve(r) !== null);
  const learning = visibleItems(d.learning, review);

  const sections: { key: string; title: string; body: React.ReactNode }[] = [];
  const gap = (k: keyof NonNullable<Discipline["gaps"]>) =>
    review && d.gaps?.[k] ? <ReviewNote>{d.gaps[k]}</ReviewNote> : null;

  if (knowledge.length || gap("knowledge"))
    sections.push({
      key: "knowledge",
      title: "Technical knowledge",
      body: (
        <ul className="space-y-[5px]">
          {knowledge.map((k) => (
            <li key={k.label} className={cn("flex items-baseline gap-2.5", k.review && "opacity-75")}>
              <span aria-hidden className={cn("size-[6px] shrink-0 translate-y-[-1px]", a.bg)} />
              <span className="min-w-0 flex-1 text-fg/90">
                {k.label}
                {k.review ? <Flag note={k.review} /> : null}
                {review && k.flag ? <Flag note={k.flag} /> : null}
              </span>
              {k.status ? (
                <span className={cn("shrink-0 whitespace-pre text-[10px]", STATUS_CLASS[k.status])}>
                  [ {statusLabel[k.status]} ]
                </span>
              ) : null}
            </li>
          ))}
          {gap("knowledge")}
        </ul>
      ),
    });

  if (tools.length || gap("tools"))
    sections.push({
      key: "tools",
      title: "Tools & technologies",
      body: (
        <>
          <ul className="flex flex-wrap gap-x-2 gap-y-2">
            {tools.map((t) => (
              <li
                key={t.label}
                className={cn(
                  "rounded-[3px] border px-2.5 py-[3px] text-[10.5px] text-fg/90",
                  t.review ? "border-dashed border-term-yellow/60" : "border-fg/30",
                )}
                title={t.review}
              >
                {t.label}
                {t.review ? <span className="ml-1 text-term-yellow">⚑</span> : null}
              </li>
            ))}
          </ul>
          {gap("tools")}
        </>
      ),
    });

  if (related.length || gap("related"))
    sections.push({
      key: "related",
      title: "Related projects",
      body: (
        <ul className="-mx-1.5">
          {related.map((r) => {
            const item = resolve(r)!;
            const content = (
              <>
                <OsIcon name="folder" size={18} strokeWidth={1.3} className="shrink-0 text-fg/70" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2">
                    <span className="truncate text-[11.5px] text-fg">{item.label}</span>
                    {item.tag ? <span className="shrink-0 text-[9.5px] text-term-yellow">[ {item.tag} ]</span> : null}
                    {r.review ? <Flag note={r.review} /> : null}
                  </span>
                  <span className="block truncate text-[9.5px] text-fg-muted">{item.description}</span>
                </span>
              </>
            );
            return (
              <li key={item.label}>
                {item.launch ? (
                  <button
                    type="button"
                    onClick={(e) => desktop.launch(item.launch!.app, { arg: item.launch!.arg, opener: e.currentTarget })}
                    className="group flex w-full items-center gap-3 rounded-[3px] px-1.5 py-1.5 text-left transition-colors hover:bg-white/[0.04]"
                    aria-label={`${item.label}: open`}
                  >
                    {content}
                    <OsIcon
                      name="arrow-ne"
                      size={15}
                      strokeWidth={1.4}
                      className="shrink-0 text-fg/70 transition-colors group-hover:text-fg"
                    />
                  </button>
                ) : (
                  <div className="flex items-center gap-3 px-1.5 py-1.5 opacity-75">{content}</div>
                )}
              </li>
            );
          })}
          {gap("related")}
        </ul>
      ),
    });

  if (learning.length || gap("learning"))
    sections.push({
      key: "learning",
      title: "Currently learning",
      body: (
        <ul className="space-y-1">
          {learning.map((l) => (
            <li key={l.text} className="flex items-center gap-2.5 text-[11px] text-fg/90">
              <OsIcon name="book" size={16} strokeWidth={1.3} className={cn("shrink-0", a.text)} />
              <span>
                <Highlight text={l.text} word={l.highlight} className={a.text} />
                {l.review ? <Flag note={l.review} /> : null}
              </span>
            </li>
          ))}
          {gap("learning")}
        </ul>
      ),
    });

  return (
    <article className="px-[22px] pb-4 pt-3.5 text-[10.5px] leading-[15px]">
      <p className={cn("text-[12px]", a.text)}>~ $ cat {d.file}</p>
      <h2 className={cn("mt-1 text-[20.5px] font-semibold leading-[1.25] tracking-[-0.01em]", a.text)}>{d.name}</h2>
      <p className="mt-1 text-fg/80">{d.description}</p>

      {sections.map((s, i) => (
        <section key={s.key} className={cn("mt-3 border-t pt-2.5", a.line)} aria-labelledby={`eng-${d.id}-${s.key}`}>
          <h3 id={`eng-${d.id}-${s.key}`} className={cn("mb-2 text-[11px] font-medium", a.text)}>
            {String(i + 1).padStart(2, "0")} / {s.title}
          </h3>
          {s.body}
        </section>
      ))}
    </article>
  );
}

interface Resolved {
  label: string;
  description: string;
  tag?: string;
  launch?: { app: AppId; arg?: string };
}

/** A related entry as a row, or null when its destination does not exist. */
function resolve(r: RelatedItem): Resolved | null {
  if (r.kind === "project") {
    const p = projects.find((x) => x.slug === r.slug && !x.draft);
    if (!p) return null;
    return {
      label: p.shortTitle ?? p.title,
      description: p.description,
      tag: p.status && p.status !== "completed" ? p.status.replace("-", " ") : undefined,
      launch: { app: "projects", arg: p.slug },
    };
  }
  if (r.kind === "app") {
    const def = apps[r.app];
    if (!def) return null;
    return {
      label: r.label,
      description: r.description,
      tag: def.status === "planned" ? "in preparation" : undefined,
      launch: { app: def.id },
    };
  }
  return { label: r.label, description: r.description };
}

function Highlight({ text, word, className }: { text: string; word?: string; className?: string }) {
  if (!word || !text.includes(word)) return <>{text}</>;
  const i = text.indexOf(word);
  return (
    <>
      {text.slice(0, i)}
      <span className={className}>{word}</span>
      {text.slice(i + word.length)}
    </>
  );
}

function Flag({ note }: { note: string }) {
  return (
    <span className="ml-1.5 text-[9.5px] text-term-yellow" title={note}>
      ⚑ review
    </span>
  );
}

function ReviewNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-1.5 border-l border-dashed border-term-yellow/60 pl-2 text-[9.5px] leading-[14px] text-term-yellow/90">
      ⚑ {children}
    </p>
  );
}
