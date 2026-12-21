"use client";

import type { CSSProperties, KeyboardEvent, ReactNode } from "react";

import { academicDisciplines, education } from "@/data/education";
import { asset } from "@/lib/site";
import { cn } from "@/lib/utils";
import { pathEnds, pathLength, pinEnd, pulseDelay, PULSE, type BoardLayout } from "@/os/education-model";
import type { AcademicDiscipline, AcademicDisciplineId, Accent } from "@/types";

import { OsIcon } from "../../icons";

/**
 * The academic motherboard (approved reference): Birzeit University as the
 * CPU, the four engineering disciplines as modules, joined by circuit
 * traces. Geometry comes from os/education-model.ts (wide or portrait).
 *
 * The electrical pulse: every 8 s cycle each discipline, 2 s apart, gets a
 * short light segment that leaves its CPU pin and travels its trace in
 * 1.5 s (a 22-unit dash moved by stroke-dashoffset over the trace's own
 * length, --len, computed from the path);
 * the module's frame brightens as it arrives, then settles. The CPU frame
 * breathes. Pure CSS (globals.css, `.edu-*`): paused with `data-paused`
 * (window minimised, on another workspace, or the page hidden) and off
 * under prefers-reduced-motion.
 */

export const ACCENT_VAR: Record<Accent, string> = {
  green: "var(--color-term-green)",
  cyan: "var(--color-term-cyan)",
  yellow: "var(--color-term-yellow)",
  purple: "var(--color-term-purple)",
  neutral: "var(--color-fg-muted)",
};

/** Design size of the CPU content; it is scaled to the CPU box. */
const CPU = 330;

