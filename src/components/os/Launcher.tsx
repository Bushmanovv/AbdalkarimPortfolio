"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { publishedProjects } from "@/data/projects";
import { searchApps, type AppDefinition } from "@/os/apps";
import { cn } from "@/lib/utils";

import { useDesktop } from "./DesktopProvider";
import { OsIcon } from "./icons";

/**
 * Application launcher and system search (⌘K / Ctrl+K).
 *
 * Batch A scope: applications, plus projects by title, technology and
 * category. Projects open their standalone page until the Project Viewer app
 * lands (Batch C); files, commands, skills and experience join the index with
 * the virtual file system (Batch B/C).
 *
 * Combobox pattern: focus stays in the input, arrow keys move the active
 * option, Enter opens it, Escape closes and returns focus.
 *
 * Loaded lazily (see Desktop.tsx) so the project index is not part of the
 * desktop's first-load JavaScript.
 */

const accentText = {
  green: "text-term-green",
  cyan: "text-term-cyan",
  purple: "text-term-purple",
  yellow: "text-term-yellow",
  neutral: "text-fg-secondary",
} as const;

type Result =
  | { kind: "app"; key: string; app: AppDefinition }
  | { kind: "project"; key: string; slug: string; title: string; meta: string };

function searchProjects(q: string): Result[] {
  const query = q.trim().toLowerCase();
  if (!query) return [];
  return publishedProjects
    .map((p) => {
      const title = p.title.toLowerCase();
      let score = 0;
      if (title.startsWith(query)) score = 3;
      else if (title.includes(query) || (p.shortTitle ?? "").toLowerCase().includes(query)) score = 2;
      else if (
        p.technologies.some((t) => t.toLowerCase().includes(query)) ||
        p.categoryLabel.toLowerCase().includes(query)
      )
        score = 1;
      return { p, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map(({ p }) => ({
      kind: "project" as const,
      key: `project:${p.slug}`,
      slug: p.slug,
      title: p.shortTitle ?? p.title,
      meta: p.categoryLabel,
    }));
}

export default function Launcher() {
  const desktop = useDesktop();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const returnFocus = useRef<Element | null>(null);
  const listId = useId();

  const results = useMemo<Result[]>(
    () => [
      ...searchApps(query).map((app) => ({ kind: "app" as const, key: `app:${app.id}`, app })),
      ...searchProjects(query),
    ],
    [query],
  );
  const activeIndex = Math.min(active, Math.max(0, results.length - 1));

  useEffect(() => {
    returnFocus.current = document.activeElement;
    inputRef.current?.focus();
    return () => {
      const el = returnFocus.current;
      if (el instanceof HTMLElement && el.isConnected && !document.querySelector('[role="dialog"][data-window]:focus-within')) {
        el.focus({ preventScroll: true });
      }
    };
  }, []);

  const run = (r: Result | undefined) => {
    if (!r) return;
    if (r.kind === "app") desktop.launch(r.app.id, { opener: returnFocus.current });
    else {
      desktop.setLauncherOpen(false);
      router.push(`/projects/${r.slug}`);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((activeIndex + 1) % Math.max(1, results.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((activeIndex - 1 + results.length) % Math.max(1, results.length));
    } else if (e.key === "Enter") {
      e.preventDefault();
      run(results[activeIndex]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      desktop.setLauncherOpen(false);
    }
  };

  const optionId = (i: number) => `${listId}-opt-${i}`;
  const firstProject = results.findIndex((r) => r.kind === "project");

  return (
    <>
      <div
        aria-hidden="true"
        className="fixed inset-0 z-30"
        onPointerDown={() => desktop.setLauncherOpen(false)}
      />
      <div
        role="dialog"
        aria-label="Applications and search"
        className="fixed left-2 right-2 top-10 z-30 flex max-h-[min(34rem,calc(100dvh-6rem))] flex-col border border-line-strong bg-elevated font-mono shadow-[0_24px_64px_-16px_rgb(0_0_0/0.75)] sm:right-auto sm:w-[34rem]"
      >
        <div className="flex items-center gap-2.5 border-b border-line px-3.5">
          <OsIcon name="search" size={15} className="text-fg-muted" />
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={results.length ? optionId(activeIndex) : undefined}
            aria-autocomplete="list"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Search applications and projects…"
            spellCheck={false}
            autoComplete="off"
            className="h-11 min-w-0 flex-1 bg-transparent text-[13px] text-fg outline-none placeholder:text-fg-muted"
          />
          <kbd className="border border-line px-1.5 text-[10px] text-fg-muted">esc</kbd>
        </div>

        <ul id={listId} role="listbox" aria-label="Results" className="min-h-0 flex-1 overflow-y-auto py-1.5">
          {results.length === 0 ? (
            <li className="px-4 py-6 text-center text-[12px] text-fg-muted">
              No matches for “{query}”.
            </li>
          ) : null}
          {results.map((r, i) => {
            const isActive = i === activeIndex;
            const heading =
              i === 0 ? "APPLICATIONS" : i === firstProject ? "PROJECTS" : null;
            return (
              <li key={r.key} role="presentation">
                {heading ? (
                  <p role="presentation" className="px-4 pb-1 pt-2 text-[10px] tracking-[0.16em] text-fg-muted">
                    {heading}
                  </p>
                ) : null}
                <div
                  id={optionId(i)}
                  role="option"
                  aria-selected={isActive}
                  onPointerMove={() => setActive(i)}
                  onClick={() => run(r)}
                  className={cn(
                    "mx-1.5 flex cursor-default items-center gap-3 px-2.5 py-2",
                    isActive ? "bg-term-green/10" : "",
                  )}
                >
                  {r.kind === "app" ? (
                    <>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center border border-line bg-panel">
                        <OsIcon name={r.app.id} size={16} className={accentText[r.app.accent]} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={cn("block text-[13px]", isActive ? "text-fg" : "text-fg-secondary")}>
                          {r.app.title}
                        </span>
                        <span className="block truncate font-sans text-[12px] text-fg-muted">{r.app.summary}</span>
                      </span>
                      {r.app.status === "planned" ? (
                        <span className="shrink-0 text-[10px] tracking-[0.08em] text-fg-muted">
                          BATCH {r.app.batch}
                        </span>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center border border-line bg-panel">
                        <OsIcon name="projects" size={16} className="text-term-cyan" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={cn("block truncate text-[13px]", isActive ? "text-fg" : "text-fg-secondary")}>
                          {r.title}
                        </span>
                        <span className="block truncate text-[10px] tracking-[0.08em] text-fg-muted">{r.meta}</span>
                      </span>
                      <span className="shrink-0 text-[10px] text-fg-muted">page</span>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        <p className="border-t border-line px-4 py-2 text-[10px] text-fg-muted">
          ↑↓ select · ↵ open · esc close
        </p>
      </div>
    </>
  );
}
