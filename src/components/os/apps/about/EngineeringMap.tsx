"use client";

import { useLayoutEffect, useRef, useState } from "react";

import {
  CENTER_BOX,
  MAP_BOX,
  SLOT_BOX,
  centerNode,
  connector,
  disciplines,
  nextDiscipline,
  type Discipline,
  type DisciplineId,
  type NodeBox,
} from "@/data/engineering";
import { cn } from "@/lib/utils";

import { OsIcon } from "../../icons";

/**
 * ~/about/engineering.map — Computer Engineering at the centre, six
 * disciplines around it. Real buttons (one Tab stop; arrow keys walk the
 * ring, Home/End jump, Enter/Space open), connectors drawn in SVG from the
 * measured box so nodes keep their size while the ring scales.
 *
 * Narrow containers get the same six disciplines as a list.
 */

const ACCENT_VAR = {
  green: "var(--color-term-green)",
  cyan: "var(--color-term-cyan)",
  purple: "var(--color-term-purple)",
  yellow: "var(--color-term-yellow)",
  neutral: "var(--color-fg-secondary)",
} as const;

type Open = (d: Discipline, el: HTMLElement) => void;

export function EngineeringMap({ selected, onOpen }: { selected?: DisciplineId; onOpen: Open }) {
  return (
    <div className="@container h-full">
      <div className="hidden h-full @[23rem]:block">
        <RadialMap selected={selected} onOpen={onOpen} />
      </div>
      <div className="@[23rem]:hidden">
        <MapList selected={selected} onOpen={onOpen} />
      </div>
    </div>
  );
}

function scaled(box: NodeBox, W: number, H: number): NodeBox {
  return { cx: (box.cx / MAP_BOX.w) * W, cy: (box.cy / MAP_BOX.h) * H, w: box.w, h: box.h };
}

function RadialMap({ selected, onOpen }: { selected?: DisciplineId; onOpen: Open }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ W: number; H: number } | null>(null);
  const [hover, setHover] = useState<DisciplineId | null>(null);
  const [current, setCurrent] = useState<DisciplineId>(selected ?? "infrastructure");
  const buttons = useRef(new Map<DisciplineId, HTMLButtonElement>());

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize((s) => (s && s.W === r.width && s.H === r.height ? s : { W: r.width, H: r.height }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const W = size?.W ?? MAP_BOX.w;
  const H = size?.H ?? MAP_BOX.h;
  const center = scaled(CENTER_BOX, W, H);
  const tabStop = selected ?? current;

  const move = (id: DisciplineId) => {
    setCurrent(id);
    buttons.current.get(id)?.focus();
  };

  const onKey = (d: Discipline) => (e: React.KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    let next: DisciplineId | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = nextDiscipline(d.id, 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = nextDiscipline(d.id, -1);
    else if (e.key === "Home") next = "infrastructure";
    else if (e.key === "End") next = "hardware";
    if (!next) return;
    e.preventDefault();
    e.stopPropagation();
    move(next);
  };

  return (
    <div className="flex h-full items-center justify-center px-3 py-2">
      <div
        ref={boxRef}
        role="group"
        aria-label="Engineering map: Computer Engineering and six disciplines. Arrow keys move between disciplines; Enter opens one."
        className="relative h-full max-h-[300px] min-h-[236px] w-full max-w-[440px]"
      >
        <svg aria-hidden className="pointer-events-none absolute inset-0 overflow-visible" width={W} height={H}>
          {disciplines.map((d) => {
            const c = connector(center, scaled(SLOT_BOX[d.slot], W, H));
            const lit = hover === d.id || selected === d.id;
            return (
              <line
                key={d.id}
                {...c}
                stroke={lit ? ACCENT_VAR[d.accent] : "color-mix(in srgb, var(--color-term-green) 55%, var(--color-line))"}
                strokeWidth={lit ? 1.4 : 1.1}
                className="transition-[stroke] duration-150"
              />
            );
          })}
        </svg>

        <NodeFrame box={center} accent="green" className="cursor-default">
          <span className="text-term-green">
            {centerNode.lines.map((l) => (
              <span key={l} className="block">
                {l}
              </span>
            ))}
          </span>
        </NodeFrame>

        {disciplines.map((d) => {
          const box = scaled(SLOT_BOX[d.slot], W, H);
          const isSelected = selected === d.id;
          return (
            <NodeFrame key={d.id} box={box} accent={d.accent} selected={isSelected} hovered={hover === d.id}>
              <button
                ref={(el) => {
                  if (el) buttons.current.set(d.id, el);
                  else buttons.current.delete(d.id);
                }}
                type="button"
                tabIndex={tabStop === d.id ? 0 : -1}
                aria-pressed={isSelected}
                aria-label={`${d.name}: open details`}
                data-discipline={d.id}
                onClick={(e) => {
                  setCurrent(d.id);
                  onOpen(d, e.currentTarget);
                }}
                onKeyDown={onKey(d)}
                onPointerEnter={() => setHover(d.id)}
                onPointerLeave={() => setHover((h) => (h === d.id ? null : h))}
                onFocus={() => setHover(d.id)}
                onBlur={() => setHover((h) => (h === d.id ? null : h))}
                className="absolute inset-0 outline-none"
              >
                <span aria-hidden style={{ color: ACCENT_VAR[d.accent] }}>
                  {d.lines.map((l) => (
                    <span key={l} className="block">
                      {l}
                    </span>
                  ))}
                </span>
              </button>
            </NodeFrame>
          );
        })}
      </div>
    </div>
  );
}

/** A chamfered node: an accent frame (outer clip) around a dark face (inner clip). */
function NodeFrame({
  box,
  accent,
  selected,
  hovered,
  className,
  children,
}: {
  box: NodeBox;
  accent: keyof typeof ACCENT_VAR;
  selected?: boolean;
  hovered?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn("map-node absolute", selected && "is-selected", hovered && "is-hovered", className)}
      style={
        {
          left: box.cx - box.w / 2,
          top: box.cy - box.h / 2,
          width: box.w,
          height: box.h,
          "--acc": ACCENT_VAR[accent],
        } as React.CSSProperties
      }
    >
      <div className="map-node-frame">
        <div className="map-node-face text-center text-[11.5px] font-semibold leading-[15px]">{children}</div>
      </div>
    </div>
  );
}

function MapList({ selected, onOpen }: { selected?: DisciplineId; onOpen: Open }) {
  return (
    <ul className="divide-y divide-term-green/10 px-1 py-1" aria-label="Engineering disciplines">
      {disciplines.map((d) => (
        <li key={d.id}>
          <button
            type="button"
            data-discipline={d.id}
            aria-pressed={selected === d.id}
            onClick={(e) => onOpen(d, e.currentTarget)}
            className="flex min-h-11 w-full items-center gap-3 px-2.5 text-left text-[12.5px] transition-colors hover:bg-white/[0.03]"
            style={{ color: ACCENT_VAR[d.accent] }}
          >
            <OsIcon name={d.icon} size={16} strokeWidth={1.4} className="shrink-0" />
            <span className="flex-1">{d.name}</span>
            <OsIcon name="chevron" size={14} className="shrink-0 text-fg-muted" />
          </button>
        </li>
      ))}
    </ul>
  );
}
