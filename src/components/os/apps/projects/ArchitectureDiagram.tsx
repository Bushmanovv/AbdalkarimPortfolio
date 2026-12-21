"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";

import { cn } from "@/lib/utils";
import { collapseGroups, connectionsOf, layoutDiagram, publicDiagram, type DiagramLayout } from "@/os/project-model";
import type { Accent, ArchitectureDiagram as Diagram, DiagramNode, DiagramNodeKind } from "@/types";

import { OsIcon } from "../../icons";

/**
 * A data-driven system diagram in plain SVG, and its component inspector.
 *
 *  - Built only from the project's `diagram` (or its linear
 *    `architecture`): no component or connection is added. A connection
 *    marked `review` is inferred, so visitors never see it; review mode
 *    draws it dashed and flagged.
 *  - Nodes are buttons with one Tab stop: arrow keys move, Enter / Space
 *    select, Escape clears — the About Me map's interaction model. The
 *    selected node glows, its connections light up in its colour and the
 *    rest of the diagram steps back.
 *  - `compact` (the overview dashboard) stacks the flow vertically; the
 *    full view is horizontal when the space allows it. Both follow the
 *    space they are given, not the screen.
 *  - Selection is controlled by the parent, which shows the inspector.
 */

export const KIND: Record<DiagramNodeKind, { label: string; accent: Accent }> = {
  hardware: { label: "Hardware", accent: "yellow" },
  software: { label: "Software", accent: "cyan" },
  service: { label: "Service", accent: "purple" },
  stage: { label: "Processing stage", accent: "green" },
  data: { label: "Data", accent: "neutral" },
  user: { label: "Person or device", accent: "neutral" },
};

const COLOR: Record<Accent, string> = {
  green: "var(--color-term-green)",
  cyan: "var(--color-term-cyan)",
  purple: "var(--color-term-purple)",
  yellow: "var(--color-term-yellow)",
  neutral: "var(--color-fg-secondary)",
};

export const nodeColor = (n?: DiagramNode) => COLOR[KIND[n?.kind ?? "stage"].accent];

const GEO = {
  horizontal: { cellW: 176, cellH: 96, nodeW: 150, nodeH: 48 },
  vertical: { cellW: 168, cellH: 64, nodeW: 150, nodeH: 42 },
  /** The overview's compact column: larger type in a tighter grid. */
  compact: { cellW: 152, cellH: 60, nodeW: 138, nodeH: 42 },
} as const;
const PAD = 18;
const CHAR = 6.6; // ≈ one 11px monospace character

