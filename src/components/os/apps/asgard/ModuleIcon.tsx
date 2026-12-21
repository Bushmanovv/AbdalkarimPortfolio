import type { AsgardModuleId } from "@/os/asgard-model";

/**
 * ASGARD module symbols: original schematic line art on a 32-unit grid,
 * one stroke weight, `currentColor`. Each has a signature part (class
 * `asg-a-*`) that animates only while its card is hovered or focused, or
 * in the module's own header (see `.asg-live` in globals.css).
 */
const GLYPHS: Record<AsgardModuleId, React.ReactNode> = {
  // All-seeing eye over a waveform.
  odin: (
    <>
      <path d="M3 14c3.5-5.5 8-8 13-8s9.5 2.5 13 8c-3.5 5.5-8 8-13 8s-9.5-2.5-13-8z" />
      <circle cx="16" cy="14" r="4.5" />
      <circle cx="16" cy="14" r="1.6" className="asg-a-pulse" fill="currentColor" />
      <path d="M4 27h5l2-3 3 5 3-6 2 4h9" className="asg-a-dash" />
    </>
  ),
  // Hammer whose head is a rack unit, with a lightning bolt.
  thor: (
    <>
      <path d="M6 5h20v9H6z" />
      <path d="M9 8h4M9 11h4" />
      <path d="M20 7l-2.5 3.5h3L18 14" className="asg-a-pulse" />
      <path d="M16 14v13M13 27h6" />
    </>
  ),
  // Terminal with a flame-shaped prompt and a log cursor.
  loki: (
    <>
      <path d="M4 6h24v20H4z" />
      <path d="M4 10h24" />
      <path d="M9 21c-1.5-2 0-3.5 1-5 .5 1.5 2 2 1.5 3.5 1-.5 1.2-1.6 1-2.5 1.5 1.5 1.5 3.5 0 4.5" />
      <path d="M16 21h8" className="asg-a-blink" />
      <path d="M16 15h5" />
    </>
  ),
  // Database cylinder with a moving data band.
  freya: (
    <>
      <ellipse cx="16" cy="7" rx="10" ry="3.5" />
      <path d="M6 7v18c0 1.9 4.5 3.5 10 3.5s10-1.6 10-3.5V7" />
      <path d="M6 13c0 1.9 4.5 3.5 10 3.5s10-1.6 10-3.5" className="asg-a-pulse" />
      <path d="M6 19c0 1.9 4.5 3.5 10 3.5s10-1.6 10-3.5" />
    </>
  ),
  // Guardian shield enclosing a small network.
  heimdall: (
    <>
      <path d="M16 3l11 4v8c0 7-4.8 11.5-11 14-6.2-2.5-11-7-11-14V7z" />
      <path d="M16 10v6M11 20l5-4 5 4" className="asg-a-dash" />
      <circle cx="16" cy="9.5" r="1.6" fill="currentColor" />
      <circle cx="11" cy="20.5" r="1.6" fill="currentColor" className="asg-a-pulse" />
      <circle cx="21" cy="20.5" r="1.6" fill="currentColor" />
    </>
  ),
  // A key whose bit is the Tiwaz rune (↑).
  tyr: (
    <>
      <circle cx="10" cy="16" r="5" />
      <circle cx="10" cy="16" r="1.5" />
      <g className="asg-a-slide">
        <path d="M15 16h13" />
        <path d="M24 16v5M20 16v3" />
      </g>
      <path d="M10 3v6M7 6l3-3 3 3" className="asg-a-pulse" />
    </>
  ),
  // Stations of a pipeline joined by one line.
  hermod: (
    <>
      <path d="M4 16h24" className="asg-a-dash" />
      <rect x="3" y="12" width="6" height="8" />
      <rect x="13" y="12" width="6" height="8" />
      <rect x="23" y="12" width="6" height="8" />
      <path d="M16 6v6M16 20v6M12 26h8" />
    </>
  ),
  // Archive drawers with a reading cursor.
  mimir: (
    <>
      <path d="M5 4h22v24H5z" />
      <path d="M5 12h22M5 20h22" />
      <path d="M13 8h6M13 16h6M13 24h6" />
      <path d="M24 6v4" className="asg-a-blink" />
    </>
  ),
  // Recovery cycle: two arcs and arrows around a restored block.
  baldr: (
    <>
      <g className="asg-a-spin">
        <path d="M26 13a10.5 10.5 0 0 0-19-3" />
        <path d="M7 5v5h5" />
        <path d="M6 19a10.5 10.5 0 0 0 19 3" />
        <path d="M25 27v-5h-5" />
      </g>
      <rect x="13" y="13" width="6" height="6" fill="currentColor" className="asg-a-pulse" />
    </>
  ),
  // Branching network tree from a single root.
  yggdrasil: (
    <>
      <path d="M16 28V15M16 22l-7-5v-6M16 19l7-5V8M16 15V7" className="asg-a-dash" />
      <path d="M12 28h8M13 31l3-3 3 3" />
      <circle cx="16" cy="5.5" r="2" />
      <circle cx="9" cy="9.5" r="2" />
      <circle cx="23" cy="6.5" r="2" />
    </>
  ),
};

export function ModuleIcon({ id, size = 32, className }: { id: AsgardModuleId; size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden
      className={className}
      data-glyph={id}
    >
      {GLYPHS[id]}
    </svg>
  );
}

/** The ASGARD emblem: a hexagon, a root and three tiers of branches. */
export function AsgardEmblem({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.4} aria-hidden className={className}>
      <path d="M20 2.5l15.2 8.75v17.5L20 37.5 4.8 28.75v-17.5z" />
      <path d="M20 7l11.3 6.5v13L20 33 8.7 26.5v-13z" strokeOpacity={0.35} />
      <path d="M20 30V13M20 25l-6-4v-5M20 21l6-4v-5" />
      <path d="M17 30h6" />
      <circle cx="20" cy="11.5" r="1.8" fill="currentColor" />
      <circle cx="14" cy="14.5" r="1.8" fill="currentColor" />
      <circle cx="26" cy="10.5" r="1.8" fill="currentColor" />
    </svg>
  );
}
