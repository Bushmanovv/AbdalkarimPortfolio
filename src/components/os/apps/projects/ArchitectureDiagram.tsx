"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { cn } from "@/lib/utils";
import { connectionsOf, layoutDiagram, type DiagramLayout } from "@/os/project-model";
import type { ArchitectureDiagram as Diagram, DiagramNode, DiagramNodeKind } from "@/types";

/**
 * A data-driven system diagram in plain SVG (no library).
 *
 *  - Nodes sit on a grid from `layoutDiagram`; edges are straight or
 *    one-elbow arrows with optional labels; groups are dashed frames.
 *  - Horizontal when the window is wide enough, vertical otherwise (or when
 *    the data asks for vertical). Measured from the container, so it follows
 *    the window, not the screen.
 *  - Nodes are buttons: click, or Tab into the diagram and use the arrow
 *    keys, Enter / Space to select, Escape to clear. The panel below explains
 *    the selected component and lists its connections.
 *  - The sequence is also given as an ordered list for screen readers.
 */

// Full class names (Tailwind only generates classes it finds written out).
const KIND: Record<DiagramNodeKind, { label: string; stroke: string; border: string; text: string }> = {
  hardware: { label: "Hardware", stroke: "stroke-term-yellow/70", border: "border-term-yellow/70", text: "text-term-yellow" },
  software: { label: "Software", stroke: "stroke-term-cyan/70", border: "border-term-cyan/70", text: "text-term-cyan" },
  service: { label: "Service", stroke: "stroke-term-purple/70", border: "border-term-purple/70", text: "text-term-purple" },
  stage: { label: "Processing stage", stroke: "stroke-term-green/60", border: "border-term-green/60", text: "text-term-green" },
  data: { label: "Data", stroke: "stroke-fg-muted", border: "border-fg-muted", text: "text-fg-secondary" },
  user: { label: "Person or device", stroke: "stroke-fg-muted", border: "border-fg-muted", text: "text-fg-secondary" },
};

const GEO = {
  horizontal: { cellW: 178, cellH: 110, nodeW: 152, nodeH: 54 },
  vertical: { cellW: 196, cellH: 86, nodeW: 176, nodeH: 52 },
} as const;
const PAD = 22;
const CHAR = 6.4; // ≈ width of one 10.5px monospace character

