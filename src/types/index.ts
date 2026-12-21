/**
 * Shared domain types for the portfolio.
 *
 * All page content is data-driven: pages render from `src/data/*`, never from
 * hard-coded copy inside components.
 */

export type Domain =
  | "ai"
  | "software"
  | "computer-vision"
  | "embedded"
  | "verification"
  | "digital-design"
  | "academic"
  /** Not used by any entry yet: the explorer's Networking and Systems filters. */
  | "networking"
  | "systems";

/**
 * Honest delivery state of a project or of one section inside it.
 *
 * The point of this type is to stop half-built work reading as finished:
 * anything not `completed` renders a visible badge, and planned content is
 * written in the future tense wherever it appears.
 */
export type ProjectStatus = "completed" | "in-development" | "planned";

/** Accent role used to colour a tag or node. Kept semantic, not decorative. */
export type Accent = "green" | "cyan" | "purple" | "yellow" | "neutral";

export interface Metric {
  value: string;
  label: string;
  /** Where the figure comes from (report, repository README, supplied…). */
  source?: string;
  /**
   * Set while a figure is unconfirmed. The text is shown only in review mode
   * (see `os/project-model.ts`) — never invent or "correct" a figure here.
   */
  review?: string;
}

/* ── Project media, diagrams, specs, demonstrations, resources ─────────── */

export type MediaKind = "image" | "screenshot" | "diagram" | "video";

/**
 * One piece of project media. Files live in `public/projects/<slug>/`; `src`
 * is a site path such as `/projects/neurograsp/hand.jpg` (base path is added
 * at render time). Videos are local files only, never autoplayed.
 */
export interface MediaItem {
  kind?: MediaKind;
  src: string;
  /** Required: what the image shows, for screen readers and failed loads. */
  alt: string;
  caption?: string;
  /** Video poster image. */
  poster?: string;
  /** CSS object-position for the 16:10 crop, e.g. "50% 30%". */
  position?: string;
}

export type DiagramNodeKind = "hardware" | "software" | "service" | "stage" | "data" | "user";

export interface DiagramNode {
  id: string;
  label: string;
  /** One short line under the label. */
  detail?: string;
  kind?: DiagramNodeKind;
  /** Id of a `DiagramGroup` this node belongs to. */
  group?: string;
  /** Shown in the information panel when the node is selected. */
  description?: string;
  /** Optional fixed grid cell [column, row] in the horizontal layout. */
  at?: [number, number];
  /** Component inspector: technologies and methods the sources name for it. */
  tech?: string[];
  /** Component inspector: configuration values the sources state. */
  config?: Spec[];
  /** Component inspector: implementation details, one point each. */
  details?: string[];
}

export interface DiagramEdge {
  from: string;
  to: string;
  label?: string;
  /** Set when the connection is inferred, not stated by a source (review mode only). */
  review?: string;
}

export interface DiagramGroup {
  id: string;
  label: string;
}

/** A directed system diagram. Only relationships the project data states. */
export interface ArchitectureDiagram {
  /** Preferred orientation; narrow windows always fall back to vertical. */
  layout?: "horizontal" | "vertical";
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  groups?: DiagramGroup[];
  caption?: string;
}

export interface Spec {
  label: string;
  value: string;
  /** Optional heading the spec is listed under ("Hardware", "Signal"…). */
  group?: string;
  /** Listed under "Key details" on the overview dashboard. */
  key?: boolean;
}

export type DemoKind = "terminal" | "app" | "video" | "visualization" | "external";

/**
 * A registered project demonstration. `simulated: true` means it does not
 * talk to real hardware or a real service, and the UI says so.
 */
export interface Demo {
  id: string;
  label: string;
  description?: string;
  kind: DemoKind;
  simulated: boolean;
  /** terminal: the command typed into a new Terminal window. */
  command?: string;
  /** app / visualization: the desktop app to open, with its argument. */
  app?: string;
  arg?: string;
  /** video: a local file, with an optional poster. */
  src?: string;
  poster?: string;
  /** external: an https URL. */
  href?: string;
}

export type ResourceKind = "repository" | "documentation" | "report" | "pdf" | "demo" | "video" | "reference";

export interface Resource {
  kind: ResourceKind;
  label: string;
  href: string;
}

/** A single stage in a rendered architecture flow diagram. */
export interface ArchitectureNode {
  label: string;
  /** Optional short clarifier shown under the node label. */
  detail?: string;
  accent?: Accent;
  /** Nodes that hang off this stage rather than continuing the main chain. */
  branches?: string[];
}

export interface ProjectSection {
  /** Section heading, e.g. "PROBLEM". Numbering is applied at render time. */
  title: string;
  /**
   * Marks a section that describes planned rather than delivered work. Renders
   * a badge beside the heading so the distinction survives skim-reading.
   */
  status?: ProjectStatus;
  /** Prose paragraphs. */
  body?: string[];
  /** Bulleted engineering points. */
  points?: string[];
  /** An optional code snippet shown with the stage (verbatim from the source). */
  code?: { lang?: string; text: string; caption?: string };
}

