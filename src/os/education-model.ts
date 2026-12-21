/**
 * KARIM.OS — EDUCATION MODEL
 * ==========================
 *
 * Pure parts of the Education app (tests/education.test.ts):
 *  - the ~/education navigator tree, built from data/education.ts;
 *  - the academic popup's argument ("university", "discipline:ai", …);
 *  - the motherboard geometry for a wide and a portrait board: CPU, pins,
 *    the four modules and the circuit traces. Each module has one `pulse`
 *    trace that starts at a CPU pin and ends on the module's edge; the
 *    electrical pulse travels along exactly that path.
 */
import type {
  AcademicDiscipline,
  AcademicDisciplineId,
  AcademicDocument,
  Certification,
  Training,
} from "../types/index.ts";

/* ───────────────────────────────────────────────────────────── popup arg ── */

export type AcademicArg =
  | { kind: "university" }
  | { kind: "discipline"; id: string }
  | { kind: "cert"; id: string }
  | { kind: "training"; id: string }
  | { kind: "doc"; id: string }
  | { kind: "dir"; id: "certifications" | "training" | "notes" };

export function parseAcademicArg(arg: string | undefined): AcademicArg | null {
  if (!arg) return null;
  if (arg === "university") return { kind: "university" };
  const m = /^(discipline|cert|training|doc|dir):([a-z0-9-]{1,60})$/.exec(arg);
  if (!m) return null;
  if (m[1] === "dir") return m[2] === "certifications" || m[2] === "training" || m[2] === "notes" ? { kind: "dir", id: m[2] } : null;
  return { kind: m[1] as "discipline" | "cert" | "training" | "doc", id: m[2] };
}

export const academicArg = (a: AcademicArg): string => (a.kind === "university" ? "university" : `${a.kind}:${a.id}`);

/* ─────────────────────────────────────────────────────────── navigator ── */

export type TreeAction =
  | { type: "overview" }
  | { type: "popup"; arg: string }
  | { type: "project"; slug: string }
  | { type: "none" };