export function Motherboard({
  layout,
  paused,
  selected,
  onCpu,
  onModule,
  onBar,
  className,
}: {
  layout: BoardLayout;
  paused: boolean;
  /** "university" or a discipline id currently shown in the popup. */
  selected?: string;
  onCpu: (el: Element) => void;
  onModule: (d: AcademicDiscipline, el: Element) => void;
  onBar: (item: "coursework" | "certifications" | "projects", el: Element) => void;
  className?: string;
}) {
  const { vb, cpu, pins, modules, traces } = layout;
  const pulsePins = new Map<number, AcademicDisciplineId>();
  for (const d of academicDisciplines) for (const t of traces[d.id]) if (t.pulse && t.pin !== undefined) pulsePins.set(t.pin, d.id);

  return (
    <svg
      viewBox={`0 0 ${vb.w} ${vb.h}`}
      className={cn("edu-board block h-auto w-full font-mono", className)}
      data-paused={paused ? "" : undefined}
      data-board={vb.w > vb.h ? "wide" : "portrait"}
      role="group"
      aria-label="Academic motherboard: Birzeit University and four engineering disciplines"
    >
      <defs>
        <linearGradient id="edu-gold" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#f2d98a" />
          <stop offset="0.5" stopColor="#c9a548" />
          <stop offset="1" stopColor="#8d7330" />
        </linearGradient>
        <linearGradient id="edu-gold-h" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#8d7330" />
          <stop offset="0.5" stopColor="#f2d98a" />
          <stop offset="1" stopColor="#8d7330" />
        </linearGradient>
        <pattern id="edu-dots" width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="0.9" fill="currentColor" />
        </pattern>
      </defs>

      {/* Board */}
      <path d={layout.outline} className="fill-[#060a09] stroke-[color-mix(in_srgb,var(--color-term-green)_38%,transparent)]" strokeWidth={2} />
      <path d={layout.outline} fill="url(#edu-dots)" className="text-[color-mix(in_srgb,var(--color-term-green)_10%,transparent)]" />
      <path
        d={layout.outline}
        transform={`translate(${vb.w * 0.0075} ${vb.w * 0.0075}) scale(${1 - 0.015} ${1 - (0.015 * vb.w) / vb.h})`}
        fill="none"
        className="stroke-[color-mix(in_srgb,var(--color-term-green)_14%,transparent)]"
        strokeWidth={1}
      />

      {/* Decorative traces, pads, screws */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round" className="stroke-[color-mix(in_srgb,var(--color-term-green)_26%,transparent)]" strokeWidth={2}>
        {layout.deco.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <g className="fill-[#0b100e] stroke-[color-mix(in_srgb,var(--color-fg)_30%,transparent)]" strokeWidth={1.5}>
        {layout.pads.map((p, i) => (
          <rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} rx={2} />
        ))}
      </g>
      {layout.screws.map((s) => (
        <g key={`${s.x}-${s.y}`} transform={`translate(${s.x} ${s.y})`}>
          <circle r={11} className="fill-[#0b100e] stroke-[color-mix(in_srgb,var(--color-fg)_42%,transparent)]" strokeWidth={1.5} />
          <circle r={6.5} fill="none" className="stroke-[color-mix(in_srgb,var(--color-term-green)_45%,transparent)]" strokeWidth={1.2} />
          <path d="M-4 -4L4 4M4 -4L-4 4" className="stroke-[color-mix(in_srgb,var(--color-fg)_55%,transparent)]" strokeWidth={1.4} />
        </g>
      ))}

      {/* Discipline traces */}
      {academicDisciplines.map((d) => (
        <g key={d.id} style={{ "--c": ACCENT_VAR[d.accent] } as CSSProperties} fill="none" strokeLinecap="round" strokeLinejoin="round">
          {traces[d.id].map((t) => (
            <path key={t.d} d={t.d} className="stroke-[color-mix(in_srgb,var(--c)_62%,transparent)]" strokeWidth={t.pulse ? 3 : 2.4} />
          ))}
          {traces[d.id].map((t) => {
            const e = pathEnds(t.d).end;
            return <circle key={`v${t.d}`} cx={e.x} cy={e.y} r={3.4} className="fill-[var(--c)]" />;
          })}
        </g>
      ))}

      {/* CPU pins */}
      {pins.map((p, i) => {
        const vertical = p.side === "top" || p.side === "bottom";
        const pulse = pulsePins.get(i);
        return (
          <g key={i}>
            <rect x={p.x} y={p.y} width={p.w} height={p.h} rx={2.5} fill={vertical ? "url(#edu-gold-h)" : "url(#edu-gold)"} opacity={0.9} />
            {pulse ? (
              <rect
                x={p.x - 1}
                y={p.y - 1}
                width={p.w + 2}
                height={p.h + 2}
                rx={3}
                className="edu-pin"
                style={{ "--c": ACCENT_VAR[academicDisciplines.find((d) => d.id === pulse)!.accent], animationDelay: `${pulseDelay(pulse)}s` } as CSSProperties}
              />
            ) : null}
          </g>
        );
      })}

      {/* Pulses */}
      {academicDisciplines.map((d) => {
        const t = traces[d.id].find((x) => x.pulse)!;
        const style = {
          "--c": ACCENT_VAR[d.accent],
          "--len": `${pathLength(t.d)}px`,
          animationDelay: `${pulseDelay(d.id)}s`,
          animationDuration: `${PULSE.cycle}s`,
        } as CSSProperties;
        return (
          <g key={`p${d.id}`} fill="none" strokeLinecap="round" aria-hidden data-pulse={d.id} data-pulse-path={t.d}>
            <path d={t.d} className="edu-pulse edu-pulse-glow" style={style} />
            <path d={t.d} className="edu-pulse" style={style} />
          </g>
        );
      })}

      {/* CPU */}
      <Clickable label={`${education.institution}, ${education.degree}, ${education.year}: academic details`} onActivate={onCpu} data={{ "data-cpu": "" }} pressed={selected === "university"}>
        <g transform={`translate(${cpu.x} ${cpu.y}) scale(${cpu.w / CPU})`}>
          <CpuBody />
        </g>
      </Clickable>

      {/* Modules */}
      {academicDisciplines.map((d) => (
        <Module key={d.id} d={d} box={modules[d.id]} portrait={vb.h > vb.w} selected={selected === d.id} onActivate={(el) => onModule(d, el)} />
      ))}

      {/* Bottom bar */}
      <Bar box={layout.bar} onBar={onBar} portrait={vb.h > vb.w} />
    </svg>
  );
}

function Clickable({
  label,
  onActivate,
  children,
  data,
  pressed,
  className,
  style,
}: {
  label: string;
  onActivate: (el: Element) => void;
  children: ReactNode;
  data?: Record<string, string>;
  pressed?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const onKey = (e: KeyboardEvent<SVGGElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onActivate(e.currentTarget);
    }
  };
  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-pressed={pressed}
      onClick={(e) => onActivate(e.currentTarget)}
      onKeyDown={onKey}
      className={cn("edu-hit cursor-pointer outline-none", pressed && "is-selected", className)}
      style={style}
      {...data}
    >
      {children}
    </g>
  );
}

