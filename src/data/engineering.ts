/**
 * ENGINEERING MAP — the six disciplines of the About Me app
 * =========================================================
 *
 * One typed record per discipline; the map, the list (narrow windows) and
 * the single EngineeringDetail window all render from here.
 *
 * Honesty rules (enforced by tests/engineering.test.ts):
 *  - A knowledge status is shown only with evidence in the portfolio's own
 *    data: `applied` needs a project or experience entry, `studied` needs
 *    coursework (or a project). Items without evidence carry no status.
 *  - `source: "brief"` marks wording the owner supplied in the About Me
 *    brief (2026-12-21) that the portfolio data does not yet contain.
 *  - Anything with `review` is NOT shown to visitors. Review mode (`next dev`
 *    or `?review`) shows it with a flag, so the owner can confirm or drop it.
 *    A knowledge topic the owner named in the brief but the data does not
 *    support is shown without a status and carries `flag` (review mode only).
 *  - Related projects point only at existing destinations: a published
 *    project slug or an app. Unfinished ones show their real status.
 *
 * Alias-free (relative/type-only imports) so `node --test` can load it.
 */

import type { AppAccent, AppId } from "../os/apps.ts";

export type DisciplineId = "infrastructure" | "networks" | "software" | "ai" | "embedded" | "hardware";

export type KnowledgeStatus = "studied" | "applied" | "learning";

export type Evidence =
  | { kind: "project"; slug: string }
  | { kind: "experience"; company: string }
  | { kind: "coursework"; course: string }
  | { kind: "skill"; item: string };

/** Where an item's wording comes from. Default: the portfolio data. */
export type Source = "data" | "brief";

export interface KnowledgeItem {
  label: string;
  status?: KnowledgeStatus;
  evidence?: Evidence[];
  source?: Source;
  /** Unverified: review mode only, with this note. */
  review?: string;
  /** Shown to visitors (without a status) but flagged in review mode. */
  flag?: string;
}

export interface ToolItem {
  label: string;
  evidence?: Evidence[];
  review?: string;
}

export type RelatedItem =
  | { kind: "project"; slug: string; review?: string }
  | { kind: "app"; app: AppId; label: string; description: string; review?: string }
  /** A placeholder with no destination yet: review mode only. */
  | { kind: "missing"; label: string; description: string; review: string };

export interface LearningItem {
  /** Rendered with `highlight` in the accent colour. */
  text: string;
  highlight?: string;
  source?: Source;
  review?: string;
}

export type MapSlot = "top" | "upper-right" | "lower-right" | "bottom" | "lower-left" | "upper-left";

export type DisciplineIcon = "server" | "shield" | "code" | "brain" | "chip" | "circuit";

export interface Discipline {
  id: DisciplineId;
  name: string;
  /** Node label, one string per line. */
  lines: readonly string[];
  accent: AppAccent;
  icon: DisciplineIcon;
  slot: MapSlot;
  /** `cat <file>` in the detail window. */
  file: string;
  /** Virtual path shown in the window title bar. */
  path: string;
  description: string;
  knowledge: KnowledgeItem[];
  tools: ToolItem[];
  related: RelatedItem[];
  learning: LearningItem[];
  /** Review-mode note when a section has nothing verified to show. */
  gaps?: Partial<Record<"knowledge" | "tools" | "related" | "learning", string>>;
}

const project = (slug: string): Evidence => ({ kind: "project", slug });
const job = (company: string): Evidence => ({ kind: "experience", company });
const course = (c: string): Evidence => ({ kind: "coursework", course: c });
const skill = (item: string): Evidence => ({ kind: "skill", item });

export const centerNode = { lines: ["Computer", "Engineering"] as const };