const fit = (text: string, width: number) => {
  const max = Math.max(4, Math.floor(width / CHAR));
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

interface Geometry {
  w: number;
  h: number;
  pos: Map<string, { x: number; y: number }>;
  geo: (typeof GEO)[keyof typeof GEO];
}

function geometry(layout: DiagramLayout, orientation: "horizontal" | "vertical", grouped: boolean): Geometry {
  const geo = GEO[orientation];
  const top = PAD;
  const pos = new Map(
    layout.nodes.map((n) => [n.id, { x: PAD + n.col * geo.cellW + geo.cellW / 2, y: top + n.row * geo.cellH + geo.cellH / 2 }]),
  );
  // Group labels sit under their frame: room for one more line at the bottom.
  return { w: PAD * 2 + layout.cols * geo.cellW, h: top + PAD + layout.rows * geo.cellH + (grouped ? 16 : 0), pos, geo };
}

interface Label {
  x: number;
  y: number;
  anchor: "middle" | "start";
}

/**
 * Edge path between two node centres, plus where its label goes: above a
 * horizontal run, beside a vertical one (never across a node), at the elbow
 * of a bent one.
 */
function edgePath(a: { x: number; y: number }, b: { x: number; y: number }, g: Geometry, horizontal: boolean): { d: string; label: Label } {
  const { nodeW: nw, nodeH: nh } = g.geo;
  if (a.y === b.y) {
    const dir = Math.sign(b.x - a.x) || 1;
    const sx = a.x + (dir * nw) / 2;
    const ex = b.x - dir * (nw / 2 + 2);
    return { d: `M${sx},${a.y} L${ex},${b.y}`, label: { x: (sx + ex) / 2, y: a.y - nh / 2 - 7, anchor: "middle" } };
  }
  if (a.x === b.x) {
    const dir = Math.sign(b.y - a.y) || 1;
    const sy = a.y + (dir * nh) / 2;
    const ey = b.y - dir * (nh / 2 + 2);
    return { d: `M${a.x},${sy} L${b.x},${ey}`, label: { x: a.x + 8, y: (sy + ey) / 2 + 3, anchor: "start" } };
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
  return { d: `M${a.x},${sy} L${a.x},${my} L${b.x},${my} L${b.x},${ey}`, label: { x: (a.x + b.x) / 2, y: my - 5, anchor: "middle" } };
}

export function ArchitectureDiagram({ diagram, className }: { diagram: Diagram; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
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

  const horizontalLayout = useMemo(() => layoutDiagram(diagram, "horizontal"), [diagram]);
  const naturalW = PAD * 2 + horizontalLayout.cols * GEO.horizontal.cellW;
  // Horizontal only if it fits without shrinking text below ~85 %.
  const orientation = diagram.layout === "vertical" || (width > 0 && width < naturalW * 0.85) ? "vertical" : "horizontal";
  const horizontal = orientation === "horizontal";
  const layout = useMemo(() => (horizontal ? horizontalLayout : layoutDiagram(diagram, "vertical")), [diagram, horizontal, horizontalLayout]);
  const g = geometry(layout, orientation, !!diagram.groups?.length);
  const byId = new Map(diagram.nodes.map((n) => [n.id, n]));
  const sel = selected ? byId.get(selected) : undefined;
  const kinds = [...new Set(diagram.nodes.map((n) => n.kind).filter((k): k is DiagramNodeKind => !!k))];

  const focusNode = (id: string) => {
    setFocusId(id);
    nodeRefs.current.get(id)?.focus();
  };

  const onKey = (e: KeyboardEvent, n: DiagramNode, i: number) => {
    // Alt / Ctrl / Cmd combinations belong to the desktop (window snapping…).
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
      setSelected((s) => (s === n.id ? null : n.id));
    } else if (e.key === "Escape" && selected) {
      e.preventDefault();
      setSelected(null);
    }
  };

  const links = sel ? connectionsOf(diagram, sel.id) : null;
  const name = (id: string) => byId.get(id)?.label ?? id;

  return (
    <figure className={cn("min-w-0", className)} data-diagram="">
      <div ref={box} className="overflow-x-auto overscroll-x-contain border border-line/50 bg-bg-secondary/60">
        <svg
          role="group"
          aria-label="System architecture. Use the arrow keys to move between components and Enter to read about one."
          viewBox={`0 0 ${g.w} ${g.h}`}
          width="100%"
          style={{ maxWidth: g.w, minWidth: Math.min(g.w, 300) }}
          className="mx-auto block h-auto font-mono"
          data-orientation={orientation}
        >
          <defs>
            <marker id={`arrow-${uid}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L8,4 L0,8 z" className="fill-fg-muted" />
            </marker>
          </defs>

          {diagram.groups?.map((grp) => {
            const members = diagram.nodes.filter((n) => n.group === grp.id).map((n) => g.pos.get(n.id)!);
            if (!members.length) return null;
            const x0 = Math.min(...members.map((p) => p.x)) - g.geo.nodeW / 2 - 9;
            const x1 = Math.max(...members.map((p) => p.x)) + g.geo.nodeW / 2 + 9;
            const y0 = Math.min(...members.map((p) => p.y)) - g.geo.nodeH / 2 - 9;
            const y1 = Math.max(...members.map((p) => p.y)) + g.geo.nodeH / 2 + 24;
            return (
              <g key={grp.id} aria-hidden>
                <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill="none" strokeDasharray="3 4" className="stroke-line-strong" />
                <text x={x0 + 8} y={y1 - 8} className="fill-fg-muted text-[10px]">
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
            return (
              <g key={i} aria-hidden>
                <path
                  d={p.d}
                  fill="none"
                  markerEnd={`url(#arrow-${uid})`}
                  className={cn("transition-[stroke] duration-200 motion-reduce:transition-none", active ? "stroke-term-green" : "stroke-fg-muted/60")}
                  strokeWidth={active ? 1.5 : 1}
                />
                {e.label ? (
                  <g>
                    <rect
                      x={p.label.anchor === "middle" ? p.label.x - (e.label.length * 5.7) / 2 - 3 : p.label.x - 3}
                      y={p.label.y - 10}
                      width={e.label.length * 5.7 + 6}
                      height={14}
                      className="fill-bg-secondary"
                    />
                    <text x={p.label.x} y={p.label.y} textAnchor={p.label.anchor} className={cn("text-[9.5px]", active ? "fill-term-green" : "fill-fg-muted")}>
                      {e.label}
                    </text>
                  </g>
                ) : null}
              </g>
            );
          })}

          {diagram.nodes.map((n, i) => {
            const p = g.pos.get(n.id)!;
            const k = KIND[n.kind ?? "stage"];
            const isSel = selected === n.id;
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
                  setSelected((s) => (s === n.id ? null : n.id));
                }}
                onKeyDown={(e) => onKey(e, n, i)}
                onFocus={() => setFocusId(n.id)}
                className="group/node cursor-pointer outline-none"
              >
                <title>{[n.label, n.detail].filter(Boolean).join(" — ")}</title>
                <rect
                  x={x}
                  y={y}
                  width={g.geo.nodeW}
                  height={g.geo.nodeH}
                  className={cn(
                    "transition-[fill,stroke] duration-200 motion-reduce:transition-none",
                    isSel ? "fill-term-green/[0.12] stroke-term-green" : cn("fill-panel group-hover/node:fill-elevated", k.stroke),
                    "group-focus-visible/node:stroke-term-green",
                  )}
                  strokeWidth={isSel ? 1.5 : 1}
                />
                <text x={x + 10} y={y + (n.detail ? 22 : 31)} className={cn("text-[11px]", isSel ? "fill-term-green" : "fill-fg")}>
                  {fit(n.label, g.geo.nodeW - 18)}
                </text>
                {n.detail ? (
                  <text x={x + 10} y={y + 39} className="fill-fg-muted text-[9.5px]">
                    {fit(n.detail, g.geo.nodeW - 14)}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Information panel */}
      <div aria-live="polite" className="mt-3 min-h-[4.5rem] border-l border-line-strong pl-4" data-diagram-panel="">
        {sel ? (
          <div className="space-y-1.5">
            <p className="font-mono text-[11px] text-fg-muted">
              {sel.kind ? <span className={KIND[sel.kind].text}>{KIND[sel.kind].label}</span> : null}
              {sel.group ? <span> · {diagram.groups?.find((x) => x.id === sel.group)?.label}</span> : null}
            </p>
            <p className="font-sans text-[15px] font-semibold text-fg">{sel.label}</p>
            {sel.detail ? <p className="font-mono text-[12px] text-fg-secondary">{sel.detail}</p> : null}
            {sel.description ? <p className="max-w-[40rem] font-sans text-[14px] leading-[1.6] text-fg/75">{sel.description}</p> : null}
            {links && (links.from.length || links.to.length) ? (
              <ul className="font-mono text-[11.5px] text-fg-muted">
                {links.from.map((e, i) => (
                  <li key={`f${i}`}>
                    ← from {name(e.from)}
                    {e.label ? ` · ${e.label}` : ""}
                  </li>
                ))}
                {links.to.map((e, i) => (
                  <li key={`t${i}`}>
                    → to {name(e.to)}
                    {e.label ? ` · ${e.label}` : ""}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : (
          <p className="pt-1 font-mono text-[11.5px] text-fg-muted">Select a component to see what it does and what it connects to.</p>
        )}
      </div>

      {kinds.length > 1 ? (
        <ul aria-hidden className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10.5px] text-fg-muted">
          {kinds.map((k) => (
            <li key={k} className="flex items-center gap-1.5">
              <span className={cn("inline-block h-2 w-3 border", KIND[k].border)} />
              {KIND[k].label}
            </li>
          ))}
        </ul>
      ) : null}

      {diagram.caption ? <figcaption className="mt-2 font-mono text-[11.5px] text-fg-muted">{diagram.caption}</figcaption> : null}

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
