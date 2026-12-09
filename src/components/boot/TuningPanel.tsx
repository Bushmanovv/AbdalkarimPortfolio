"use client";

/**
 * REVIEW-ONLY tuning panel for the boot cinematic.
 *
 * Loaded with a dynamic import guarded by `previewAllowed`, which is a
 * build-time constant: normal production builds never fetch or ship it.
 * Open with `/?boot=preview&tune=1` in `next dev`.
 *
 * Every control edits the live config and calls `engine.reconfigure`, which
 * rebuilds deterministically from the same seed and fast-forwards to the
 * current time — so a change is visible immediately at the same moment of
 * the sequence. "Export" copies the overrides relative to the chosen preset,
 * ready to paste into boot-transition.config.ts.
 */

import { useEffect, useMemo, useRef, useState } from "react";

import type { BinaryParticleEngine } from "./BinaryParticleEngine";
import {
  PRESET_NAMES,
  presetLabels,
  resolveBootConfig,
  type BootConfig,
  type PresetName,
} from "./boot-transition.config";
import type { LandingTargets } from "./landing-targets";
import { PHASE_ORDER, type BootPhase } from "./phases";

export interface TuningPanelProps {
  engine: BinaryParticleEngine;
  initialPreset: PresetName;
  buildTargets: (config: BootConfig) => LandingTargets;
  onFinish: () => void;
}

interface Control {
  path: string;
  label: string;
  min: number;
  max: number;
  step: number;
}

const CONTROLS: { group: string; items: Control[] }[] = [
  {
    group: "streams",
    items: [
      { path: "streams.count", label: "stream count", min: 6, max: 44, step: 1 },
      { path: "streams.coherence", label: "coherence", min: 0, max: 1, step: 0.01 },
      { path: "streams.curvature", label: "curvature", min: 0.05, max: 1.2, step: 0.01 },
      { path: "streams.width", label: "width (lanes)", min: 1, max: 14, step: 1 },
      { path: "streams.spacing", label: "spacing", min: 0.8, max: 2.5, step: 0.01 },
      { path: "streams.releaseRate", label: "release rate", min: 0.05, max: 1, step: 0.01 },
      { path: "streams.speed", label: "speed", min: 0.15, max: 1.4, step: 0.01 },
      { path: "streams.oscillation", label: "oscillation", min: 0, max: 40, step: 0.5 },
      { path: "streams.twist", label: "twist", min: 0, max: 1, step: 0.01 },
    ],
  },
  {
    group: "field",
    items: [
      { path: "field.frequency", label: "frequency", min: 0.2, max: 4, step: 0.05 },
      { path: "field.strength", label: "strength", min: 0, max: 2, step: 0.01 },
      { path: "field.turbulence", label: "turbulence", min: 0, max: 12, step: 0.1 },
    ],
  },
  {
    group: "depth",
    items: [
      { path: "layers.perspective", label: "perspective", min: 0, max: 1.2, step: 0.01 },
      { path: "layers.zDrift", label: "z drift", min: -0.6, max: 1, step: 0.01 },
      { path: "layers.background.density", label: "background density", min: 0, max: 2, step: 0.01 },
      { path: "layers.foreground.density", label: "foreground density", min: 0, max: 2, step: 0.01 },
    ],
  },
  {
    group: "look",
    items: [
      { path: "look.glow", label: "glow", min: 0, max: 1, step: 0.01 },
      { path: "look.trail", label: "trail", min: 0, max: 0.85, step: 0.01 },
      { path: "look.maxOverlap", label: "max overlap", min: 1, max: 6, step: 1 },
      { path: "reconstruction.attraction", label: "attraction", min: 0, max: 1, step: 0.01 },
      { path: "reconstruction.travelMs", label: "travel ms", min: 200, max: 800, step: 10 },
    ],
  },
];

const TIMELINE_KEYS = [
  "encodeStart",
  "detachStart",
  "expandStart",
  "reorganizeStart",
  "reorganizeEnd",
  "revealStart",
  "complete",
] as const;