export interface TreeNode {
  id: string;
  name: string;
  dir: boolean;
  icon: "education" | "folder" | "file" | "file-text";
  action: TreeAction;
  children?: TreeNode[];
  /** Shown dimmed with this note: a document that is not available. */
  unavailable?: string;
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export function educationTree(d: {
  disciplines: readonly AcademicDiscipline[];
  certifications: readonly Certification[];
  training: readonly Training[];
  documents: readonly AcademicDocument[];
  graduationProject?: { slug: string; dir: string };
}): TreeNode[] {
  const docs = d.documents.map<TreeNode>((doc) => ({
    id: `doc-${doc.id}`,
    name: doc.file,
    dir: false,
    icon: "file-text",
    action: { type: "popup", arg: `doc:${doc.id}` },
    unavailable: doc.src ? undefined : doc.unavailable ?? "Not available.",
  }));
  return [
    { id: "overview", name: "overview", dir: false, icon: "education", action: { type: "overview" } },
    {
      id: "university",
      name: "birzeit-university/",
      dir: true,
      icon: "folder",
      action: { type: "popup", arg: "university" },
      children: [
        ...docs,
        {
          id: "coursework",
          name: "coursework/",
          dir: true,
          icon: "folder",
          action: { type: "none" },
          children: d.disciplines.map((x) => ({
            id: `discipline-${x.id}`,
            name: `${x.dir}/`,
            dir: true,
            icon: "folder",
            action: { type: "popup", arg: `discipline:${x.id}` },
            children: x.courses.map((c) => ({
              id: `course-${x.id}-${slugify(c.name)}`,
              name: slugify(c.name),
              dir: false,
              icon: "file",
              action: { type: "popup", arg: `discipline:${x.id}` },
            })),
          })),
        },
        ...(d.graduationProject
          ? [
              {
                id: "graduation-project",
                name: "graduation-project/",
                dir: true,
                icon: "folder" as const,
                action: { type: "none" as const },
                children: [
                  {
                    id: "graduation-neurograsp",
                    name: `${d.graduationProject.dir}/`,
                    dir: true,
                    icon: "folder" as const,
                    action: { type: "project" as const, slug: d.graduationProject.slug },
                  },
                ],
              },
            ]
          : []),
      ],
    },
    {
      id: "certifications",
      name: "certifications/",
      dir: true,
      icon: "folder",
      action: { type: "popup", arg: "dir:certifications" },
      children: d.certifications.map((c) => ({
        id: `cert-${c.id}`,
        name: c.id,
        dir: false,
        icon: "file",
        action: { type: "popup", arg: `cert:${c.id}` },
      })),
    },
    {
      id: "training",
      name: "training/",
      dir: true,
      icon: "folder",
      action: { type: "popup", arg: "dir:training" },
      children: d.training.map((t) => ({
        id: `training-${t.id}`,
        name: t.id,
        dir: false,
        icon: "file",
        action: { type: "popup", arg: `training:${t.id}` },
      })),
    },
    { id: "notes", name: "notes/", dir: true, icon: "folder", action: { type: "popup", arg: "dir:notes" }, children: [] },
  ];
}

/** Opened by default, as in the reference. */
export const DEFAULT_OPEN: readonly string[] = ["university", "coursework", "graduation-project"];

/** The shape the tree helpers need; the Skills navigator reuses them. */
export interface TreeLike<N> {
  id: string;
  dir: boolean;
  children?: N[];
}

export interface VisibleRow<N extends TreeLike<N> = TreeNode> {
  node: N;
  depth: number;
  parent: string | null;
}

/** Rows in display order, honouring which directories are open. */
export function visibleRows<N extends TreeLike<N> = TreeNode>(
  nodes: readonly N[],
  open: ReadonlySet<string>,
  depth = 0,
  parent: string | null = null,
): VisibleRow<N>[] {
  const rows: VisibleRow<N>[] = [];
  for (const node of nodes) {
    rows.push({ node, depth, parent });
    if (node.dir && node.children?.length && open.has(node.id)) rows.push(...visibleRows(node.children, open, depth + 1, node.id));
  }
  return rows;
}

export function findNode(nodes: readonly TreeNode[], id: string): TreeNode | null {
  for (const n of nodes) {
    if (n.id === id) return n;
    const c = n.children ? findNode(n.children, id) : null;
    if (c) return c;
  }
  return null;
}

/** Tree keyboard navigation (WAI-ARIA tree pattern). */
export function treeKey<N extends TreeLike<N>>(
  rows: readonly VisibleRow<N>[],
  open: ReadonlySet<string>,
  current: string,
  key: string,
): { focus: string; toggle?: string } | null {
  const i = rows.findIndex((r) => r.node.id === current);
  if (i < 0) return rows.length ? { focus: rows[0].node.id } : null;
  const row = rows[i];
  const expandable = row.node.dir && !!row.node.children?.length;
  switch (key) {
    case "ArrowDown":
      return { focus: rows[Math.min(rows.length - 1, i + 1)].node.id };
    case "ArrowUp":
      return { focus: rows[Math.max(0, i - 1)].node.id };
    case "Home":
      return { focus: rows[0].node.id };
    case "End":
      return { focus: rows[rows.length - 1].node.id };
    case "ArrowRight":
      if (expandable && !open.has(row.node.id)) return { focus: row.node.id, toggle: row.node.id };
      if (expandable) return { focus: rows[i + 1]?.node.id ?? row.node.id };
      return { focus: row.node.id };
    case "ArrowLeft":
      if (expandable && open.has(row.node.id)) return { focus: row.node.id, toggle: row.node.id };
      return { focus: row.parent ?? row.node.id };
    default:
      return null;
  }
}

/* ─────────────────────────────────────────────────────────── motherboard ── */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Pin extends Box {
  side: "left" | "right" | "top" | "bottom";
}

export interface Trace {
  d: string;
  /** The route the pulse follows (one per module). */
  pulse?: boolean;
  /** Index into `pins` this trace leaves from. */
  pin?: number;
}

export interface BoardLayout {
  vb: { w: number; h: number };
  cpu: Box;
  pins: Pin[];
  modules: Record<AcademicDisciplineId, Box>;
  traces: Record<AcademicDisciplineId, Trace[]>;
  /** Decorative traces (no pulse). */
  deco: string[];
  /** Small solder pads: rectangles. */
  pads: Box[];
  screws: { x: number; y: number }[];
  bar: Box;
  outline: string;
}

const PIN_LEN = 28;
const PIN_W = 12;

/** Six pins per side, five top and bottom, spread over the CPU's middle. */
export function cpuPins(cpu: Box): Pin[] {
  const pins: Pin[] = [];
  for (let i = 0; i < 6; i++) {
    const y = Math.round(cpu.y + cpu.h * (0.22 + i * 0.103));
    pins.push({ side: "left", x: cpu.x - PIN_LEN, y: y - PIN_W / 2, w: PIN_LEN, h: PIN_W });
    pins.push({ side: "right", x: cpu.x + cpu.w, y: y - PIN_W / 2, w: PIN_LEN, h: PIN_W });
  }
  for (let i = 0; i < 5; i++) {
    const x = Math.round(cpu.x + cpu.w * (0.25 + i * 0.125));
    pins.push({ side: "top", x: x - PIN_W / 2, y: cpu.y - PIN_LEN, w: PIN_W, h: PIN_LEN });
    pins.push({ side: "bottom", x: x - PIN_W / 2, y: cpu.y + cpu.h, w: PIN_W, h: PIN_LEN });
  }
  return pins;
}

/** Where a trace attaches to a pin: its outer end. */
export function pinEnd(p: Pin): { x: number; y: number } {
  switch (p.side) {
    case "left":
      return { x: p.x, y: p.y + p.h / 2 };
    case "right":
      return { x: p.x + p.w, y: p.y + p.h / 2 };
    case "top":
      return { x: p.x + p.w / 2, y: p.y };
    case "bottom":
      return { x: p.x + p.w / 2, y: p.y + p.h };
  }
}

const pinIndex = (pins: Pin[], side: Pin["side"], n: number) => pins.findIndex((p, i) => p.side === side && pins.slice(0, i).filter((q) => q.side === side).length === n);

/** Mirror an SVG path of M/H/V/L commands across x = w / 2. */
export function mirrorPath(d: string, w: number): string {
  return d.replace(/([MLH])\s*([\d.]+)/g, (_, c: string, x: string) => `${c}${w - Number(x)}`);
}

function chamfer(b: Box, c: number): string {
  const { x, y, w, h } = b;
  return `M${x + c} ${y}H${x + w - c}L${x + w} ${y + c}V${y + h - c}L${x + w - c} ${y + h}H${x + c}L${x} ${y + h - c}V${y + c}Z`;
}

/** The wide board (desktop and tablet windows). */
export function wideBoard(): BoardLayout {
  const W = 1440;
  const cpu = { x: 555, y: 55, w: 330, h: 330 };
  const pins = cpuPins(cpu);
  const L = (n: number) => pinIndex(pins, "left", n);
  const R = (n: number) => pinIndex(pins, "right", n);
  const left = {
    systems: [
      { d: "M527 128H470L450 108H415", pin: L(0) },
      { d: "M527 162H480L445 127H415", pin: L(1), pulse: true },
      { d: "M527 196H490L441 147H415", pin: L(2) },
    ],
    hardware: [
      { d: "M527 230H495L457 268H438", pin: L(3) },
      { d: "M527 264H485L455 294H438", pin: L(4), pulse: true },
      { d: "M527 298H500L482 316H438", pin: L(5) },
    ],
  };
  // The right-hand modules mirror the left: 415 → 1025, 438 → 1002.
  const software = left.systems.map((t, i) => ({ ...t, d: mirrorPath(t.d, W), pin: R(i) }));
  const ai = left.hardware.map((t, i) => ({ ...t, d: mirrorPath(t.d, W), pin: R(i + 3) }));
  const decoLeft = [
    "M90 150H66L50 166V395L72 417H98",
    "M200 70V48L222 26H300",
    "M636 418V428H310L290 408V370",
    "M415 160H400",
  ];
  const deco = [...decoLeft, ...decoLeft.map((d) => mirrorPath(d, W))];
  const padsLeft: Box[] = [
    ...[0, 1, 2, 3].map((i) => ({ x: 310 + i * 17, y: 22, w: 9, h: 22 })),
    ...[0, 1, 2, 3].map((i) => ({ x: 104 + i * 17, y: 404, w: 9, h: 26 })),
    ...[0, 1, 2].map((i) => ({ x: 96 + i * 20, y: 205, w: 12, h: 22 })),
  ];
  const pads = [
    ...padsLeft,
    // Mirror the left pads, except the top group, which becomes two square pads (reference).
    ...padsLeft.slice(4).map((p) => ({ ...p, x: W - p.x - p.w })),
    { x: 1072, y: 20, w: 26, h: 26 },
    { x: 1106, y: 20, w: 26, h: 26 },
  ];
  return {
    vb: { w: W, h: 505 },
    cpu,
    pins,
    modules: {
      systems: { x: 90, y: 70, w: 325, h: 105 },
      software: { x: 1025, y: 70, w: 325, h: 105 },
      hardware: { x: 78, y: 262, w: 360, h: 108 },
      ai: { x: 1002, y: 262, w: 360, h: 108 },
    },
    traces: { systems: left.systems, hardware: left.hardware, software, ai },
    deco,
    pads,
    screws: [
      { x: 32, y: 30 },
      { x: W - 32, y: 30 },
      { x: 32, y: 475 },
      { x: W - 32, y: 475 },
    ],
    bar: { x: 330, y: 452, w: 780, h: 40 },
    outline: chamfer({ x: 8, y: 8, w: W - 16, h: 489 }, 34),
  };
}

/** The portrait board (narrow windows and phones): CPU above a 2 × 2 grid. */
export function portraitBoard(): BoardLayout {
  const W = 600;
  const cpu = { x: 170, y: 46, w: 260, h: 260 };
  const pins = cpuPins(cpu);
  const B = (n: number) => pinIndex(pins, "bottom", n);
  const Lp = (n: number) => pinIndex(pins, "left", n);
  const Rp = (n: number) => pinIndex(pins, "right", n);
  const end = (i: number) => pinEnd(pins[i]);
  const b0 = end(B(0)), b1 = end(B(1)), b2 = end(B(2)), b3 = end(B(3)), b4 = end(B(4));
  const l3 = end(Lp(3)), r3 = end(Rp(3)), l5 = end(Lp(5)), r5 = end(Rp(5));
  const top = 392;
  return {
    vb: { w: W, h: 820 },
    cpu,
    pins,
    modules: {
      systems: { x: 24, y: top, w: 262, h: 112 },
      software: { x: 314, y: top, w: 262, h: 112 },
      hardware: { x: 24, y: 572, w: 262, h: 112 },
      ai: { x: 314, y: 572, w: 262, h: 112 },
    },
    traces: {
      systems: [
        { d: `M${b0.x} ${b0.y}V${top - 44}L${b0.x - 44} ${top}`, pin: B(0) },
        { d: `M${b1.x} ${b1.y}V${top - 30}L${b1.x - 30} ${top}`, pin: B(1), pulse: true },
      ],
      software: [
        { d: `M${b3.x} ${b3.y}V${top - 30}L${b3.x + 30} ${top}`, pin: B(3), pulse: true },
        { d: `M${b4.x} ${b4.y}V${top - 44}L${b4.x + 44} ${top}`, pin: B(4) },
      ],
      hardware: [{ d: `M${l3.x} ${l3.y}H30L14 ${l3.y + 16}V612L24 622`, pin: Lp(3), pulse: true }],
      ai: [{ d: `M${r3.x} ${r3.y}H570L586 ${r3.y + 16}V612L576 622`, pin: Rp(3), pulse: true }],
    },
    deco: [
      `M${l5.x} ${l5.y}H52L36 ${l5.y + 16}V360`,
      `M${r5.x} ${r5.y}H548L564 ${r5.y + 16}V360`,`M${b2.x} ${b2.y}V540`, `M${b2.x} 716V735`, "M150 16V30H100", "M450 16V30H500"],
    pads: [
      ...[0, 1, 2, 3].map((i) => ({ x: 46 + i * 15, y: 22, w: 8, h: 20 })),
      ...[0, 1, 2, 3].map((i) => ({ x: 500 + i * 15, y: 22, w: 8, h: 20 })),
      ...[0, 1, 2].map((i) => ({ x: 278 + i * 16, y: 520, w: 10, h: 18 })),
    ],
    screws: [
      { x: 30, y: 30 },
      { x: W - 30, y: 30 },
      { x: 30, y: 790 },
      { x: W - 30, y: 790 },
    ],
    bar: { x: 40, y: 740, w: 520, h: 40 },
    outline: chamfer({ x: 8, y: 8, w: W - 16, h: 804 }, 30),
  };
}

/** The route a module's pulse follows. */
export const pulseTrace = (layout: BoardLayout, id: AcademicDisciplineId) => layout.traces[id].find((t) => t.pulse)!;

/** Pulse timing: one 8 s cycle, each discipline 2 s after the last. */
export const PULSE = {
  cycle: 8,
  travel: 1.5,
  order: ["systems", "software", "hardware", "ai"] as const satisfies readonly AcademicDisciplineId[],
};
export const pulseDelay = (id: AcademicDisciplineId) => (PULSE.order.indexOf(id) * PULSE.cycle) / PULSE.order.length;

/** Path end points, for tests and arrival checks. */
export function pathEnds(d: string): { start: { x: number; y: number }; end: { x: number; y: number } } {
  let x = 0;
  let y = 0;
  let start: { x: number; y: number } | null = null;
  for (const m of d.matchAll(/([MLHV])\s*([\d.]+)(?:\s+([\d.]+))?/g)) {
    const [, c, a, b] = m;
    if (c === "M" || c === "L") {
      x = Number(a);
      y = Number(b);
    } else if (c === "H") x = Number(a);
    else y = Number(a);
    start ??= { x, y };
  }
  return { start: start!, end: { x, y } };
}

/** Length of an M/L/H/V path (the pulse travels exactly this far). */
export function pathLength(d: string): number {
  let x = 0;
  let y = 0;
  let len = 0;
  let first = true;
  for (const m of d.matchAll(/([MLHV])\s*([\d.]+)(?:\s+([\d.]+))?/g)) {
    const [, c, a, b] = m;
    let nx = x;
    let ny = y;
    if (c === "M" || c === "L") {
      nx = Number(a);
      ny = Number(b);
    } else if (c === "H") nx = Number(a);
    else ny = Number(a);
    if (!first && c !== "M") len += Math.hypot(nx - x, ny - y);
    first = false;
    x = nx;
    y = ny;
  }
  return Math.round(len * 10) / 10;
}

/** Length of the light segment, in board units. */
export const PULSE_SEGMENT = 22;
