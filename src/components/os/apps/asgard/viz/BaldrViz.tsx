"use client";

import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";
import { backupPoints, recover, type Schedule } from "@/os/asgard-sim";

import { useAsgard } from "../asgard-ui";
import { Btn, Label, SimNote } from "./controls";

/**
 * BALDR — a 24-hour backup timeline. Choose a schedule, move the failure
 * point, and read the data lost (RPO) and the time to restore (RTO)
 * against targets; then run the recovery drill step by step.
 */
const W = 600;
const X0 = 20;
const X1 = 580;
const hx = (h: number) => X0 + ((X1 - X0) * h) / 24;
const SCHEDULES: { id: Schedule; label: string }[] = [
  { id: "daily-full", label: "Daily full" },
  { id: "full-plus-incremental", label: "Full + 4-hourly incremental" },
];

export default function BaldrViz() {
  const { live, visible } = useAsgard();
  const [schedule, setSchedule] = useState<Schedule>("full-plus-incremental");
  const [fail, setFail] = useState(14.5);
  const [rpoTarget, setRpoTarget] = useState(4);
  const [rtoTarget, setRtoTarget] = useState(60);
  const [drill, setDrill] = useState(-1);
  const pts = backupPoints(schedule);
  const r = recover(schedule, fail);
  const total = r.steps.length;

  useEffect(() => {
    if (drill < 0 || drill >= total || !visible) return;
    const t = setTimeout(() => setDrill((d) => d + 1), live ? 700 : 0);
    return () => clearTimeout(t);
  }, [drill, total, visible, live]);

  const reset = () => setDrill(-1);
  const rpoOk = r.rpoHours <= rpoTarget;
  const rtoOk = r.rtoMinutes <= rtoTarget;

  return (
    <div data-baldr="" data-drill={drill >= total ? "done" : drill >= 0 ? "running" : "idle"}>
      <svg viewBox={`0 0 ${W} 120`} className="w-full" fill="none" role="img" aria-label={`Backups over 24 hours; failure at ${fail} h; last backup at ${r.lastBackup.hour}:00`}>
        <path d={`M${X0} 70H${X1}`} stroke="var(--color-line-strong)" />
        {Array.from({ length: 25 }, (_, h) => (
          <g key={h}>
            <path d={`M${hx(h)} ${h % 6 ? 66 : 62}V74`} stroke="var(--color-line-strong)" />
            {h % 6 === 0 ? <text x={hx(h)} y={92} textAnchor="middle" fontSize={9} fill="var(--color-fg-muted)">{String(h).padStart(2, "0")}:00</text> : null}
          </g>
        ))}
        {/* data at risk */}
        <rect x={hx(r.lastBackup.hour)} y={58} width={Math.max(0, hx(fail) - hx(r.lastBackup.hour))} height={24} fill="#EAC85A" fillOpacity={0.14} />
        <text x={(hx(r.lastBackup.hour) + hx(fail)) / 2} y={52} textAnchor="middle" fontSize={9} fill="#EAC85A">RPO {r.rpoHours} h</text>
        {pts.map((p) => (
          <g key={p.hour} transform={`translate(${hx(p.hour)} 70)`} data-backup={p.kind}>
            {p.kind === "full" ? <rect x={-6} y={-6} width={12} height={12} fill="var(--c)" /> : <path d="M0 -6L6 0L0 6L-6 0Z" fill="var(--color-bg)" stroke="var(--c)" strokeWidth={1.5} />}
          </g>
        ))}
        <g transform={`translate(${hx(fail)} 70)`}>
          <path d="M0 -30V16" stroke="var(--color-term-red)" strokeWidth={1.6} />
          <path d="M-6 -36L6 -24M6 -36L-6 -24" stroke="var(--color-term-red)" strokeWidth={1.8} />
        </g>
        <g transform="translate(24 110)" fontSize={9} fill="var(--color-fg-secondary)">
          <rect x={0} y={-7} width={8} height={8} fill="var(--c)" />
          <text x={13} y={0}>full</text>
          <path d="M60 -7L64 -3L60 1L56 -3Z" stroke="var(--c)" />
          <text x={70} y={0}>incremental</text>
          <path d="M140 -8V2" stroke="var(--color-term-red)" />
          <text x={146} y={0}>failure</text>
        </g>
      </svg>

      <label className="mt-1 flex items-center gap-3 text-[11px] text-fg-secondary">
        Failure at
        <input type="range" min={0.5} max={23.5} step={0.5} value={fail} onChange={(e) => (setFail(Number(e.target.value)), reset())} className="flex-1 accent-[var(--c)]" aria-label="Failure time in hours" data-failure="" />
        <span className="w-12 tabular-nums text-fg">{String(Math.floor(fail)).padStart(2, "0")}:{fail % 1 ? "30" : "00"}</span>
      </label>

      <div className="mt-3 grid gap-4 @[56rem]/asg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="border border-line p-3">
          <Label>Strategy</Label>
          <div className="mt-1.5 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Backup schedule">
            {SCHEDULES.map((s) => (
              <button key={s.id} type="button" role="radio" aria-checked={schedule === s.id} onClick={() => (setSchedule(s.id), reset())} className={cn("h-7 border px-2.5 text-[11px]", schedule === s.id ? "border-[var(--c)] bg-[var(--c)]/12 text-fg" : "border-line-strong text-fg-secondary")} data-schedule={s.id}>
                {s.label}
              </button>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 text-[11px]">
            <Target label="RPO target" unit="h" value={rpoTarget} options={[1, 4, 8, 24]} onChange={setRpoTarget} actual={`${r.rpoHours} h`} ok={rpoOk} id="rpo" />
            <Target label="RTO target" unit="min" value={rtoTarget} options={[30, 60, 120]} onChange={setRtoTarget} actual={`${r.rtoMinutes} min`} ok={rtoOk} id="rto" />
          </div>
          <p className="mt-3 text-[10.5px] leading-[15px] text-fg-muted">RPO: how much data can be lost (time since the last good backup). RTO: how long until service is back.</p>
        </section>

        <section className="border border-line p-3" aria-live="polite">
          <div className="flex items-center gap-2">
            <Label>Recovery drill</Label>
            <span aria-hidden className={cn("ml-auto inline-block text-[var(--c)]", drill >= 0 && drill < total && "asg-spin-slow")}>↻</span>
          </div>
          <ol className="mt-2 space-y-1.5">
            {r.steps.map((s, i) => {
              const st = drill > i || drill >= total ? "done" : drill === i ? "run" : "todo";
              return (
                <li key={s.label} className={cn("flex items-center gap-2 text-[11px]", st === "todo" && "text-fg-muted")} data-step={st}>
                  <span className={cn("grid size-4 place-items-center border text-[9px]", st === "done" ? "border-[var(--c)] bg-[var(--c)] text-bg" : st === "run" ? "border-[var(--c)] text-[var(--c)]" : "border-line-strong")}>
                    {st === "done" ? "✓" : i + 1}
                  </span>
                  {s.label}
                  <span className="ml-auto tabular-nums text-fg-secondary">{s.minutes} min</span>
                </li>
              );
            })}
          </ol>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <Btn primary onClick={() => setDrill(live ? 0 : total)} disabled={drill >= 0 && drill < total} data-drill-run="">Run recovery drill</Btn>
            {drill >= total ? <span className="text-[11px] text-[var(--c)]">Restored · checksums verified · {r.rtoMinutes} min</span> : null}
          </div>
        </section>
      </div>
      <SimNote>Simulated schedule and timings. Restore durations are illustrative, not measurements of any system.</SimNote>
    </div>
  );
}

function Target({ label, unit, value, options, onChange, actual, ok, id }: { label: string; unit: string; value: number; options: number[]; onChange: (v: number) => void; actual: string; ok: boolean; id: string }) {
  return (
    <div data-target={id} data-met={ok ? "yes" : "no"}>
      <label className="block text-fg-muted">
        {label}
        <select value={value} onChange={(e) => onChange(Number(e.target.value))} className="ml-2 h-6 border border-line-strong bg-bg-secondary px-1 text-[11px] text-fg">
          {options.map((o) => (
            <option key={o} value={o}>{o} {unit}</option>
          ))}
        </select>
      </label>
      <p className="mt-1">
        actual <span className="tabular-nums">{actual}</span>{" "}
        <span className={ok ? "text-[var(--c)]" : "text-[#EAC85A]"}>{ok ? "✓ met" : "✗ missed"}</span>
      </p>
    </div>
  );
}