export const disciplines: readonly Discipline[] = [
  {
    id: "infrastructure",
    name: "Infrastructure & Systems",
    lines: ["Infrastructure", "& Systems"],
    accent: "green",
    icon: "server",
    slot: "top",
    file: "infrastructure.conf",
    path: "~/about/infrastructure",
    description: "Operating systems, Linux and the infrastructure software runs on.",
    knowledge: [
      { label: "Operating systems", status: "studied", evidence: [course("Operating Systems")] },
      { label: "Linux & shell", status: "applied", evidence: [skill("Linux"), skill("Shell"), project("eeg-prosthetic-hand")] },
      { label: "Containers with Docker", status: "applied", evidence: [skill("Docker"), project("ai-clinic-secretary")] },
      { label: "Version control with Git", evidence: [skill("Git")] },
      {
        label: "Self-hosting & home infrastructure",
        source: "brief",
        flag: "From the outside-work list; ASGARD holds simulations and planned lab work, no verified home-lab experiment yet. Shown without a status.",
      },
    ],
    tools: [
      { label: "Linux", evidence: [skill("Linux")] },
      { label: "Docker", evidence: [skill("Docker")] },
      { label: "Git", evidence: [skill("Git")] },
      { label: "Shell", evidence: [skill("Shell")] },
    ],
    related: [
      { kind: "app", app: "asgard", label: "ASGARD", description: "Infrastructure Engineering Laboratory" },
    ],
    learning: [],
    gaps: { learning: "Nothing in the data says what is being learned here. Add an item or leave the section out." },
  },
  {
    id: "networks",
    name: "Networks & Security",
    lines: ["Networks", "& Security"],
    accent: "cyan",
    icon: "shield",
    slot: "upper-right",
    file: "networks.conf",
    path: "~/about/networks",
    description: "Network communication, connectivity and secure infrastructure.",
    knowledge: [
      { label: "TCP/IP & OSI models", status: "studied", evidence: [course("Computer Networks"), skill("TCP/IP")], source: "brief" },
      { label: "Routing & switching", status: "studied", evidence: [course("Computer Networks")], source: "brief" },
      {
        label: "VLANs and network segmentation",
        source: "brief",
        flag: "No supporting project, course or skill in the data. The reference shows [ Applied ]; shown without a status until confirmed.",
      },
      {
        label: "Network security (firewalls, VPNs, IDS)",
        source: "brief",
        flag: "No supporting project, course or skill in the data; shown without a status until confirmed.",
      },
      {
        label: "Applied cryptography",
        source: "brief",
        flag: "No supporting project, course or skill in the data; shown without a status until confirmed.",
      },
    ],
    tools: [
      { label: "Cisco Packet Tracer", review: "Not in skills or projects data. Confirm before publishing." },
      { label: "Linux", evidence: [skill("Linux")] },
      { label: "Wireshark", review: "Not in skills or projects data. Confirm before publishing." },
      { label: "Tailscale", review: "Not in skills or projects data. Confirm before publishing." },
    ],
    related: [
      {
        kind: "missing",
        label: "Cisco Networking Labs",
        description: "Routing, switching and network design simulations",
        review: "No project entry exists. Add one to data/projects.ts to make this row live.",
      },
      { kind: "app", app: "asgard", label: "ASGARD", description: "Infrastructure Engineering Laboratory" },
    ],
    learning: [{ text: "Cisco CCNA — deepening my practical networking skills", highlight: "CCNA", source: "brief" }],
  },
  {
    id: "software",
    name: "Software Engineering",
    lines: ["Software", "Engineering"],
    accent: "cyan",
    icon: "code",
    slot: "lower-right",
    file: "software.conf",
    path: "~/about/software",
    description: "Backend services, APIs and full-stack applications.",
    knowledge: [
      { label: "Backend services & REST APIs", status: "applied", evidence: [job("Progineer Technologies"), project("ai-clinic-secretary")] },
      { label: "Real-time sync with WebSockets", status: "applied", evidence: [job("Progineer Technologies")] },
      { label: "Front-end interfaces with React", status: "applied", evidence: [job("Progineer Technologies"), project("progineer-email-alert")] },
      { label: "Relational databases & SQL", status: "applied", evidence: [project("topcar"), project("progineer-email-alert"), project("ai-clinic-secretary")] },
      { label: "Algorithms", status: "studied", evidence: [course("Algorithms")] },
    ],
    tools: [
      { label: "Python", evidence: [skill("Python")] },
      { label: "Java", evidence: [skill("Java")] },
      { label: "C++", evidence: [skill("C++")] },
      { label: "JavaScript", evidence: [skill("JavaScript")] },
      { label: "FastAPI", evidence: [skill("FastAPI")] },
      { label: "Flask", evidence: [skill("Flask")] },
      { label: "React", evidence: [skill("React")] },
      { label: "PostgreSQL", evidence: [skill("PostgreSQL")] },
    ],
    related: [
      { kind: "project", slug: "progineer-email-alert" },
      { kind: "project", slug: "ai-code-review-assistant" },
      { kind: "project", slug: "topcar" },
    ],
    learning: [],
    gaps: { learning: "Nothing in the data says what is being learned here. Add an item or leave the section out." },
  },
  {
    id: "ai",
    name: "AI & ML",
    lines: ["AI & ML"],
    accent: "purple",
    icon: "brain",
    slot: "bottom",
    file: "ai.conf",
    path: "~/about/ai",
    description: "Machine learning, computer vision and language models in working systems.",
    knowledge: [
      { label: "Classical machine learning", status: "applied", evidence: [project("neural-vision"), project("eeg-prosthetic-hand")] },
      { label: "Computer vision", status: "applied", evidence: [project("hand-battle-ai"), project("draw-with-vision")] },
      { label: "Signal processing for ML", status: "applied", evidence: [project("eeg-prosthetic-hand"), course("Digital Signal Processing")] },
      { label: "RAG & LLM applications", status: "applied", evidence: [project("ai-clinic-secretary"), project("ai-code-review-assistant")] },
      { label: "NLP & information retrieval", status: "studied", evidence: [course("Information Retrieval & NLP")] },
    ],
    tools: [
      { label: "Scikit-learn", evidence: [skill("Scikit-learn")] },
      { label: "PyTorch", evidence: [skill("PyTorch")] },
      { label: "TensorFlow", evidence: [skill("TensorFlow")] },
      { label: "OpenCV", evidence: [skill("OpenCV")] },
      { label: "LangChain", evidence: [skill("LangChain")] },
      { label: "OpenAI API", evidence: [skill("OpenAI API")] },
    ],
    related: [
      { kind: "project", slug: "eeg-prosthetic-hand" },
      { kind: "project", slug: "ai-clinic-secretary" },
      { kind: "project", slug: "neural-vision" },
    ],
    learning: [],
    gaps: { learning: "Nothing in the data says what is being learned here. Add an item or leave the section out." },
  },
  {
    id: "embedded",
    name: "Embedded Systems",
    lines: ["Embedded", "Systems"],
    accent: "yellow",
    icon: "chip",
    slot: "lower-left",
    file: "embedded.conf",
    path: "~/about/embedded",
    description: "Microcontrollers, embedded Linux and the links between them.",
    knowledge: [
      { label: "Embedded Linux on Raspberry Pi", status: "applied", evidence: [project("eeg-prosthetic-hand")] },
      { label: "Microcontroller firmware (ESP32)", status: "applied", evidence: [project("eeg-prosthetic-hand")] },
      { label: "Serial links (UART)", status: "applied", evidence: [project("eeg-prosthetic-hand")] },
      { label: "Real-time systems", status: "applied", evidence: [project("rescue-robot-ga"), project("eeg-prosthetic-hand")] },
      { label: "Embedded systems design", status: "studied", evidence: [course("Embedded Systems")] },
    ],
    tools: [
      { label: "Raspberry Pi", evidence: [skill("Raspberry Pi")] },
      { label: "ESP32", evidence: [skill("ESP32")] },
      { label: "C", evidence: [skill("C")] },
      { label: "C++", evidence: [skill("C++")] },
      { label: "PlatformIO", evidence: [project("eeg-prosthetic-hand")] },
    ],
    related: [
      { kind: "project", slug: "eeg-prosthetic-hand" },
      { kind: "project", slug: "rescue-robot-ga" },
      { kind: "project", slug: "micromouse" },
    ],
    learning: [],
    gaps: { learning: "Nothing in the data says what is being learned here. Add an item or leave the section out." },
  },
  {
    id: "hardware",
    name: "Hardware & RTL",
    lines: ["Hardware", "& RTL"],
    accent: "yellow",
    icon: "circuit",
    slot: "upper-left",
    file: "hardware.conf",
    path: "~/about/hardware",
    description: "Digital design, processor architecture and RTL verification.",
    knowledge: [
      { label: "RTL design (Verilog / SystemVerilog)", status: "applied", evidence: [project("5-stage-pipelined-risc"), project("riscv-mini-soc")] },
      { label: "Pipelined processor architecture", status: "applied", evidence: [project("5-stage-pipelined-risc")] },
      { label: "UVM testbench development", status: "applied", evidence: [job("Orion VLSI Technologies"), project("dv-project")] },
      { label: "Assertions & coverage closure", status: "applied", evidence: [job("Orion VLSI Technologies"), project("dv-project")] },
    ],
    tools: [
      { label: "SystemVerilog", evidence: [skill("SystemVerilog")] },
      { label: "UVM", evidence: [skill("UVM")] },
      { label: "Verilog", evidence: [project("5-stage-pipelined-risc")] },
      { label: "Questa / ModelSim", evidence: [project("apb-uvm-verification")] },
      { label: "Synopsys VCS", evidence: [project("dv-project")] },
    ],
    related: [
      { kind: "project", slug: "5-stage-pipelined-risc" },
      { kind: "project", slug: "dv-project" },
      { kind: "project", slug: "apb-uvm-verification" },
    ],
    learning: [],
    gaps: { learning: "Nothing in the data says what is being learned here. Add an item or leave the section out." },
  },
];

