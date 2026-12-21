"use client";

import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";

import { cn } from "@/lib/utils";
import { edgePath, neighbours, treeLayout, YGG_EDGES, type AsgardModuleId, type TreeNodeId } from "@/os/asgard-model";

import { OsIcon } from "../../icons";
import { colorOf, moduleById, useAsgard } from "./asgard-ui";
import { AsgardEmblem, ModuleIcon } from "./ModuleIcon";

/**
 * YGGDRASIL — the conceptual architecture of ASGARD as a branching tree of
 * schematic nodes. The root is ASGARD; each branch is a dependency
 * (compute feeds monitoring, storage feeds recovery…). Selecting a node
 * opens its inspector; hovering highlights its neighbours; signals travel
 * along the branches. A model of relationships, not a real network.
 */

const ROOT_COLOR = "#39E88B";
const colorFor = (id: TreeNodeId) => (id === "asgard" ? ROOT_COLOR : colorOf(id));
const nameFor = (id: TreeNodeId) => (id === "asgard" ? "ASGARD" : moduleById(id).name);

export function Yggdrasil({ variant }: { variant: "panel" | "full" }) {
  const { go, live } = useAsgard();
  const box = useRef<HTMLDivElement>(null);
  const [portrait, setPortrait] = useState(false);
  const [selected, setSelected] = useState<TreeNodeId>(variant === "full" ? "thor" : "asgard");
  const [hover, setHover] = useState<TreeNodeId | null>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setPortrait(e.contentRect.width < 600));
    ro.observe(el);
    return () => ro.disconnect();
  }, [variant]);

  const L = useMemo(() => treeLayout(portrait), [portrait]);
  const edges = useMemo(() => YGG_EDGES.map((e, i) => ({ ...e, i, ...edgePath(L, e) })), [L]);
  const focus = hover ?? selected;
  const linked = useMemo(() => {
    const n = neighbours(focus);
    return new Set<TreeNodeId>([focus, ...n.upstream.map((x) => x.id), ...n.downstream.map((x) => x.id)]);
  }, [focus]);

  const nodeIds = Object.keys(L.nodes) as TreeNodeId[];

  return (
    <div ref={box} className={cn("grid gap-4", !portrait && "grid-cols-[minmax(0,1fr)_17rem]")} data-yggdrasil={variant}>
      <div className="relative">
        <svg
          viewBox={`0 0 ${L.w} ${L.h}`}
          className={cn("w-full overflow-visible", !live && "asg-paused")}
          role="group"
          aria-label="YGGDRASIL: conceptual dependencies between the ASGARD modules"
          fill="none"
        >
          {/* branches */}
          {edges.map((e) => {
            const on = linked.has(e.from) && linked.has(e.to) && (e.from === focus || e.to === focus);
            const c = colorFor(e.from === focus ? e.to : e.from);
            return (
              <g key={e.i} data-edge={`${e.from}-${e.to}`} data-on={on ? "" : undefined}>
                <path d={e.d} stroke={on ? c : "var(--color-line-strong)"} strokeWidth={on ? 1.6 : 1.2} className="transition-[stroke] duration-200" />
                <path
                  d={e.d}
                  stroke={c}
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  className="asg-signal"
                  style={{ "--len": `${e.length}px`, "--delay": `${(e.i * 0.83) % 7}s`, opacity: on ? 1 : 0.45 } as CSSProperties}
                />
              </g>
            );
          })}

          {/* nodes */}
          {nodeIds.map((id) => {
            const p = L.nodes[id];
            const c = colorFor(id);
            const dim = !linked.has(id);
            const isSel = selected === id;
            if (id === "asgard") {
              return (
                <g
                  key={id}
                  transform={`translate(${p.x} ${p.y})`}
                  className="asg-node cursor-pointer"
                  data-node={id}
                  data-selected={isSel ? "" : undefined}
                  tabIndex={0}
                  role="button"
                  aria-pressed={isSel}
                  aria-label="ASGARD root"
                  onClick={() => setSelected(id)}
                  onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setSelected(id))}
                  onMouseEnter={() => setHover(id)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(id)}
                  onBlur={() => setHover(null)}
                >
                  <path d="M0 -18L16 -9V9L0 18L-16 9V-9Z" fill="var(--color-bg)" stroke={c} strokeWidth={isSel ? 2 : 1.4} />
                  <circle r={4} fill={c} />
                  {!portrait ? (
                    <text x={26} y={4} fill="var(--color-fg)" fontSize={13} fontWeight={700} letterSpacing="0.12em">
                      ASGARD
                    </text>
                  ) : null}
                </g>
              );
            }
            const m = moduleById(id);
            const { w, h } = L.box;
            return (
              <g
                key={id}
                transform={`translate(${p.x} ${p.y})`}
                className="asg-node cursor-pointer"
                style={{ opacity: dim ? 0.62 : 1 }}
                data-node={id}
                data-selected={isSel ? "" : undefined}
                tabIndex={0}
                role="button"
                aria-pressed={isSel}
                aria-label={`${m.name}, ${m.subtitle}`}
                onClick={() => setSelected(id)}
                onDoubleClick={() => go({ module: id })}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setSelected(id))}
                onMouseEnter={() => setHover(id)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(id)}
                onBlur={() => setHover(null)}
              >
                <rect x={-w} y={-h} width={w * 2} height={h * 2} fill="var(--color-bg)" stroke={c} strokeOpacity={isSel ? 1 : 0.7} strokeWidth={isSel ? 2 : 1.1} />
                {isSel ? <rect x={-w - 4} y={-h - 4} width={w * 2 + 8} height={h * 2 + 8} stroke={c} strokeOpacity={0.35} strokeDasharray="3 4" /> : null}
                <g transform={`translate(${-w + 7} ${portrait ? -9 : -10})`} style={{ color: c }}>
                  <ModuleIcon id={id} size={portrait ? 18 : 20} />
                </g>
                <text x={-w + (portrait ? 30 : 33)} y={portrait ? 4 : -2} fill="var(--color-fg)" fontSize={portrait ? 10.5 : 12.5} fontWeight={700} letterSpacing="0.06em">
                  {m.name}
                </text>
                {!portrait ? (
                  <text x={-w + 33} y={12} fill="var(--color-fg-secondary)" fontSize={9}>
                    {m.subtitle.length > 21 ? `${m.subtitle.split(" & ")[0]}…` : m.subtitle}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
        <p className="mt-1 text-[10.5px] text-fg-muted">Conceptual relationships between modules · not a real network</p>
      </div>

      <Inspector id={selected} onSelect={setSelected} onOpen={(id) => go({ module: id })} />
    </div>
  );
}

function Inspector({ id, onSelect, onOpen }: { id: TreeNodeId; onSelect: (id: TreeNodeId) => void; onOpen: (id: AsgardModuleId) => void }) {
  const n = neighbours(id);
  const c = colorFor(id);
  const isRoot = id === "asgard";
  const m = isRoot ? null : moduleById(id);
  const row = (x: { id: TreeNodeId; label: string }, dir: "in" | "out") => (
    <li key={`${dir}${x.id}`}>
      <button
        type="button"
        onClick={() => onSelect(x.id)}
        className="flex w-full items-center gap-2 px-1.5 py-1 text-left text-[11.5px] hover:bg-elevated focus-visible:outline-1 focus-visible:outline-dashed"
        style={{ outlineColor: colorFor(x.id) }}
      >
        <span className="w-3 text-fg-muted">{dir === "in" ? "←" : "→"}</span>
        <span className="w-[5.5rem] shrink-0 font-semibold" style={{ color: colorFor(x.id) }}>
          {nameFor(x.id)}
        </span>
        <span className="truncate text-fg-secondary">{x.label}</span>
      </button>
    </li>
  );
  return (
    <aside className="border border-line bg-panel/60 p-3.5" aria-live="polite" data-inspector={id}>
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center border" style={{ borderColor: c, color: c }}>
          {isRoot ? <AsgardEmblem size={26} /> : <ModuleIcon id={id as AsgardModuleId} size={24} />}
        </span>
        <div className="min-w-0">
          <p className="text-[14px] font-bold tracking-[0.08em]">{nameFor(id)}</p>
          <p className="truncate text-[11px] text-fg-secondary">{isRoot ? "Infrastructure Engineering Laboratory" : m!.subtitle}</p>
        </div>
      </div>
      <p className="mt-3 text-[11.5px] leading-[17px] text-fg/85">{isRoot ? "The root: every module grows from the three foundations, network, compute and storage." : m!.role}</p>
      {n.upstream.length ? (
        <>
          <p className="mt-3 text-[10px] uppercase tracking-[0.14em] text-fg-muted">Depends on</p>
          <ul className="mt-1">{n.upstream.map((x) => row(x, "in"))}</ul>
        </>
      ) : null}
      {n.downstream.length ? (
        <>
          <p className="mt-3 text-[10px] uppercase tracking-[0.14em] text-fg-muted">Feeds</p>
          <ul className="mt-1">{n.downstream.map((x) => row(x, "out"))}</ul>
        </>
      ) : null}
      {m ? (
        <button
          type="button"
          onClick={() => onOpen(m.id)}
          className="mt-4 flex h-8 w-full items-center justify-center gap-2 border text-[11.5px] font-semibold focus-visible:outline-2 focus-visible:outline-dashed focus-visible:outline-offset-2"
          style={{ borderColor: c, color: c, background: `color-mix(in srgb, ${c} 10%, transparent)`, outlineColor: c }}
          data-open-module={m.id}
        >
          Open {m.name}
          <OsIcon name="arrow" size={13} strokeWidth={2} />
        </button>
      ) : null}
    </aside>
  );
}
