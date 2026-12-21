"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";
import { arrayState, DISK_TB, DISKS, RAID_LEVELS, raidInfo, type RaidLevel } from "@/os/asgard-sim";

import { Btn, Label, SimNote } from "./controls";

/**
 * FREYA — storage as layers: application writes pass through a filesystem
 * and a logical volume onto a RAID array of four fictional disks. Data
 * blocks move down the layers; fail disks to see which arrays survive.
 */
const LAYERS = [
  { id: "app", label: "Application", detail: "writes records" },
  { id: "fs", label: "Filesystem", detail: "journaled · checksummed metadata" },
  { id: "lv", label: "Logical volume", detail: "resizable · snapshots" },
] as const;

export default function FreyaViz() {
  const [level, setLevel] = useState<RaidLevel>("5");
  const [failed, setFailed] = useState<Set<number>>(() => new Set());
  const info = raidInfo(level);
  const state = arrayState(level, failed);
  const toggle = (d: number) => setFailed((s) => { const n = new Set(s); if (n.has(d)) n.delete(d); else n.add(d); return n; });
  const stateColor = state === "optimal" ? "#39E88B" : state === "degraded" ? "#EAC85A" : "var(--color-term-red)";

  return (
    <div className="grid gap-4 @[56rem]/asg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]" data-freya="" data-array={state}>
      <div className={cn("relative border border-line bg-bg-secondary/60 p-3", state === "failed" && "asg-halt")}>
        <ol className="space-y-2.5">
          {LAYERS.map((l) => (
            <li key={l.id} className="relative flex items-center gap-3 border border-line-strong px-3 py-2">
              <span className="w-28 shrink-0 text-[11.5px] font-semibold">{l.label}</span>
              <span className="text-[10.5px] text-fg-secondary">{l.detail}</span>
              <span aria-hidden className="absolute -bottom-2.5 left-1/2 h-2.5 w-px bg-[var(--c)]/50" />
              <span aria-hidden className="asg-block absolute -bottom-[9px] left-[calc(50%-3px)] size-1.5 bg-[var(--c)]" style={{ animationDelay: `${LAYERS.indexOf(l) * 0.5}s` }} />
            </li>
          ))}
          <li className="border px-3 py-2" style={{ borderColor: stateColor }}>
            <div className="flex items-center gap-3">
              <span className="w-28 shrink-0 text-[11.5px] font-semibold">RAID {level}</span>
              <span className="text-[10.5px] uppercase tracking-[0.14em]" style={{ color: stateColor }} data-state={state}>{state}</span>
              <span className="ml-auto text-[10.5px] tabular-nums text-fg-secondary">{state === "failed" ? "0" : info.usable} / {info.raw} TB usable</span>
            </div>
            <div className="mt-2.5 grid grid-cols-4 gap-2" role="group" aria-label="Disks: select to fail or restore">
              {Array.from({ length: DISKS }, (_, d) => {
                const dead = failed.has(d);
                const mirror = level === "10" ? (d < 2 ? "A" : "B") : null;
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={dead}
                    onClick={() => toggle(d)}
                    className={cn("flex flex-col items-center gap-1 border px-1 py-2 text-[10px] focus-visible:outline-1 focus-visible:outline-dashed", dead ? "border-term-red/70 text-term-red" : "border-line-strong hover:border-[var(--c)]")}
                    style={{ outlineColor: "var(--c)" }}
                    data-disk={d}
                  >
                    <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={1.4} aria-hidden>
                      <rect x="4" y="3" width="16" height="18" />
                      <circle cx="12" cy="10" r="4" />
                      <path d="M12 10l3 6" />
                      {dead ? <path d="M5 4l14 16M19 4L5 20" /> : null}
                    </svg>
                    disk {d}
                    <span className="text-fg-muted">{DISK_TB} TB{mirror ? ` · m${mirror}` : ""}</span>
                  </button>
                );
              })}
            </div>
          </li>
        </ol>
      </div>

      <aside className="border border-line p-3" aria-live="polite">
        <Label>RAID level</Label>
        <div className="mt-1.5 flex gap-1.5" role="radiogroup" aria-label="RAID level">
          {RAID_LEVELS.map((l) => (
            <button key={l} type="button" role="radio" aria-checked={level === l} onClick={() => setLevel(l)} className={cn("h-7 flex-1 border text-[11px]", level === l ? "border-[var(--c)] bg-[var(--c)]/12 font-semibold text-fg" : "border-line-strong text-fg-secondary hover:text-fg")} data-raid={l}>
              RAID {l}
            </button>
          ))}
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
          <div><dt className="text-fg-muted">Usable</dt><dd className="tabular-nums">{info.usable} TB of {info.raw}</dd></div>
          <div><dt className="text-fg-muted">Survives</dt><dd>{info.tolerance}</dd></div>
        </dl>
        <p className="mt-2 text-[11px] leading-[16px] text-fg/85">{info.note}</p>
        <p className="mt-3 text-[11px] leading-[16px]" style={{ color: stateColor }}>
          {state === "optimal" ? "All disks healthy. Select a disk to fail it." : state === "degraded" ? "Degraded: data is intact but redundancy is reduced. Replace and rebuild." : "Array failed: data on it is lost. Only a backup brings it back (see BALDR)."}
        </p>
        <div className="mt-3 flex gap-1.5">
          <Btn primary onClick={() => setFailed(new Set())} disabled={!failed.size || state === "failed"} data-rebuild="">Replace & rebuild</Btn>
          <Btn onClick={() => setFailed(new Set())}>Reset</Btn>
        </div>
        <SimNote>Fictional disks and capacities. RAID protects against disk failure, not deletion or corruption: integrity checks and backups still matter.</SimNote>
      </aside>
    </div>
  );
}