function chamferPath(x: number, y: number, w: number, h: number, c: number) {
  return `M${x + c} ${y}H${x + w - c}L${x + w} ${y + c}V${y + h - c}L${x + w - c} ${y + h}H${x + c}L${x} ${y + h - c}V${y + c}Z`;
}

function CpuBody() {
  const [b1, b2] = degreeLines(education.degree);
  const words = education.institution.toUpperCase().split(/\s+/);
  const outer = chamferPath(0, 0, CPU, CPU, 30);
  return (
    <>
      <path d={outer} className="fill-[#07110c] stroke-term-green" strokeWidth={3} />
      <path d={outer} fill="none" className="edu-breathe stroke-term-green" strokeWidth={7} />
      <path d={chamferPath(13, 13, CPU - 26, CPU - 26, 22)} fill="none" className="stroke-[color-mix(in_srgb,var(--color-term-green)_55%,transparent)]" strokeWidth={1.6} />
      <path d={chamferPath(21, 21, CPU - 42, CPU - 42, 17)} fill="none" className="stroke-[color-mix(in_srgb,var(--color-term-green)_18%,transparent)]" strokeWidth={1} />
      <path d={`M0 0L13 13M${CPU} 0L${CPU - 13} 13M0 ${CPU}L13 ${CPU - 13}M${CPU} ${CPU}L${CPU - 13} ${CPU - 13}`} className="stroke-[color-mix(in_srgb,var(--color-term-green)_45%,transparent)]" strokeWidth={1.2} />
      <rect x={21} y={21} width={CPU - 42} height={CPU - 42} rx={14} className="edu-focus" fill="none" />

      {education.logo ? (
        <image href={asset(education.logo)} x={CPU / 2 - 42} y={34} width={84} height={84} preserveAspectRatio="xMidYMid meet" />
      ) : (
        <g transform={`translate(${CPU / 2 - 34} 40)`} className="text-[color-mix(in_srgb,var(--color-term-green)_80%,white)]" data-cpu-logo="placeholder">
          <OsIcon name="education" size={68} strokeWidth={1.1} />
        </g>
      )}
      <text x={CPU / 2} y={150} textAnchor="middle" className="fill-fg font-semibold" fontSize={29} letterSpacing={1}>
        {words[0]}
      </text>
      <text x={CPU / 2} y={182} textAnchor="middle" className="fill-fg font-semibold" fontSize={24} letterSpacing={1}>
        {words.slice(1).join(" ")}
      </text>
      <path d={`M48 202H${CPU - 48}`} className="stroke-[color-mix(in_srgb,var(--color-term-green)_55%,transparent)]" strokeWidth={1.4} />
      <text x={CPU / 2} y={232} textAnchor="middle" className="fill-fg/85" fontSize={18}>
        {b1}
      </text>
      <text x={CPU / 2} y={259} textAnchor="middle" className="fill-fg/90" fontSize={20}>
        {b2}
      </text>
      <rect x={CPU / 2 - 46} y={273} width={92} height={34} rx={4} className="fill-[#07110c] stroke-term-green" strokeWidth={1.6} />
      <text x={CPU / 2} y={297} textAnchor="middle" className="fill-term-green font-semibold" fontSize={21}>
        {education.year}
      </text>
    </>
  );
}

