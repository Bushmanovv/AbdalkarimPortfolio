"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";
import { advance, freshPipeline, STAGES, type PipelineState, type StageState } from "@/os/asgard-sim";

import { useAsgard, useTicker } from "../asgard-ui";
import { Btn, Label, SimNote, Toggle } from "./controls";

/**
 * HERMOD — a generic six-stage delivery pipeline. Run it, approve the
 * gate, inject a failing test or a failing post-deploy check, and inspect
 * each stage. Stages activate in sequence; a failed verification rolls the
 * deployment back. Not a copy of any employer's workflow.
 */
const STATE_STYLE: Record<StageState, { color: string; label: string }> = {
  idle: { color: "var(--color-line-strong)", label: "idle" },
  running: { color: "var(--c)", label: "running" },
  waiting: { color: "#EAC85A", label: "awaiting approval" },
  passed: { color: "var(--c)", label: "passed" },
  failed: { color: "var(--color-term-red)", label: "failed" },
  skipped: { color: "var(--color-fg-muted)", label: "skipped" },
  "rolled-back": { color: "#EAC85A", label: "rolled back" },
};

export default function HermodViz() {
  const { visible } = useAsgard();
  const [p, setP] = useState<PipelineState>(freshPipeline);
  const [failTest, setFailTest] = useState(false);
  const [failVerify, setFailVerify] = useState(false);
  const [inspect, setInspect] = useState(0);
  const running = p.stage >= 0 && !p.done;
  const waiting = running && p.states[p.stage] === "waiting";

  useTicker(visible && running && !waiting, 900, () => setP((s) => advance(s, { failTest, failVerify })));

  const run = () => {
    setP(advance(freshPipeline(), { failTest, failVerify }));
    setInspect(0);
  };

  return (
    <div data-hermod="" data-pipeline={p.done ? (p.states.includes("failed") ? "failed" : "succeeded") : running ? "running" : "idle"}>
      <ol className="grid grid-cols-3 gap-2 @[48rem]/asg:grid-cols-6" aria-label="Pipeline stages">
        {STAGES.map((s, i) => {
          const st = p.states[i];
          const style = STATE_STYLE[st];
          return (
            <li key={s.id} className="relative">
              {i < STAGES.length - 1 ? (
                <span aria-hidden className={cn("absolute left-full top-1/2 hidden h-px w-2 @[48rem]/asg:block", st === "passed" && "asg-link-on")} style={{ background: st === "passed" ? "var(--c)" : "var(--color-line-strong)" }} />
              ) : null}
              <button
                type="button"
                onClick={() => setInspect(i)}
                aria-pressed={inspect === i}
                className={cn("flex w-full flex-col items-start gap-1 border px-2.5 py-2 text-left focus-visible:outline-1 focus-visible:outline-dashed", st === "running" && "asg-stage-run", inspect === i && "bg-elevated")}
                style={{ borderColor: style.color, outlineColor: "var(--c)" }}
                data-stage={s.id}
                data-state={st}
              >
                <span className="text-[9.5px] text-fg-muted">{String(i + 1).padStart(2, "0")}</span>
                <span className="text-[12px] font-bold tracking-[0.08em]">{s.label}</span>
                <span className="text-[10px]" style={{ color: style.color }}>{style.label}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="mt-3 grid gap-4 @[56rem]/asg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="border border-line p-3">
          <Label>Run</Label>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <Btn primary onClick={run} disabled={running} data-run-pipeline="">{p.done ? "Run again" : "Run pipeline"}</Btn>
            <Btn onClick={() => setP((s) => advance(s, { failTest, failVerify }, true))} disabled={!waiting} data-approve="">Approve</Btn>
            <Btn onClick={() => setP(freshPipeline())} disabled={running}>Reset</Btn>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Toggle on={failTest} onChange={setFailTest}>Fail integration tests</Toggle>
            <Toggle on={failVerify} onChange={setFailVerify}>Fail post-deploy check</Toggle>
          </div>
          <Label className="mt-4">{STAGES[inspect].label} · steps</Label>
          <ul className="mt-1.5 space-y-1 text-[11px]">
            {STAGES[inspect].steps.map((st) => (
              <li key={st} className="flex gap-2"><span className="text-[var(--c)]">▸</span>{st}</li>
            ))}
          </ul>
        </section>
        <section className="border border-line p-3">
          <Label>Pipeline log</Label>
          <div className="mt-1.5 h-36 overflow-y-auto bg-bg-secondary/70 p-2 text-[10.5px] leading-[16px]" role="log" aria-live="polite">
            {p.log.length ? p.log.map((l, i) => <p key={i} className={cn(l.startsWith("✗") && "text-term-red", l.startsWith("↺") && "text-[#EAC85A]", l.startsWith("●") && "text-[var(--c)]")}>{l}</p>) : <p className="text-fg-muted">Run the pipeline to see each stage.</p>}
          </div>
        </section>
      </div>
      <SimNote>A generic pipeline on simulated steps; nothing is built or deployed. The real pipeline that publishes this site is documented under HERMOD&apos;s verified entry.</SimNote>
    </div>
  );
}
