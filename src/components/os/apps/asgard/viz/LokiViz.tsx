"use client";

import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";
import { clock, filterLogs, INCIDENT, initialLogs, LEVELS, prng, ROOT_CAUSE, routineLog, type Level, type LogLine } from "@/os/asgard-sim";

import { useAsgard, useTicker } from "../asgard-ui";
import { Btn, Label, SimNote, Toggle } from "./controls";

/**
 * LOKI — a slowly updating synthetic log stream with severity filters and
 * search, plus a guided incident: a full disk whose symptoms appear first;
 * "Analyse" traces them back to the cause.
 */
const LEVEL_CLASS: Record<Level, string> = { DEBUG: "text-fg-muted", INFO: "text-fg/85", WARN: "text-[#EAC85A]", ERROR: "text-term-red" };
const MAX = 120;

export default function LokiViz() {
  const { live, visible } = useAsgard();
  const rand = useRef(prng(11));
  const [logs, setLogs] = useState<LogLine[]>(() => initialLogs());
  const [levels, setLevels] = useState<Set<Level>>(() => new Set(LEVELS));
  const [q, setQ] = useState("");
  const [paused, setPaused] = useState(false);
  const [incident, setIncident] = useState<number | null>(null);
  const [analysed, setAnalysed] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const push = (l: Omit<LogLine, "id" | "t">) =>
    setLogs((all) => {
      const last = all[all.length - 1];
      return [...all, { ...l, id: last.id + 1, t: last.t + 3 + Math.floor(rand.current() * 9) }].slice(-MAX);
    });

  useTicker(live && !paused && incident === null, 1600, () => push(routineLog(rand.current, 0, 0)));
  // The incident unfolds one event per tick (instantly when motion is reduced).
  useTicker(visible && incident !== null && incident < INCIDENT.length, 700, () => {
    if (incident === null || incident >= INCIDENT.length) return;
    push(INCIDENT[incident]);
    setIncident(incident + 1);
  });

  const start = () => {
    setAnalysed(false);
    setPaused(false);
    if (!live) {
      INCIDENT.forEach(push);
      setIncident(INCIDENT.length);
    } else setIncident(0);
  };

  const shown = filterLogs(logs, levels, q);
  const done = incident !== null && incident >= INCIDENT.length;

  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [logs.length, q, levels]);

  return (
    <div className="grid gap-4 @[56rem]/asg:grid-cols-[minmax(0,1fr)_16rem]" data-loki="">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {LEVELS.map((l) => (
            <Toggle key={l} on={levels.has(l)} onChange={(on) => setLevels((s) => { const n = new Set(s); if (on) n.add(l); else n.delete(l); return n; })}>
              <span className={LEVEL_CLASS[l]}>{l}</span>
            </Toggle>
          ))}
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="filter: source or text"
            aria-label="Filter logs"
            className="h-7 min-w-0 flex-1 border border-line-strong bg-bg-secondary px-2 text-[11px] outline-none focus:border-[var(--c)]"
          />
        </div>
        <div ref={box} className="mt-2 h-[17rem] overflow-y-auto border border-line bg-bg-secondary/70 p-2 text-[10.5px] leading-[17px]" role="log" aria-label="Synthetic log stream" aria-live="off" tabIndex={0}>
          {shown.map((l) => (
            <p key={l.id} className={cn("whitespace-pre-wrap break-words px-1", analysed && l.incident === "cause" && "bg-[#EAC85A]/15", analysed && l.incident === "effect" && "bg-term-red/10")} data-level={l.level} data-incident={l.incident}>
              <span className="text-fg-muted">{clock(l.t)}</span> <span className={cn("inline-block w-[3.2rem]", LEVEL_CLASS[l.level])}>{l.level}</span>
              <span className="text-[var(--c)]">{l.source.padEnd(9)}</span> {l.msg}
            </p>
          ))}
          {!shown.length ? <p className="px-1 text-fg-muted">No lines match.</p> : null}
          <p className="asg-cursor px-1 text-[var(--c)]" aria-hidden>▌</p>
        </div>
        <p className="mt-1 text-[10px] text-fg-muted">{shown.length} of {logs.length} lines · stream {paused || !live ? "held" : "live"}</p>
      </div>

      <aside className="border border-line p-3" aria-live="polite">
        <Label>Stream</Label>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <Btn onClick={() => setPaused((p) => !p)} disabled={!live}>{paused ? "Resume" : "Pause"}</Btn>
          <Btn primary onClick={start} disabled={incident !== null && !done} data-incident-start="">Trigger incident</Btn>
        </div>
        <Label className="mt-4">Troubleshooting</Label>
        {incident === null ? (
          <p className="mt-1.5 text-[11px] text-fg-secondary">Trigger the incident, then trace the errors back to their first cause.</p>
        ) : !done ? (
          <p className="mt-1.5 text-[11px] text-fg-secondary">Incident unfolding… {incident}/{INCIDENT.length} events</p>
        ) : !analysed ? (
          <div className="mt-1.5">
            <p className="text-[11px] text-fg-secondary">The web tier reports 503s. Is the web tier the cause?</p>
            <Btn primary className="mt-2" onClick={() => (setAnalysed(true), setLevels(new Set(LEVELS)), setQ(""))} data-analyse="">Analyse</Btn>
          </div>
        ) : (
          <div className="mt-1.5 text-[11px]" data-rca="">
            <p className="font-semibold text-[#EAC85A]">Root cause</p>
            <p className="mt-1 leading-[16px] text-fg/90">{ROOT_CAUSE.summary}</p>
            <ol className="mt-2 space-y-1">
              {ROOT_CAUSE.chain.map((c, i) => (
                <li key={c} className="flex gap-2 text-fg-secondary">
                  <span className="text-[var(--c)]">{i + 1}.</span>
                  {c}
                </li>
              ))}
            </ol>
            <p className="mt-2 leading-[16px] text-fg/90"><span className="text-[var(--c)]">Fix: </span>{ROOT_CAUSE.fix}</p>
          </div>
        )}
        <SimNote>Synthetic log lines from templates. No real service writes here.</SimNote>
      </aside>
    </div>
  );
}
