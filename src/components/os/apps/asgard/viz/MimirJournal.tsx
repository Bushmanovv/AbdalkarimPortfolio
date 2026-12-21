"use client";

import { useMemo, useState } from "react";

import { cn } from "@/lib/utils";
import { EMPTY_FILTER, filterJournal, formatDate, journalTopics, journalYears, MODULE_IDS, STATUS_LABEL, type ExperimentStatus, type JournalFilter } from "@/os/asgard-model";

import { colorOf, EXPERIMENTS, MODULES, moduleById, useAsgard } from "../asgard-ui";
import { ClassBadge, StatusPill } from "../badges";
import { ModuleIcon } from "../ModuleIcon";

/**
 * MIMIR — the engineering journal: every ASGARD entry in chronological
 * order, searchable and filterable by module, topic, date and status.
 * Undated (planned) work is listed last and never given a date.
 */
export default function MimirJournal() {
  const { go } = useAsgard();
  const [f, setF] = useState<JournalFilter>(EMPTY_FILTER);
  const topics = useMemo(() => journalTopics(EXPERIMENTS), []);
  const years = useMemo(() => journalYears(EXPERIMENTS), []);
  const rows = filterJournal(EXPERIMENTS, f, MODULES);
  const set = <K extends keyof JournalFilter>(k: K, v: JournalFilter[K]) => setF((x) => ({ ...x, [k]: v }));
  const sel = "h-7 border border-line-strong bg-bg-secondary px-1.5 text-[11px] text-fg";
  const active = JSON.stringify(f) !== JSON.stringify(EMPTY_FILTER);

  return (
    <div data-mimir="">
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="relative min-w-[12rem] flex-1">
          <input
            type="search"
            value={f.q}
            onChange={(e) => set("q", e.target.value)}
            placeholder="search the archive"
            aria-label="Search the journal"
            className="h-7 w-full border border-line-strong bg-bg-secondary pl-6 pr-2 text-[11px] outline-none focus:border-[var(--c)]"
            data-journal-search=""
          />
          <span aria-hidden className="asg-cursor absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-[var(--c)]">▌</span>
        </div>
        <select aria-label="Module" value={f.module} onChange={(e) => set("module", e.target.value as JournalFilter["module"])} className={sel} data-filter="module">
          <option value="all">All modules</option>
          {MODULE_IDS.map((id) => <option key={id} value={id}>{moduleById(id).name}</option>)}
        </select>
        <select aria-label="Topic" value={f.topic} onChange={(e) => set("topic", e.target.value)} className={cn(sel, "max-w-[12rem]")} data-filter="topic">
          <option value="all">All topics</option>
          {topics.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select aria-label="Date" value={f.date} onChange={(e) => set("date", e.target.value)} className={sel} data-filter="date">
          <option value="all">Any date</option>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
          <option value="undated">Undated</option>
        </select>
        <select aria-label="Status" value={f.status} onChange={(e) => set("status", e.target.value as JournalFilter["status"])} className={sel} data-filter="status">
          <option value="all">Any status</option>
          {(Object.keys(STATUS_LABEL) as ExperimentStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        {active ? <button type="button" onClick={() => setF(EMPTY_FILTER)} className="h-7 px-2 text-[11px] text-fg-secondary hover:text-fg">Clear</button> : null}
      </div>
      <p className="mt-2 text-[10.5px] text-fg-muted" aria-live="polite" data-journal-count={rows.length}>
        {rows.length} of {EXPERIMENTS.length} entries · newest first
      </p>

      <ol className="relative mt-3 pl-5">
        <span aria-hidden className="absolute bottom-2 left-[6px] top-2 w-px bg-line-strong" />
        {rows.map((e) => {
          const c = colorOf(e.module);
          return (
            <li key={e.id} className="relative pb-1">
              <span aria-hidden className={cn("absolute -left-[18px] top-3 size-2.5 rounded-full border", e.status === "planned" ? "bg-bg" : "")} style={{ borderColor: c, background: e.status === "planned" ? undefined : c }} />
              <button
                type="button"
                onClick={() => go({ module: e.module, experiment: e.slug })}
                className="group grid w-full grid-cols-[6.5rem_minmax(0,1fr)] gap-3 border-b border-line/60 py-2 text-left focus-visible:outline-1 focus-visible:outline-dashed @[48rem]/asg:grid-cols-[7.5rem_minmax(0,1fr)_auto]"
                style={{ outlineColor: c }}
                data-journal-entry={e.slug}
              >
                <span className="pt-0.5 text-[10.5px] tabular-nums text-fg-secondary">{formatDate(e.date)}</span>
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="flex items-center gap-1 text-[10px] font-semibold tracking-[0.1em]" style={{ color: c }}>
                      <ModuleIcon id={e.module} size={13} />
                      {moduleById(e.module).name}
                    </span>
                    <ClassBadge e={e} />
                  </span>
                  <span className="mt-0.5 block text-[12px] font-semibold group-hover:underline">{e.title}</span>
                  <span className="line-clamp-1 block text-[10.5px] text-fg-secondary">{e.description}</span>
                </span>
                <span className="hidden pt-0.5 @[48rem]/asg:block">
                  <StatusPill e={e} />
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {!rows.length ? <p className="py-6 text-center text-[11px] text-fg-muted">No entries match these filters.</p> : null}
    </div>
  );
}