/** "B.Sc. in Computer Engineering" → ["B.Sc. in", "Computer Engineering"]. */
export function degreeLines(degree: string): [string, string] {
  const i = degree.indexOf(" in ");
  return i < 0 ? [degree, ""] : [degree.slice(0, i + 3), degree.slice(i + 4)];
}

function Module({
  d,
  box,
  portrait,
  selected,
  onActivate,
}: {
  d: AcademicDiscipline;
  box: { x: number; y: number; w: number; h: number };
  portrait: boolean;
  selected: boolean;
  onActivate: (el: Element) => void;
}) {
  const icon = portrait ? 36 : 50;
  const font = portrait ? 18 : 25;
  const style = { "--c": ACCENT_VAR[d.accent], animationDelay: `${pulseDelay(d.id) + PULSE.travel * 0.9}s` } as CSSProperties;
  return (
    <Clickable label={`${d.name}: coursework and related projects`} onActivate={onActivate} data={{ "data-module": d.id }} pressed={selected} style={{ "--c": ACCENT_VAR[d.accent] } as CSSProperties}>
      <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={12} className="edu-module-body" strokeWidth={2.5} />
      <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={12} fill="none" className="edu-arrive" strokeWidth={4.5} style={style} />
      <rect x={box.x - 6} y={box.y - 6} width={box.w + 12} height={box.h + 12} rx={16} fill="none" className="edu-focus" />
      <g transform={`translate(${box.x + (portrait ? 16 : 26)} ${box.y + box.h / 2 - icon / 2})`} className="text-[var(--c)]">
        <OsIcon name={d.icon} size={icon} strokeWidth={1.5} />
      </g>
      {d.lines.map((line, i) => (
        <text key={line} x={box.x + (portrait ? 62 : 96)} y={box.y + box.h / 2 + (i === 0 ? -font * 0.25 : font * 1.0)} className="fill-fg" fontSize={font}>
          {line}
        </text>
      ))}
    </Clickable>
  );
}

function Bar({ box, onBar, portrait }: { box: { x: number; y: number; w: number; h: number }; onBar: (item: "coursework" | "certifications" | "projects", el: Element) => void; portrait: boolean }) {
  const items = ["coursework", "certifications", "projects"] as const;
  const font = portrait ? 15 : 20;
  const step = box.w / 3;
  return (
    <g>
      <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={box.h / 2} className="fill-[#0a0f0d] stroke-[color-mix(in_srgb,var(--color-fg)_32%,transparent)]" strokeWidth={1.5} />
      <circle cx={box.x + 16} cy={box.y + box.h / 2} r={3.5} fill="none" className="stroke-fg/50" strokeWidth={1.2} />
      <circle cx={box.x + box.w - 16} cy={box.y + box.h / 2} r={3.5} fill="none" className="stroke-fg/50" strokeWidth={1.2} />
      {items.map((it, i) => {
        const cx = box.x + step * i + step / 2;
        return (
          <g key={it}>
            {i > 0 ? <circle cx={box.x + step * i} cy={box.y + box.h / 2} r={3} className="fill-fg/60" /> : null}
            <Clickable label={`${it[0].toUpperCase()}${it.slice(1)}`} onActivate={(el) => onBar(it, el)} data={{ "data-bar": it }}>
              <rect x={cx - step / 2 + 10} y={box.y + 4} width={step - 20} height={box.h - 8} rx={(box.h - 8) / 2} className="edu-bar-hit" />
              <text x={cx} y={box.y + box.h / 2 + font * 0.36} textAnchor="middle" className="fill-fg/85" fontSize={font} letterSpacing={portrait ? 1 : 1.8}>
                {it.toUpperCase()}
              </text>
            </Clickable>
          </g>
        );
      })}
    </g>
  );
}

/** Where a pulse starts (for tests and debugging). */
export const pulseStart = (layout: BoardLayout, id: AcademicDisciplineId) => {
  const t = layout.traces[id].find((x) => x.pulse)!;
  return pinEnd(layout.pins[t.pin!]);
};