export function disciplineById(id: string | undefined): Discipline | undefined {
  return disciplines.find((d) => d.id === id);
}

export const statusLabel: Record<KnowledgeStatus, string> = {
  studied: "Studied",
  applied: "Applied",
  learning: "Learning",
};

/** What visitors see: unverified entries removed. Review mode sees everything. */
export function visibleItems<T extends { review?: string }>(items: readonly T[], review: boolean): T[] {
  return review ? [...items] : items.filter((i) => !i.review);
}

/* ── About Me panels ───────────────────────────────────────────────────── */

/** Header facts. Education and location come from profile.ts at render. */
export const aboutFacts = {
  currentRole: "Change & Release Officer @ Bank of Palestine",
  focus: "Systems, Infrastructure, Networking & Security",
} as const;

export const aboutText =
  "I'm a computer engineer interested in how systems work, from the hardware they run on to the infrastructure that connects them. I enjoy experimenting, building things from scratch, and solving problems that cross traditional engineering boundaries.";

export const outsideWork = [
  "Building and experimenting with computers.",
  "Self-hosting and managing home infrastructure.",
  "Electronics and low-level computing.",
  "Exploring new languages and cultures.",
  "Independent projects and entrepreneurship.",
] as const;

/** Segments lit (of LANGUAGE_SEGMENTS) per level. Illustrative only: the
 *  written level is authoritative. */