function getPath(obj: unknown, path: string): number {
  return path.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], obj) as number;
}

function setPath<T>(obj: T, path: string, value: number): T {
  const next = structuredClone(obj);
  const keys = path.split(".");
  let o = next as Record<string, unknown>;
  for (const k of keys.slice(0, -1)) o = o[k] as Record<string, unknown>;
  o[keys[keys.length - 1]] = value;
  return next;
}

/** Only the values that differ from `base` — what to paste into a preset. */
function diff(base: unknown, cur: unknown): unknown {
  if (typeof base !== "object" || base === null || Array.isArray(base)) {
    return JSON.stringify(base) === JSON.stringify(cur) ? undefined : cur;
  }
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(cur as object)) {
    const d = diff((base as Record<string, unknown>)[k], (cur as Record<string, unknown>)[k]);
    if (d !== undefined) out[k] = d;
  }
  return Object.keys(out).length ? out : undefined;
}

function phaseStart(config: BootConfig, phase: BootPhase): number {
  const tl = config.timeline;
  switch (phase) {
    case "detaching":
      return tl.detachStart;
    case "expanding":
      return tl.expandStart;
    case "reorganizing":
      return tl.reorganizeStart;
    case "revealing":
      return tl.revealStart;
    default:
      return 0;
  }
}

