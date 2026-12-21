"use client";

import { forwardRef, type CSSProperties } from "react";

import { cn } from "@/lib/utils";
import { polar, RADAR, SIGNALS, signalDelay, trailSectors } from "@/os/contact-model";

import { CraneLogo } from "../CraneLogo";

/**
 * The radar around the official crane: four rings, crosshair axes with
 * tick dots, corner brackets, a sweep with a fading trail (10 s per turn),
 * signal points that light as the sweep passes, a breathing core and an
 * occasional outward wave. Decorative only: nothing is scanned or checked.
 * The crane itself never moves.
 */

const TRAIL = trailSectors();
const G = "var(--color-term-green)";
const { cx, cy, rings } = RADAR;
const R = rings[3];

export const Radar = forwardRef<SVGSVGElement, { paused: boolean; className?: string }>(function Radar({ paused, className }, ref) {
  const lead = polar(0, R);
  const bracket = (x: number, y: number, dx: number, dy: number) => `M${x} ${y + dy * 22}V${y}H${x + dx * 22}`;
  return (
    <div className={cn("relative", paused && "ct-paused", className)} style={{ aspectRatio: `${RADAR.w} / ${RADAR.h}` }} data-radar={paused ? "paused" : "running"}>
      <svg ref={ref} viewBox={`0 0 ${RADAR.w} ${RADAR.h}`} className="absolute inset-0 size-full overflow-visible" aria-hidden fill="none">
        <defs>
          <radialGradient id="ct-core">
            <stop offset="0%" stopColor={G} stopOpacity={0.32} />
            <stop offset="55%" stopColor={G} stopOpacity={0.08} />
            <stop offset="100%" stopColor={G} stopOpacity={0} />
          </radialGradient>
          <filter id="ct-blur" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
        </defs>

        {/* core glow and rings */}
        <circle cx={cx} cy={cy} r={R + 14} fill="url(#ct-core)" className="ct-breathe" />
        {rings.map((r, i) => (
          <circle key={r} cx={cx} cy={cy} r={r} stroke={G} strokeOpacity={0.16 + i * 0.07} strokeWidth={1} />
        ))}

        {/* crosshair axes with tick dots */}
        <path d={`M0 ${cy}H${RADAR.w}`} stroke={G} strokeOpacity={0.5} strokeWidth={1.2} />
        <path d={`M${cx} 8V${RADAR.h - 8}`} stroke={G} strokeOpacity={0.3} strokeWidth={1} />
        {rings.slice(0, 3).flatMap((r) => [
          <circle key={`h${r}a`} cx={cx - r} cy={cy} r={2} fill={G} fillOpacity={0.7} />,
          <circle key={`h${r}b`} cx={cx + r} cy={cy} r={2} fill={G} fillOpacity={0.7} />,
          <circle key={`v${r}a`} cx={cx} cy={cy - r} r={2} fill={G} fillOpacity={0.55} />,
          <circle key={`v${r}b`} cx={cx} cy={cy + r} r={2} fill={G} fillOpacity={0.55} />,
        ])}
        {[cx - R, cx + R].map((x) => (
          <circle key={x} cx={x} cy={cy} r={4} fill={G} />
        ))}
        {[cy - R, cy + R].map((y) => (
          <circle key={y} cx={cx} cy={y} r={2.4} fill={G} fillOpacity={0.8} />
        ))}

        {/* corner brackets */}
        <g stroke={G} strokeOpacity={0.6} strokeWidth={1.6}>
          <path d={bracket(cx - 192, cy - 140, 1, 1)} />
          <path d={bracket(cx + 192, cy - 140, -1, 1)} />
          <path d={bracket(cx - 192, cy + 140, 1, -1)} />
          <path d={bracket(cx + 192, cy + 140, -1, -1)} />
        </g>

        {/* outward waves */}
        <circle cx={cx} cy={cy} r={R} stroke={G} strokeWidth={1.4} className="ct-wave" />
        <circle cx={cx} cy={cy} r={R} stroke={G} strokeWidth={1} className="ct-wave" style={{ animationDelay: "1.3s" }} />

        {/* signal points */}
        {SIGNALS.map((s) => {
          const p = polar(s.angle, s.r);
          return <circle key={s.angle} cx={p.x} cy={p.y} r={2.8} fill={G} className="ct-signal" style={{ animationDelay: `${signalDelay(s.angle)}s` } as CSSProperties} />;
        })}

        {/* sweep */}
        <g className="ct-sweep" data-sweep="">
          {TRAIL.map((t, i) => (
            <path key={i} d={t.d} fill={G} fillOpacity={t.opacity} />
          ))}
          <path d={`M${cx} ${cy}L${lead.x} ${lead.y}`} stroke={G} strokeOpacity={0.85} strokeWidth={1.6} />
          <circle cx={lead.x} cy={lead.y} r={7} fill={G} fillOpacity={0.6} filter="url(#ct-blur)" />
          <circle cx={lead.x} cy={lead.y} r={4} fill="#e9fff2" />
        </g>
      </svg>

      {/* The official crane, stationary, with a soft glow. */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 w-[46%] -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_0_10px_rgb(57_255_136/0.35)]">
        <CraneLogo state="final" className="w-full" />
      </div>
    </div>
  );
});