const fit = (text: string, width: number, char = CHAR) => {
  const max = Math.max(4, Math.floor(width / char));
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

interface Geometry {
  w: number;
  h: number;
  pos: Map<string, { x: number; y: number }>;
  geo: { cellW: number; cellH: number; nodeW: number; nodeH: number };
}

function geometry(layout: DiagramLayout, orientation: "horizontal" | "vertical", grouped: boolean, compact: boolean): Geometry {
  const geo = GEO[compact ? "compact" : orientation];
  const pos = new Map(layout.nodes.map((n) => [n.id, { x: PAD + n.col * geo.cellW + geo.cellW / 2, y: PAD + n.row * geo.cellH + geo.cellH / 2 }]));
  return { w: PAD * 2 + layout.cols * geo.cellW, h: PAD * 2 + layout.rows * geo.cellH + (grouped ? 14 : 0), pos, geo };
}

interface Label {
  x: number;
  y: number;
  anchor: "middle" | "start";
}

function edgePath(a: { x: number; y: number }, b: { x: number; y: number }, g: Geometry, horizontal: boolean): { d: string; label: Label } {
  const { nodeW: nw, nodeH: nh } = g.geo;
  if (a.y === b.y) {
    const dir = Math.sign(b.x - a.x) || 1;
    const sx = a.x + (dir * nw) / 2;
    const ex = b.x - dir * (nw / 2 + 2);
    return { d: `M${sx},${a.y} L${ex},${b.y}`, label: { x: (sx + ex) / 2, y: a.y - nh / 2 - 6, anchor: "middle" } };
  }
  if (a.x === b.x) {
    const dir = Math.sign(b.y - a.y) || 1;
    const sy = a.y + (dir * nh) / 2;
    const ey = b.y - dir * (nh / 2 + 2);
    return { d: `M${a.x},${sy} L${b.x},${ey}`, label: { x: a.x + 7, y: (sy + ey) / 2 + 3, anchor: "start" } };
  }
  if (horizontal) {
    const dir = Math.sign(b.x - a.x) || 1;
    const sx = a.x + (dir * nw) / 2;
    const ex = b.x - dir * (nw / 2 + 2);
    const mx = (sx + ex) / 2;
    return { d: `M${sx},${a.y} L${mx},${a.y} L${mx},${b.y} L${ex},${b.y}`, label: { x: mx + 6, y: (a.y + b.y) / 2 + 3, anchor: "start" } };
  }
  const dir = Math.sign(b.y - a.y) || 1;
  const sy = a.y + (dir * nh) / 2;
  const ey = b.y - dir * (nh / 2 + 2);
  const my = (sy + ey) / 2;
  return { d: `M${a.x},${sy} L${a.x},${my} L${b.x},${my} L${b.x},${ey}`, label: { x: (a.x + b.x) / 2, y: my - 4, anchor: "middle" } };
}

export function DiagramView({
  diagram: source,
  selected,
  onSelect,
  review,
  compact = false,
  className,
}: {
  diagram: Diagram;
  selected: string | null;
  onSelect: (id: string | null) => void;
  review: boolean;
  /** Overview dashboard: always vertical, smaller. */
  compact?: boolean;
  className?: string;
}) {
  // Positions come from every connection (so public and review mode look
  // alike); only the publishable ones are drawn.
  const full = useMemo(() => (compact ? collapseGroups(source) : source), [source, compact]);
  const diagram = useMemo(() => (review ? full : publicDiagram(full)), [full, review]);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [focusId, setFocusId] = useState<string>(diagram.nodes[0]?.id ?? "");
  const nodeRefs = useRef(new Map<string, SVGGElement>());
  const uid = useId().replace(/:/g, "");

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const horizontalLayout = useMemo(() => layoutDiagram(full, "horizontal"), [full]);
  const naturalW = PAD * 2 + horizontalLayout.cols * GEO.horizontal.cellW;
  const orientation = compact || diagram.layout === "vertical" || (width > 0 && width < naturalW * 0.8) ? "vertical" : "horizontal";
  const horizontal = orientation === "horizontal";
  const layout = useMemo(() => (horizontal ? horizontalLayout : layoutDiagram(full, "vertical")), [full, horizontal, horizontalLayout]);
  const g = geometry(layout, orientation, !!diagram.groups?.length, compact);
  const fs = compact ? { label: 12, detail: 9.8, char: 7.2, dchar: 5.9 } : { label: 11, detail: 9, char: CHAR, dchar: 5.5 };
  const byId = new Map(diagram.nodes.map((n) => [n.id, n]));
  const sel = selected ? byId.get(selected) : undefined;
  const near = new Set<string>();
  if (sel) {
    near.add(sel.id);
    for (const e of diagram.edges) {
      if (e.from === sel.id) near.add(e.to);
      if (e.to === sel.id) near.add(e.from);
    }
  }
  const accent = nodeColor(sel);

  const focusNode = (id: string) => {
    setFocusId(id);
    nodeRefs.current.get(id)?.focus();
  };

  const onKey = (e: KeyboardEvent, n: DiagramNode, i: number) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const last = diagram.nodes.length - 1;
    const step: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (e.key in step) {
      e.preventDefault();
      focusNode(diagram.nodes[Math.min(last, Math.max(0, i + step[e.key]))].id);
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      focusNode(diagram.nodes[e.key === "Home" ? 0 : last].id);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect(selected === n.id ? null : n.id);
    } else if (e.key === "Escape" && selected) {
      e.preventDefault();
      e.stopPropagation();
      onSelect(null);
    }
  };

  const name = (id: string) => byId.get(id)?.label ?? id;

  return (
    <figure className={cn("min-w-0", className)} data-diagram="" data-compact={compact ? "" : undefined}>
      <div ref={box} className="overflow-x-auto overscroll-x-contain">
        <svg
          role="group"
          aria-label="System architecture. Use the arrow keys to move between components and Enter to inspect one."
          viewBox={`0 0 ${g.w} ${g.h}`}
          width="100%"
          style={{ maxWidth: compact ? g.w * 1.05 : g.w * 1.15, minWidth: Math.min(g.w, compact ? 240 : 300) }}
          className="mx-auto block h-auto font-mono"
          data-orientation={orientation}
        >
          <defs>
            {[
              ["m", "var(--color-fg-muted)"],
              ["a", accent],
              ["r", "var(--color-term-yellow)"],
            ].map(([k, c]) => (
              <marker key={k} id={`${k}-${uid}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                <path d="M0,0 L8,4 L0,8 z" fill={c} />
              </marker>
            ))}
          </defs>

          {diagram.groups?.map((grp) => {
            const members = diagram.nodes.filter((n) => n.group === grp.id).map((n) => g.pos.get(n.id)!);
            if (!members.length) return null;
            const x0 = Math.min(...members.map((p) => p.x)) - g.geo.nodeW / 2 - 8;
            const x1 = Math.max(...members.map((p) => p.x)) + g.geo.nodeW / 2 + 8;
            const y0 = Math.min(...members.map((p) => p.y)) - g.geo.nodeH / 2 - 8;
            const y1 = Math.max(...members.map((p) => p.y)) + g.geo.nodeH / 2 + 20;
            return (
              <g key={grp.id} aria-hidden>
                <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} rx={4} fill="none" strokeDasharray="3 4" stroke="var(--color-term-green)" strokeOpacity={0.35} />
                <text x={x0 + 8} y={y1 - 7} fontSize={9.5} fill="var(--color-term-green)" fillOpacity={0.75}>
                  {grp.label}
                </text>
              </g>
            );
          })}

          {diagram.edges.map((e, i) => {
            const a = g.pos.get(e.from);
            const b = g.pos.get(e.to);
            if (!a || !b) return null;
            const p = edgePath(a, b, g, horizontal);
            const active = !!sel && (e.from === sel.id || e.to === sel.id);
            const flagged = !!e.review;
            const stroke = flagged ? "var(--color-term-yellow)" : active ? accent : "var(--color-fg-muted)";
            const label = e.label ? (flagged ? `⚑ ${e.label}` : e.label) : flagged ? "⚑" : "";
            return (
              <g key={i} aria-hidden data-edge={`${e.from}>${e.to}`} data-edge-review={flagged ? "" : undefined} opacity={sel && !active ? 0.35 : 1}>
                <path
                  d={p.d}
                  fill="none"
                  stroke={stroke}
                  strokeOpacity={active || flagged ? 1 : 0.7}
                  strokeWidth={active ? 1.6 : 1}
                  strokeDasharray={flagged ? "4 3" : undefined}
                  markerEnd={`url(#${flagged ? "r" : active ? "a" : "m"}-${uid})`}
                />
                {label ? (
                  <g>
                    <rect
                      x={p.label.anchor === "middle" ? p.label.x - (label.length * 5.7) / 2 - 3 : p.label.x - 3}
                      y={p.label.y - 10}
                      width={label.length * 5.7 + 6}
                      height={13}
                      fill="var(--color-bg)"
                    />
                    <text x={p.label.x} y={p.label.y} textAnchor={p.label.anchor} fontSize={9.5} fill={active ? accent : flagged ? "var(--color-term-yellow)" : "var(--color-fg-muted)"}>
                      {label}
                    </text>
                  </g>
                ) : null}
              </g>
            );
          })}

          {diagram.nodes.map((n, i) => {
            const p = g.pos.get(n.id)!;
            const c = nodeColor(n);
            const isSel = selected === n.id;
            const dim = !!sel && !near.has(n.id);
            const x = p.x - g.geo.nodeW / 2;
            const y = p.y - g.geo.nodeH / 2;
            return (
              <g
                key={n.id}
                ref={(el) => {
                  if (el) nodeRefs.current.set(n.id, el);
                  else nodeRefs.current.delete(n.id);
                }}
                role="button"
                tabIndex={focusId === n.id ? 0 : -1}
                aria-pressed={isSel}
                aria-label={[n.label, n.detail].filter(Boolean).join(", ")}
                data-node={n.id}
                onClick={() => {
                  setFocusId(n.id);
                  onSelect(isSel ? null : n.id);
                }}
                onKeyDown={(e) => onKey(e, n, i)}
                onFocus={() => setFocusId(n.id)}
                className={cn("arch-node group/node cursor-pointer", isSel && "is-selected")}
                style={{ "--c": c, opacity: dim ? 0.45 : 1 } as CSSProperties}
              >
                <title>{[n.label, n.detail].filter(Boolean).join(" — ")}</title>
                <rect
                  x={x}
                  y={y}
                  width={g.geo.nodeW}
                  height={g.geo.nodeH}
                  rx={3}
                  fill={isSel ? `color-mix(in srgb, ${c} 13%, var(--color-bg))` : "var(--color-bg-secondary)"}
                  stroke={c}
                  strokeOpacity={isSel ? 1 : 0.7}
                  strokeWidth={isSel ? 1.8 : 1}
                  className="group-hover/node:[stroke-opacity:1]"
                />
                <text x={p.x} y={p.y + (n.detail ? -3 : 4)} textAnchor="middle" fontSize={fs.label} fontWeight={600} fill={isSel ? c : "var(--color-fg)"}>
                  {fit(n.label, g.geo.nodeW - 12, fs.char)}
                </text>
                {n.detail ? (
                  <text x={p.x} y={p.y + 12.5} textAnchor="middle" fontSize={fs.detail} fill="var(--color-fg-secondary)">
                    {fit(n.detail, g.geo.nodeW - 10, fs.dchar)}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
      </div>

      {/* The same information as text, in data order. */}
      <ol className="sr-only">
        {diagram.edges.map((e, i) => (
          <li key={i}>
            {name(e.from)} to {name(e.to)}
            {e.label ? `, ${e.label}` : ""}
          </li>
        ))}
      </ol>
    </figure>
  );
}

/** Colour key for the kinds a diagram uses. */
export function DiagramLegend({ diagram }: { diagram: Diagram }) {
  const kinds = [...new Set(diagram.nodes.map((n) => n.kind).filter((k): k is DiagramNodeKind => !!k))];
  if (kinds.length < 2) return null;
  return (
    <ul aria-hidden className="flex flex-wrap gap-x-4 gap-y-1 text-[10.5px] text-fg-muted">
      {kinds.map((k) => (
        <li key={k} className="flex items-center gap-1.5">
          <span className="inline-block h-2 w-3 rounded-[1px] border" style={{ borderColor: COLOR[KIND[k].accent] }} />
          {KIND[k].label}
        </li>
      ))}
    </ul>
  );
}

/**
 * The component inspector: what the selected component does, what it is
 * built with, what goes in and out, its configuration and implementation
 * notes. Only what the project data states.
 */
export function ComponentInspector({
  diagram: source,
  nodeId,
  review,
  onClose,
  compact = false,
  className,
}: {
  diagram: Diagram;
  nodeId: string | null;
  review: boolean;
  onClose: () => void;
  /** Inspect the overview's collapsed diagram. */
  compact?: boolean;
  className?: string;
}) {
  const full = compact ? collapseGroups(source) : source;
  const diagram = review ? full : publicDiagram(full);
  const n = nodeId ? diagram.nodes.find((x) => x.id === nodeId) : undefined;
  const c = nodeColor(n);
  const name = (id: string) => diagram.nodes.find((x) => x.id === id)?.label ?? id;
  const links = n ? connectionsOf(diagram, n.id) : null;
  const group = n?.group ? diagram.groups?.find((x) => x.id === n.group)?.label : undefined;

  return (
    <section
      aria-label="Component inspector"
      aria-live="polite"
      data-inspector={n ? n.id : ""}
      className={cn("flex min-w-0 flex-col rounded-[5px] border bg-bg/60", className)}
      style={{ borderColor: n ? `color-mix(in srgb, ${c} 45%, transparent)` : "var(--color-line)" }}
    >
      <header className="flex h-8 shrink-0 items-center gap-2 border-b border-line/70 px-3 text-[11.5px] text-fg/85">
        <OsIcon name="chip" size={14} className="text-term-green" />
        <span className="flex-1">Component Inspector</span>
        {n ? (
          <button type="button" onClick={onClose} aria-label="Close inspector" data-inspector-close="" className="grid h-6 w-6 place-items-center text-fg/60 hover:text-fg">
            <OsIcon name="close" size={12} />
          </button>
        ) : null}
      </header>
      {n ? (
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3 text-[11.5px] leading-[17px]">
          <div>
            <p className="text-[16px] font-semibold leading-tight" style={{ color: c }}>
              {n.label}
            </p>
            {n.detail ? <p className="mt-0.5 text-fg/65">{n.detail}</p> : null}
            <p className="mt-1 text-[10.5px] text-fg-muted">
              {KIND[n.kind ?? "stage"].label}
              {group ? ` · runs on ${group}` : ""}
            </p>
          </div>
          {n.description ? <p className="border-t border-line/60 pt-2.5 text-fg/85">{n.description}</p> : null}
          {n.tech?.length || links?.from.length || links?.to.length ? (
            <dl className="grid grid-cols-[4.25rem_minmax(0,1fr)] gap-x-2 gap-y-1.5 border-t border-line/60 pt-2.5">
              {n.tech?.length ? <Row k="Tech" color={c}>{n.tech.join(" · ")}</Row> : null}
              {links?.from.length ? (
                <Row k="Inputs" color={c}>
                  {links.from.map((e) => (
                    <span key={e.from} className="block">
                      ← {name(e.from)}
                      {e.label ? <span className="text-fg/55"> · {e.label}</span> : null}
                      {e.review ? <span className="text-term-yellow"> ⚑</span> : null}
                    </span>
                  ))}
                </Row>
              ) : null}
              {links?.to.length ? (
                <Row k="Outputs" color={c}>
                  {links.to.map((e) => (
                    <span key={e.to} className="block">
                      → {name(e.to)}
                      {e.label ? <span className="text-fg/55"> · {e.label}</span> : null}
                      {e.review ? <span className="text-term-yellow"> ⚑</span> : null}
                    </span>
                  ))}
                </Row>
              ) : null}
            </dl>
          ) : null}
          {n.config?.length ? (
            <div className="border-t border-line/60 pt-2.5">
              <p className="mb-1 text-[11px]" style={{ color: c }}>
                Configuration
              </p>
              <dl className="grid grid-cols-[minmax(0,6.5rem)_minmax(0,1fr)] gap-x-2 gap-y-1">
                {n.config.map((s) => (
                  <div key={s.label} className="contents">
                    <dt className="text-fg/55">{s.label}</dt>
                    <dd className="text-fg/85">{s.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}
          {n.details?.length ? (
            <div className="border-t border-line/60 pt-2.5">
              <p className="mb-1 text-[11px]" style={{ color: c }}>
                Implementation
              </p>
              <ul className="space-y-1">
                {n.details.map((d) => (
                  <li key={d} className="flex gap-2 text-fg/80">
                    <span aria-hidden className="mt-[6px] h-[5px] w-[5px] shrink-0" style={{ background: c }} />
                    {d}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : (
        <p className="px-3 py-4 text-[11.5px] leading-[18px] text-fg-muted">Select a component in the diagram to inspect its role, inputs, outputs and configuration.</p>
      )}
    </section>
  );
}

function Row({ k, color, children }: { k: string; color: string; children: React.ReactNode }) {
  return (
    <>
      <dt style={{ color }}>{k}</dt>
      <dd className="min-w-0 text-fg/85">{children}</dd>
    </>
  );
}