export const LANGUAGE_SEGMENTS = 15;
const LEVEL_SEGMENTS: Record<string, number> = {
  Native: 15,
  Bilingual: 12,
  C2: 12,
  C1: 11,
  B2: 8,
  B1: 6,
  A2: 4,
  A1: 2,
};
export function languageSegments(level: string): number {
  return LEVEL_SEGMENTS[level] ?? 0;
}

/* ── Map geometry ──────────────────────────────────────────────────────── */

/** Design box of the radial map, px. Nodes keep their size; positions scale. */
export const MAP_BOX = { w: 400, h: 270 } as const;

export interface NodeBox {
  cx: number;
  cy: number;
  w: number;
  h: number;
}

export const CENTER_BOX: NodeBox = { cx: 200, cy: 135, w: 112, h: 50 };

export const SLOT_BOX: Record<MapSlot, NodeBox> = {
  top: { cx: 200, cy: 50, w: 112, h: 44 },
  "upper-right": { cx: 330, cy: 92, w: 106, h: 44 },
  "lower-right": { cx: 330, cy: 180, w: 106, h: 44 },
  bottom: { cx: 200, cy: 224, w: 108, h: 38 },
  "lower-left": { cx: 70, cy: 180, w: 100, h: 44 },
  "upper-left": { cx: 70, cy: 92, w: 100, h: 44 },
};

/** Where the segment from a's centre towards b leaves box a. */
function exitPoint(a: NodeBox, b: NodeBox): { x: number; y: number } {
  const dx = b.cx - a.cx;
  const dy = b.cy - a.cy;
  if (dx === 0 && dy === 0) return { x: a.cx, y: a.cy };
  const tx = dx === 0 ? Infinity : a.w / 2 / Math.abs(dx);
  const ty = dy === 0 ? Infinity : a.h / 2 / Math.abs(dy);
  const t = Math.min(tx, ty);
  return { x: a.cx + dx * t, y: a.cy + dy * t };
}

/** The visible connector between two nodes: edge to edge, never inside a box. */
export function connector(a: NodeBox, b: NodeBox): { x1: number; y1: number; x2: number; y2: number } {
  const p = exitPoint(a, b);
  const q = exitPoint(b, a);
  return { x1: p.x, y1: p.y, x2: q.x, y2: q.y };
}

/** Keyboard order around the map, clockwise from the top. */
export const SLOT_ORDER: readonly MapSlot[] = ["top", "upper-right", "lower-right", "bottom", "lower-left", "upper-left"];

/** Next discipline for an arrow key, clockwise (+1) or anticlockwise (−1). */
export function nextDiscipline(current: DisciplineId, dir: 1 | -1): DisciplineId {
  const ordered = SLOT_ORDER.map((s) => disciplines.find((d) => d.slot === s)!);
  const i = ordered.findIndex((d) => d.id === current);
  return ordered[(i + dir + ordered.length) % ordered.length].id;
}