/** A challenge told as problem → engineering decision → outcome. */
export interface Challenge {
  problem: string;
  decision: string;
  outcome?: string;
}

/** A simple measured comparison for the Results section (bar chart). */
export interface ResultChart {
  title: string;
  unit?: string;
  bars: { label: string; value: number }[];
  /** Where the numbers come from. */
  source?: string;
  /** Set while unconfirmed: the chart is shown only in review mode. */
  review?: string;
}

export interface GalleryItem {
  src: string;
  alt: string;
  caption?: string;
}

export interface Project {
  slug: string;
  title: string;
  shortTitle?: string;
  /** Product name, when the project has one ("NeuroGrasp"); shortTitle then
   *  becomes its technical subtitle. */
  name?: string;
  /** Overrides the explorer's collection rule (os/project-explorer.ts). */
  collection?: "selected" | "labs" | "experiments";

  featured: boolean;

  /**
   * Delivery state. Absent is treated as `completed` — every entry that
   * predates the status system is finished work.
   */
  status?: ProjectStatus;

  /** One line qualifying the status, e.g. what is done vs. what is not. */
  statusNote?: string;

  /**
   * Hidden from the rendered site. Used for projects that are real but for
   * which no verified content exists yet — flip to `false` once the entry has
   * been filled in. This keeps unverified copy off the live site.
   */
  draft?: boolean;

  category: Domain[];
  /** Human-readable category line, e.g. "AI + SIGNAL PROCESSING + EMBEDDED". */
  categoryLabel: string;

  year?: string;
  role?: string;

  /** One-line engineering summary. Shown on cards and as the page subtitle. */
  description: string;

  technologies: string[];

  metrics?: Metric[];

  overview?: string[];
  problem?: string[];
  solution?: string[];

  architecture?: {
    caption?: string;
    nodes: ArchitectureNode[];
  };

  /** Free-form extra case-study sections rendered after architecture. */
  sections?: ProjectSection[];

  features?: string[];
  challenges?: (string | Challenge)[];
  results?: string[];
  /** Measured comparisons for the Results section. */
  charts?: ResultChart[];

  heroImage?: string;
  gallery?: GalleryItem[];

  /** Cover for the gallery and the case-study hero (wins over `heroImage`). */
  cover?: MediaItem;
  /** Gallery media: images, screenshots, diagrams, local videos. */
  media?: MediaItem[];
  /** Interactive system diagram (wins over the linear `architecture`). */
  diagram?: ArchitectureDiagram;
  /** Technical specifications, as stated by the project's own sources. */
  specs?: Spec[];
  /** Registered demonstrations (see `Demo`). */
  demos?: Demo[];
  /** Extra resources beyond `github` / `demo` / `report`. */
  resources?: Resource[];
  /** Free-form tags (search and future filtering). */
  tags?: string[];

  github?: string;
  demo?: string;
  report?: string;
}

export interface ExperienceItem {
  /** Stable identifier (selection memory, links). */
  id: string;
  company: string;
  role: string;
  location: string;
  /** Display string, e.g. "Oct 2025 – Feb 2026". */
  period: string;
  /** Sort key: "YYYY-MM", or "YYYY" when the month is not known. */
  start: string;
  /** Timeline rail label on the classic page. */
  startYear: string;
  current?: boolean;
  /** "Full-time", "Internship", "Freelance"… */
  employmentType?: string;
  /** Primary discipline: its label and KARIM.OS accent. */
  discipline: { label: string; accent: Accent };
  /** Discipline tags under the identity header; the first is the primary. */
  tags?: string[];
  /** Overview: one concise description of the position. */
  summary: string;
  /** Responsibilities. */
  highlights: string[];
  /** Tools and technologies. */
  technologies: string[];
  /** Methods and professional competencies (not tools). */
  competencies?: string[];
  /** Slugs of related public projects. */
  projects?: string[];
  /**
   * Official logo, e.g. "/experience/bank-of-palestine-logo.webp" (files in
   * public/experience/). Unset until the real file exists: the app shows
   * the company's initials instead.
   */
  logo?: string;
  /** The logo's own background colour (its tile is filled with it). */
  logoBackground?: string;
  /** Verified resources only (certificates, letters, references). */
  resources?: Resource[];
  /** Set while something needs confirming; shown in review mode only. */
  review?: string;
}

export interface SkillGroup {
  /** Directory name in the skills filesystem tree. */
  dir: string;
  label: string;
  accent: Accent;
  items: string[];
}

/** The four KARIM.OS engineering disciplines a skill can belong to. */
export type SkillDisciplineId = "systems" | "software" | "hardware" | "ai";

