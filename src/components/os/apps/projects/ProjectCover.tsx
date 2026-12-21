"use client";

import { useState } from "react";

import { asset } from "@/lib/site";
import { cn } from "@/lib/utils";
import { accentOf } from "@/os/project-explorer";
import { collapseGroups, coverOf, diagramOf, publicDiagram } from "@/os/project-model";
import type { Accent, Project } from "@/types";

import { ProjectIcon } from "./ProjectIcon";

/**
 * A project's cover.
 *
 *  - With `cover` (or legacy `heroImage`) in the data: the image, cropped
 *    to the frame (`cover.position` moves the crop), loaded lazily.
 *  - Without one, or if the file fails to load: a technical placeholder
 *    drawn from the project's own data — a miniature of its architecture
 *    diagram when it has one, otherwise a terminal listing of its stack.
 *    Nothing in a placeholder is invented.
 *
 * Replacing a placeholder is a data change only:
 *   cover: { src: "/projects/<slug>/cover.webp", alt: "…" }
 */
export function ProjectCover({
  project,
  className,
  eager = false,
}: {
  project: Project;
  className?: string;
  /** Load immediately; cards load lazily. */
  eager?: boolean;
}) {
  const cover = coverOf(project);
  const [failed, setFailed] = useState<string | null>(null);
  const showImage = cover && failed !== cover.src;

  return (
    <div data-cover={showImage ? "image" : "placeholder"} className={cn("relative overflow-hidden bg-bg-secondary", className)}>
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element -- static export: no image optimiser
        <img
          src={asset(cover.src)}
          alt={cover.alt}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          onError={() => setFailed(cover.src)}
          style={{ objectPosition: cover.position }}
          className="h-full w-full object-cover"
        />
      ) : (
        <CoverArt project={project} />
      )}
    </div>
  );
}

const STROKE: Record<Accent, string> = {
  green: "var(--color-term-green)",
  cyan: "var(--color-term-cyan)",
  purple: "var(--color-term-purple)",
  yellow: "var(--color-term-yellow)",
  neutral: "var(--color-fg-muted)",
};

/** Covers draw at card scale. */
const CW = 240;
const CH = 135;

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** The placeholder: schematic or stack listing, in the project's accent. */
function CoverArt({ project: p }: { project: Project }) {
  const color = STROKE[accentOf(p)];
  const diagram = diagramOf(p);
  return (
    <div role="img" aria-label={`${p.name ?? p.shortTitle ?? p.title}: placeholder cover`} className="absolute inset-0" data-cover-art={diagram ? "diagram" : "stack"}>
      <div
        aria-hidden
        className="absolute inset-0 opacity-60"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgb(255 255 255 / 0.035) 1px, transparent 1px), linear-gradient(to bottom, rgb(255 255 255 / 0.035) 1px, transparent 1px)",
          backgroundSize: "16px 16px",
        }}
      />
      <svg aria-hidden viewBox={`0 0 ${CW} ${CH}`} preserveAspectRatio="xMidYMid meet" className="absolute inset-0 h-full w-full font-mono">
        {diagram ? <MiniDiagram project={p} color={color} /> : <StackListing project={p} color={color} />}
      </svg>
    </div>
  );
}

/** The project's main signal chain (groups collapsed, stated links only). */
export function mainChain(project: Project, max = 5): string[] {
  const d = publicDiagram(collapseGroups(diagramOf(project)!));
  const into = new Set(d.edges.map((e) => e.to));
  const start = d.nodes.find((n) => !into.has(n.id) && d.edges.some((e) => e.from === n.id)) ?? d.nodes[0];
  const chain = [start.id];
  while (chain.length < max) {
    const next = d.edges.find((e) => e.from === chain[chain.length - 1] && !chain.includes(e.to));
    if (!next) break;
    chain.push(next.to);
  }
  const ids = chain.length >= 3 ? chain : d.nodes.slice(0, max).map((n) => n.id);
  return ids.map((id) => d.nodes.find((n) => n.id === id)!.label);
}

function MiniDiagram({ project, color }: { project: Project; color: string }) {
  const labels = mainChain(project, 6);
  // Up to three per row; a second row runs back right-to-left (a snake),
  // so the flow stays continuous and the labels stay legible.
  const per = Math.min(3, labels.length);
  const gap = 16;
  const bw = (CW - 28 - gap * (per - 1)) / per;
  const bh = 27;
  const rows = Math.ceil(labels.length / per);
  const rowGap = 22;
  const y0 = (CH - 14 - (rows * bh + (rows - 1) * rowGap)) / 2;
  const chars = Math.max(5, Math.floor((bw - 8) / 5.1));
  const at = (i: number) => {
    const row = Math.floor(i / per);
    const k = i % per;
    const col = row % 2 ? per - 1 - k : k;
    return { x: 14 + col * (bw + gap), y: y0 + row * (bh + rowGap) };
  };
  const arrow = (x: number, y: number, dir: "r" | "l" | "d") =>
    dir === "r" ? `M${x - 3},${y - 2.5} L${x},${y} L${x - 3},${y + 2.5}` : dir === "l" ? `M${x + 3},${y - 2.5} L${x},${y} L${x + 3},${y + 2.5}` : `M${x - 2.5},${y - 3} L${x},${y} L${x + 2.5},${y - 3}`;
  return (
    <g>
      {labels.map((label, i) => {
        const a = at(i);
        let link = null;
        if (i > 0) {
          const b = at(i - 1);
          if (b.y === a.y) {
            const right = a.x > b.x;
            const sx = right ? b.x + bw : b.x;
            const ex = right ? a.x - 1 : a.x + bw + 1;
            link = <path d={`M${sx},${a.y + bh / 2} L${ex},${a.y + bh / 2} ${arrow(ex, a.y + bh / 2, right ? "r" : "l")}`} />;
          } else {
            const x = b.x + bw / 2;
            link = <path d={`M${x},${b.y + bh} L${x},${a.y - 1} ${arrow(x, a.y - 1, "d")}`} />;
          }
        }
        return (
          <g key={i}>
            {link ? (
              <g fill="none" stroke={color} strokeOpacity={0.75} strokeWidth={1}>
                {link}
              </g>
            ) : null}
            <rect x={a.x} y={a.y} width={bw} height={bh} rx={2} fill="var(--color-bg)" stroke={color} strokeOpacity={0.9} strokeWidth={1} />
            <text x={a.x + bw / 2} y={a.y + bh / 2 + 3} textAnchor="middle" fontSize={8.6} fill="var(--color-fg)" fillOpacity={0.92}>
              {clip(label, chars)}
            </text>
          </g>
        );
      })}
      <text x={14} y={CH - 9} fontSize={7.4} fill="var(--color-fg-muted)">
        ~/projects/{clip(project.slug, 30)}
      </text>
    </g>
  );
}

function StackListing({ project, color }: { project: Project; color: string }) {
  const lines = project.technologies.slice(0, 5);
  return (
    <g>
      <text x={14} y={22} fontSize={8.4} fill={color}>
        ~/projects/{clip(project.slug, 18)} $ cat stack
      </text>
      {lines.map((t, i) => (
        <text key={t} x={14} y={42 + i * 15} fontSize={8.8} fill="var(--color-fg)" fillOpacity={0.82}>
          <tspan fill={color}>▸ </tspan>
          {clip(t, 18)}
        </text>
      ))}
      <g transform={`translate(${CW - 74} ${CH / 2 - 28})`} style={{ color }} opacity={0.75}>
        <ProjectIcon domain={project.category[0]} size={56} />
      </g>
    </g>
  );
}
