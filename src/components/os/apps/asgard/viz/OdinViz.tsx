"use client";

import { useRef, useState } from "react";

import { cn } from "@/lib/utils";
import { ALERT_RULE, alertState, health, initialTelemetry, prng, SAMPLES, TELEMETRY_NODES, telemetryStep } from "@/os/asgard-sim";

import { useAsgard, useTicker } from "../asgard-ui";
import { Btn, Label, Meter, SimNote } from "./controls";

/**
 * ODIN — a monitoring dashboard over three simulated nodes. CPU and memory
 * waveforms scroll with each sample; one alert rule (CPU above 85 % for 3
 * samples) moves OK → PENDING → FIRING when load is injected.
 */
const NODE_COLOR = ["#39E88B", "#39CDE8", "#EAC85A"];
const W = 520;
const H = 150;

export default function OdinViz() {
  const { live, visible } = useAsgard();
  const rand = useRef(prng(42));
  const [series, setSeries] = useState(initialTelemetry);
  const [metric, setMetric] = useState<"cpu" | "mem">("cpu");
  const step = () => setSeries((s) => telemetryStep(s, rand.current));
  useTicker(live, 1000, step);

  const x = (i: number) => (i / (SAMPLES - 1)) * W;
  const y = (v: number) => H - (v / 100) * H;
  const line = (vals: number[]) => vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");

  return (
    <div className="grid gap-4 @[56rem]/asg:grid-cols-[minmax(0,1fr)_15rem]" data-odin="">
      <div className="min-w-0">
        <div className="grid grid-cols-3 gap-2">
          {series.map((s, i) => {
            const cpu = s.cpu[s.cpu.length - 1];
            const mem = s.mem[s.mem.length - 1];
            const h = health(cpu, mem);
            return (
              <div key={s.id} className="border border-line p-2.5" data-node-health={h}>
                <p className="flex items-center gap-1.5 text-[11px] font-semibold">
                  <span aria-hidden className="size-2" style={{ background: NODE_COLOR[i] }} />
                  {s.id}
                  <span className={cn("ml-auto text-[9.5px] uppercase tracking-[0.12em]", h === "healthy" ? "text-[#39E88B]" : h === "warning" ? "text-[#EAC85A]" : "text-term-red")}>{h}</span>
                </p>
                <p className="mt-0.5 text-[10px] text-fg-muted">{TELEMETRY_NODES[i].role}</p>
                <div className="mt-2 space-y-1.5 text-[10.5px]">
                  <div className="flex justify-between tabular-nums"><span className="text-fg-secondary">CPU</span>{cpu}%</div>
                  <Meter value={cpu} label={`${s.id} CPU`} color={NODE_COLOR[i]} />
                  <div className="flex justify-between tabular-nums"><span className="text-fg-secondary">MEM</span>{mem}%</div>
                  <Meter value={mem} label={`${s.id} memory`} color={NODE_COLOR[i]} />
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-3 border border-line p-2.5">
          <div className="mb-2 flex items-center gap-2">
            <Label>Utilisation · last {SAMPLES} samples</Label>
            <div className="ml-auto flex gap-1" role="radiogroup" aria-label="Metric">
              {(["cpu", "mem"] as const).map((m) => (
                <button key={m} type="button" role="radio" aria-checked={metric === m} onClick={() => setMetric(m)} className={cn("border px-2 py-0.5 text-[10px] uppercase", metric === m ? "border-[var(--c)] text-fg" : "border-line-strong text-fg-secondary")}>
                  {m === "cpu" ? "CPU" : "Memory"}
                </button>
              ))}
            </div>
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${metric === "cpu" ? "CPU" : "Memory"} utilisation of three simulated nodes`} preserveAspectRatio="none">
            {[25, 50, 75].map((v) => (
              <path key={v} d={`M0 ${y(v)}H${W}`} stroke="var(--color-line)" strokeWidth={1} />
            ))}
            {metric === "cpu" ? <path d={`M0 ${y(ALERT_RULE.threshold)}H${W}`} stroke="#EAC85A" strokeDasharray="5 4" strokeWidth={1} /> : null}
            {series.map((s, i) => {
              const vals = metric === "cpu" ? s.cpu : s.mem;
              return (
                <g key={s.id}>
                  <path d={`${line(vals)}L${W} ${H}L0 ${H}Z`} fill={NODE_COLOR[i]} fillOpacity={0.05} />
                  <path d={line(vals)} stroke={NODE_COLOR[i]} strokeWidth={1.6} fill="none" vectorEffect="non-scaling-stroke" />
                </g>
              );
            })}
          </svg>
          <div className="mt-1 flex justify-between text-[9.5px] text-fg-muted">
            <span>−{SAMPLES}s</span>
            {metric === "cpu" ? <span className="text-[#EAC85A]">alert threshold {ALERT_RULE.threshold}%</span> : null}
            <span>now</span>
          </div>
        </div>
      </div>

      <aside className="border border-line p-3" aria-live="polite">
        <Label>Alert rule</Label>
        <p className="mt-1.5 border border-line-strong bg-bg-secondary px-2 py-1.5 text-[10.5px] text-fg/90">
          cpu &gt; {ALERT_RULE.threshold}% for {ALERT_RULE.forSamples} samples
        </p>
        <ul className="mt-3 space-y-2">
          {series.map((s, i) => {
            const st = alertState(s.cpu);
            return (
              <li key={s.id} className="flex items-center gap-2 text-[11px]" data-alert={st}>
                <span aria-hidden className="size-2" style={{ background: NODE_COLOR[i] }} />
                {s.id}
                <span className={cn("ml-auto border px-1.5 text-[9.5px] tracking-[0.12em]", st === "ok" ? "border-line-strong text-fg-secondary" : st === "pending" ? "border-[#EAC85A] text-[#EAC85A]" : "border-term-red text-term-red")}>
                  {st.toUpperCase()}
                </span>
              </li>
            );
          })}
        </ul>
        <Label className="mt-4">Experiment</Label>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {series.map((s) => (
            <Btn key={s.id} onClick={() => setSeries((all) => all.map((n) => (n.id === s.id ? { ...n, load: 12 } : n)))} data-inject={s.id}>
              Load {s.id}
            </Btn>
          ))}
          {!visible || !live ? <Btn onClick={step}>Step</Btn> : null}
        </div>
        <SimNote>Simulated telemetry from a seeded generator. Not live data from any machine. Samples pause while the window is hidden.</SimNote>
      </aside>
    </div>
  );
}