export type SkillType =
  | "language"
  | "framework"
  | "library"
  | "platform"
  | "protocol"
  | "hardware"
  | "tool"
  | "concept"
  | "competency";

/** How a skill is evidenced; derived from projects, roles, courses and training. */
export type SkillEvidence = "professional" | "project" | "academic" | "learning";

/** Conceptual engineering layers of the Stack View (not a software architecture). */
export type StackLayerId = "intelligent" | "application" | "data" | "systems" | "embedded" | "hardware";

/**
 * One authoritative record per technology, concept, tool or competency.
 * Relationships to projects and roles are matched from those records'
 * own technology lists (name and aliases); `projects` / `experience` add
 * links a name match cannot find.
 */
export interface Skill {
  /** Package name and URL-safe id, e.g. `python`, `tcp-ip`. */
  id: string;
  name: string;
  /** Short periodic-table symbol, e.g. `Py`. */
  symbol: string;
  /** Short caption under the symbol on a tile, when the name is long. */
  caption?: string;
  aliases?: string[];
  description?: string;
  /** Dominant discipline; `general` for tools no one discipline owns. */
  discipline: SkillDisciplineId | "general";
  secondary?: SkillDisciplineId[];
  type: SkillType;
  /** Application areas supported by projects, roles or coursework. */
  applications?: string[];
  /** Related skill ids (highlighted together). */
  related?: string[];
  /** Extra project slugs beyond name matches. */
  projects?: string[];
  /** Extra experience ids beyond name matches. */
  experience?: string[];
  /** University course names (as in data/education.ts). */
  courses?: string[];
  /** Certification ids. */
  certifications?: string[];
  /** Training ids (currently learning). */
  training?: string[];
  layer?: StackLayerId;
  /** Position in the featured 6 × 4 matrix. */
  featured?: number;
  /** Shown only in review mode until confirmed. */
  reviewOnly?: boolean;
  /** Internal review note (review mode only). */
  review?: string;
}

export interface Certification {
  /** Stable id (file name in ~/education/certifications/, popup argument). */
  id: string;
  issuer: string;
  title: string;
  /** Left empty until a real credential URL exists. Never fabricate. */
  credentialUrl?: string;
  year?: string;
  /** Verified completion date, e.g. "Mar 2024". Unset until confirmed. */
  completed?: string;
  /** What the credential covers, in the issuer's or the owner's words. */
  description?: string;
  /** Official issuer logo under public/, e.g. "/education/udacity-logo.webp". */
  logo?: string;
  /** Certificate image or PDF under public/, once supplied and approved. */
  preview?: string;
  /** Review-mode note while something needs confirming. */
  review?: string;
}

/** Ongoing training: distinct from earned certifications. */
export interface Training {
  id: string;
  provider: string;
  title: string;
  /** Short subject ("Data Science & ML"). */
  area: string;
  /** Row label on the dashboard ("GGateway — Data Science & ML"). */
  label: string;
  /** Only a progress figure the owner supplied; otherwise an activity indicator. */
  progress?: { label: string; fraction: number };
  logo?: string;
  review?: string;
}

/** A document the Education app can list; `src` only once a real file exists. */
export interface AcademicDocument {
  id: string;
  /** File name in the navigator, e.g. "degree.pdf". */
  file: string;
  label: string;
  src?: string;
  /** Why it is unavailable, shown in place of the file. */
  unavailable?: string;
}

export type AcademicDisciplineId = "systems" | "software" | "hardware" | "ai";

/** One module on the academic motherboard: an organisational grouping, not an official specialisation. */
export interface AcademicDiscipline {
  id: AcademicDisciplineId;
  name: string;
  /** Two-line label on the board. */
  lines: [string, string];
  accent: Accent;
  icon: "layers" | "nodes" | "chip" | "brain";
  /** Directory under ~/education/birzeit-university/coursework/. */
  dir: string;
  /** A short neutral description of what the grouped courses cover. */
  context: string;
  courses: { name: string; review?: string }[];
  /** Slugs of related published projects. */
  projects: string[];
}

export interface LanguageProficiency {
  language: string;
  level: string;
}

/** A themed slice of the coursework list, used to group the transcript. */
export interface CourseworkGroup {
  label: string;
  accent: Accent;
  items: string[];
}

export interface Education {
  institution: string;
  degree: string;
  year: string;
  location: string;
  /** Flat list as on the résumé. Consumed by the terminal, ~/education.md
   *  and the engineering map's evidence. */
  coursework: string[];
  /**
   * The same courses grouped for display. Optional: the education page falls
   * back to the flat list when this is absent.
   */
  courseworkGroups?: CourseworkGroup[];
  /** Official university logo under public/, once supplied. */
  logo?: string;
}

export interface NavItem {
  label: string;
  href: string;
  /** Terminal command echoed when the link is activated. */
  command: string;
}