export function TuningPanel({ engine, initialPreset, buildTargets, onFinish }: TuningPanelProps) {
  const [preset, setPreset] = useState<PresetName>(initialPreset);
  const [config, setConfig] = useState<BootConfig>(() => engine.config);
  const [tempo, setTempo] = useState(1);
  const [hud, setHud] = useState({ t: 0, phase: "encoding" as BootPhase, fps: 0, n: 0, paused: false });
  const [exported, setExported] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const firstApply = useRef(true);

  // Tempo scales every timeline value, so phase proportions are kept.
  const effective = useMemo(() => {
    if (tempo === 1) return config;
    const next = structuredClone(config);
    for (const k of TIMELINE_KEYS) next.timeline[k] = Math.round(config.timeline[k] * tempo);
    return next;
  }, [config, tempo]);

  useEffect(() => {
    if (firstApply.current) {
      firstApply.current = false;
      return;
    }
    engine.reconfigure(effective, buildTargets(effective));
  }, [effective, engine, buildTargets]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setHud({
        t: engine.time,
        phase: engine.currentPhase,
        fps: engine.fps,
        n: engine.particleCount,
        paused: engine.isPaused,
      });
    }, 120);
    return () => window.clearInterval(id);
  }, [engine]);

  const complete = effective.timeline.complete;

  const choosePreset = (p: PresetName) => {
    setPreset(p);
    setTempo(1);
    setConfig(resolveBootConfig(p));
  };

  const exportConfig = () => {
    const overrides = diff(resolveBootConfig(preset), effective) ?? {};
    const text = `// preset: ${preset}${tempo !== 1 ? `, tempo ×${tempo}` : ""}\n${JSON.stringify(overrides, null, 2)}`;
    setExported(text);
    navigator.clipboard?.writeText(text).catch(() => {});
    console.info("[boot] exported config overrides\n" + text);
  };

  const btn =
    "border border-line bg-elevated px-2 py-1 text-[10px] text-fg-secondary transition-colors hover:border-line-strong hover:text-fg";

  return (
    <div
      data-boot-panel=""
      className="absolute right-3 top-3 z-10 w-[300px] max-h-[calc(100%-24px)] overflow-y-auto border border-line bg-panel/95 font-mono text-[10px] text-fg-secondary shadow-2xl backdrop-blur"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between border-b border-line px-3 py-2">
        <span className="text-term-green">boot://tune</span>
        <button type="button" className="text-fg-muted hover:text-fg" onClick={() => setCollapsed((c) => !c)}>
          {collapsed ? "[+]" : "[–]"}
        </button>
      </div>

      <div className="grid grid-cols-4 gap-x-2 border-b border-line px-3 py-2 tabular-nums">
        <span className="col-span-2 text-term-green">{hud.phase}</span>
        <span>{Math.round(hud.t)} ms</span>
        <span className="text-right">{Math.round(hud.fps)} fps</span>
        <span className="col-span-4 text-fg-muted">{hud.n} digits live</span>
      </div>

      {collapsed ? null : (
        <>
          <div className="space-y-2 border-b border-line px-3 py-2">
            <input
              type="range"
              aria-label="Timeline"
              className="w-full accent-[#39ff88]"
              min={0}
              max={complete - 1}
              step={1}
              value={Math.min(hud.t, complete - 1)}
              onChange={(e) => {
                engine.pause();
                engine.seek(Number(e.target.value));
              }}
            />
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className={btn} onClick={() => (engine.isPaused ? engine.resume() : engine.pause())}>
                {hud.paused ? "▶ resume" : "❚❚ pause"}
              </button>
              <button
                type="button"
                className={btn}
                onClick={() => {
                  engine.seek(0);
                  engine.resume();
                }}
              >
                ↺ replay
              </button>
              <button
                type="button"
                className={btn}
                onClick={() => {
                  engine.seek(phaseStart(effective, hud.phase));
                  engine.resume();
                }}
              >
                ⇤ phase
              </button>
              <button type="button" className={btn} onClick={() => window.location.reload()}>
                ⟳ full boot
              </button>
              <button type="button" className={btn} onClick={onFinish}>
                ✓ finish
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {PHASE_ORDER.slice(2, 7).map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`${btn} ${hud.phase === p ? "border-term-green text-term-green" : ""}`}
                  onClick={() => {
                    engine.pause();
                    engine.seek(phaseStart(effective, p) + 1);
                  }}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5 border-b border-line px-3 py-2">
            <div className="text-fg-muted">preset</div>
            <div className="flex flex-col gap-1">
              {PRESET_NAMES.map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`${btn} text-left ${preset === p ? "border-term-green text-term-green" : ""}`}
                  onClick={() => choosePreset(p)}
                >
                  {presetLabels[p]}
                </button>
              ))}
            </div>
          </div>

          <div className="border-b border-line px-3 py-2">
            <label className="flex items-center justify-between gap-2">
              <span>tempo ×</span>
              <span className="tabular-nums text-fg">{tempo.toFixed(2)}</span>
            </label>
            <input
              type="range"
              aria-label="Tempo"
              className="w-full accent-[#39ff88]"
              min={0.6}
              max={1.6}
              step={0.05}
              value={tempo}
              onChange={(e) => setTempo(Number(e.target.value))}
            />
          </div>

          {CONTROLS.map(({ group, items }) => (
            <div key={group} className="space-y-1 border-b border-line px-3 py-2">
              <div className="text-fg-muted">{group}</div>
              {items.map((c) => {
                const v = getPath(config, c.path);
                return (
                  <div key={c.path}>
                    <label className="flex items-center justify-between gap-2">
                      <span>{c.label}</span>
                      <span className="tabular-nums text-fg">{Number.isInteger(c.step) ? v : v.toFixed(2)}</span>
                    </label>
                    <input
                      type="range"
                      aria-label={c.label}
                      className="w-full accent-[#39ff88]"
                      min={c.min}
                      max={c.max}
                      step={c.step}
                      value={v}
                      onChange={(e) => setConfig((cfg) => setPath(cfg, c.path, Number(e.target.value)))}
                    />
                  </div>
                );
              })}
            </div>
          ))}

          <div className="space-y-2 px-3 py-2">
            <div className="flex gap-1.5">
              <button type="button" className={btn} onClick={() => choosePreset(preset)}>
                reset
              </button>
              <button type="button" className={btn} onClick={exportConfig}>
                export → clipboard
              </button>
            </div>
            {exported ? (
              <textarea
                readOnly
                aria-label="Exported configuration"
                className="h-32 w-full resize-y border border-line bg-bg p-2 text-[10px] text-fg-secondary"
                value={exported}
              />
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
