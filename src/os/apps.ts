/**
 * KARIM.OS — APPLICATION REGISTRY
 * ===============================
 *
 * Every application the desktop can launch is declared here, once. The
 * desktop icons, taskbar, launcher, search and (later) the shell's `open` /
 * `launch` commands all read this table; none of them hard-code an app.
 *
 * This file is data only — no React, no imports — so it can be unit-tested
 * and shared with non-UI code. The component for each app is bound in
 * `components/os/app-components.tsx`, lazily for everything but Welcome.
 *
 * `status` is honest about what exists: an app still marked `planned` opens a
 * window that says it is in preparation and links to the current
 * standalone page, so no content becomes unreachable in the meantime.
 */

export type AppId =
  | "welcome"
  | "home"
  | "about"
  | "projects"
  | "experience"
  | "education"
  | "skills"
  | "resume"
  | "terminal"
  | "workshop"
  | "homelab"
  | "contact"
  | "editor"
  | "games"
  | "snake"
  | "mines"
  | "engineering"
  | "academic"
  | "channel"
  | "project";

export type AppAccent = "green" | "cyan" | "purple" | "yellow" | "neutral";

export type AppStatus =
  /** Implemented in the desktop. */
  | "ready"
  /** Declared, window opens with a status note; content arrives later. */
  | "planned";

export interface AppDefinition {
  id: AppId;
  /** Window title and launcher label. */
  title: string;
  /** Desktop icon label, when it differs from the title. */
  label?: string;
  accent: AppAccent;
  /** Preferred window size; shrunk to fit small screens. */
  size: { w: number; h: number };
  /** Layout revision. Raise it when the default size changes so much that
   *  a size saved from an earlier visit would show the new layout badly:
   *  saved windows of an older revision reopen at the new default size. */
  layout?: number;
  /** Size as a share of the usable area instead of `size` (which stays the
   *  floor-of-sanity fallback). See window-manager `fillRect`. */
  fill?: { w: number; h: number; x?: number; y?: number };
  /** Opened only by another app (with an argument): not listed in the
   *  launcher or search. */
  hidden?: boolean;
  /** Focus the open window instead of starting a second instance. */
  singleton: boolean;
  /** One window per launch argument (a project window per project). */
  perArg?: boolean;
  /** Standalone page with the same content — crawlable, shareable, and the
   *  no-JavaScript fallback for the desktop icon's link. */
  href?: string;
  /** One line for the launcher and search results. */
  summary: string;
  status: AppStatus;
  /** Visitor-facing note shown while a `planned` app has no content yet. */
  plannedNote?: string;
  /** Artwork shown on the in-preparation screen (a file under public/). */
  plannedArt?: { src: string; alt: string };
  /** Extra search terms. */
  keywords: string[];
}

/** Current layout revision of every app that declares one. */
export function appLayouts(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const def of Object.values(apps)) if (def.layout) out[def.id] = def.layout;
  return out;
}

export const apps: Record<AppId, AppDefinition> = {
  welcome: {
    id: "welcome",
    title: "Welcome",
    accent: "green",
    // The compact identity screen (docs/architecture.md, "Design patterns").
    size: { w: 640, h: 460 },
    layout: 3,
    singleton: true,
    href: "/",
    summary: "Introduction and quick links",
    status: "ready",
    keywords: ["start", "intro", "hello", "help"],
  },
  home: {
    id: "home",
    title: "Files",
    label: "Home",
    accent: "neutral",
    size: { w: 860, h: 560 },
    singleton: false,
    summary: "Browse /home/karim — projects, experience and documents as files",
    status: "ready",
    keywords: ["files", "explorer", "folders", "home", "directory"],
  },
  about: {
    id: "about",
    title: "About Me",
    accent: "green",
    size: { w: 1240, h: 740 },
    // 86 % × 88 % of the desktop, leftover space almost all left of the
    // window (clear of the icon columns) and mostly below it — the approved
    // reference.
    fill: { w: 0.86, h: 0.88, x: 0.92, y: 0.3 },
    layout: 2,
    singleton: true,
    href: "/about",
    summary: "Identity, engineering map, languages",
    status: "ready",
    keywords: ["about", "whoami", "bio", "biography", "languages", "philosophy"],
  },
  project: {
    id: "project",
    title: "Project",
    accent: "green",
    size: { w: 1100, h: 760 },
    // One case study, opened by the Projects Explorer above itself.
    fill: { w: 0.76, h: 0.93, x: 0.96, y: 0.2 },
    hidden: true,
    singleton: false,
    perArg: true,
    summary: "Project case study",
    status: "ready",
    keywords: [],
  },
  projects: {
    id: "projects",
    title: "Projects",
    accent: "cyan",
    size: { w: 1220, h: 740 },
    // The Projects Explorer reference: 84 % × 89 % of the desktop, clear of
    // the icon columns.
    fill: { w: 0.84, h: 0.89, x: 0.92, y: 0.3 },
    layout: 2,
    singleton: true,
    href: "/projects",
    summary: "Featured systems and lab projects",
    status: "ready",
    keywords: ["projects", "portfolio", "work", "neurograsp", "risc", "uvm"],
  },
  experience: {
    id: "experience",
    title: "Experience",
    accent: "cyan",
    size: { w: 1160, h: 760 },
    // The Career Explorer reference: two panels, clear of the icon columns.
    fill: { w: 0.8, h: 0.9, x: 0.92, y: 0.3 },
    layout: 2,
    singleton: true,
    href: "/experience",
    summary: "Professional history and internships",
    status: "ready",
    keywords: ["experience", "work", "jobs", "career", "internship", "git log"],
  },
  education: {
    id: "education",
    title: "Education",
    accent: "yellow",
    size: { w: 1240, h: 800 },
    // The academic motherboard reference: clear of the icon columns.
    fill: { w: 0.84, h: 0.92, x: 0.92, y: 0.3 },
    layout: 2,
    singleton: true,
    href: "/education",
    summary: "Degree, coursework and certifications",
    status: "ready",
    keywords: ["education", "degree", "university", "birzeit", "certifications"],
  },
  skills: {
    id: "skills",
    title: "Skills",
    accent: "purple",
    size: { w: 1240, h: 800 },
    // The knowledge-matrix reference: clear of the icon columns.
    fill: { w: 0.84, h: 0.92, x: 0.92, y: 0.3 },
    layout: 2,
    singleton: true,
    href: "/skills",
    summary: "Engineering knowledge matrix and package manager",
    status: "ready",
    keywords: ["skills", "stack", "technologies", "tree", "languages", "matrix", "packages", "pkg"],
  },
  resume: {
    id: "resume",
    title: "Resume.pdf",
    accent: "neutral",
    size: { w: 760, h: 860 },
    singleton: true,
    summary: "Résumé — view, download or open in a new tab",
    status: "ready",
    keywords: ["resume", "cv", "pdf", "résumé", "download"],
  },
  terminal: {
    id: "terminal",
    title: "Terminal",
    accent: "green",
    size: { w: 760, h: 460 },
    singleton: false,
    summary: "Shell over the virtual file system",
    status: "ready",
    keywords: ["terminal", "shell", "bash", "console", "command", "ssh"],
  },
  workshop: {
    id: "workshop",
    title: "Workshop",
    accent: "yellow",
    size: { w: 960, h: 620 },
    singleton: true,
    summary: "The 3D workbench — its computer boots KARIM.OS",
    status: "ready",
    keywords: ["workshop", "3d", "room", "desk"],
  },
  homelab: {
    id: "homelab",
    title: "Home Lab",
    accent: "cyan",
    size: { w: 860, h: 580 },
    singleton: true,
    summary: "Infrastructure, networking and self-hosted services",
    status: "planned",
    plannedNote: "Notes from my home lab are being prepared for publication and will appear here.",
    plannedArt: { src: "/apps/homelab/cover.webp", alt: "Home Lab artwork: a server stack linked to a terminal, a firewall, a database, a router and the cloud" },
    keywords: ["homelab", "home lab", "infrastructure", "network", "server", "lab"],
  },
  contact: {
    id: "contact",
    title: "Contact",
    accent: "green",
    size: { w: 1180, h: 740 },
    // The connection-interface reference: clear of the icon columns.
    fill: { w: 0.8, h: 0.9, x: 0.92, y: 0.3 },
    layout: 2,
    singleton: true,
    href: "/contact",
    summary: "Email, LinkedIn, GitHub and a contact card",
    status: "ready",
    keywords: ["contact", "email", "mail", "github", "linkedin", "hire"],
  },
  editor: {
    id: "editor",
    title: "Text Editor",
    accent: "cyan",
    size: { w: 760, h: 560 },
    singleton: false,
    summary: "View and edit text files (your changes stay in this browser)",
    status: "ready",
    keywords: ["editor", "text", "notepad", "vim", "nano", "edit", "file"],
  },
  games: {
    id: "games",
    title: "Games",
    accent: "green",
    size: { w: 480, h: 300 },
    singleton: true,
    summary: "Snake and Mines, two small games",
    status: "ready",
    keywords: ["games", "game", "play", "arcade", "fun", "snake", "mines"],
  },
  snake: {
    id: "snake",
    title: "Snake",
    accent: "green",
    size: { w: 640, h: 520 },
    singleton: true,
    summary: "A quick game: eat, grow, don't hit the walls",
    status: "ready",
    keywords: ["snake", "game", "games", "play", "arcade", "fun"],
  },
  engineering: {
    id: "engineering",
    title: "Engineering",
    accent: "cyan",
    // Height is fitted to the content once it renders.
    size: { w: 460, h: 520 },
    singleton: true,
    hidden: true,
    summary: "One engineering discipline from the About Me map",
    status: "ready",
    keywords: [],
  },
  academic: {
    id: "academic",
    title: "Education",
    accent: "green",
    // Height is fitted to the content once it renders.
    size: { w: 460, h: 480 },
    singleton: true,
    hidden: true,
    summary: "One item from the Education app: university, coursework, credential or training",
    status: "ready",
    keywords: [],
  },
  channel: {
    id: "channel",
    title: "Contact",
    accent: "green",
    // Height is fitted to the content once it renders.
    size: { w: 460, h: 420 },
    singleton: true,
    hidden: true,
    summary: "One contact channel: email draft, LinkedIn, GitHub or contact card",
    status: "ready",
    keywords: [],
  },
  mines: {
    id: "mines",
    title: "Mines",
    accent: "purple",
    size: { w: 460, h: 520 },
    singleton: true,
    summary: "A quick puzzle: clear the field without opening a mine",
    status: "ready",
    keywords: ["mines", "minesweeper", "game", "games", "play", "puzzle", "fun"],
  },
};

/**
 * Desktop shortcuts as two fixed columns, so the arrangement never depends
 * on the screen height: professional on the left, interactive on the right.
 * Phones show the same order as a grid, column by column.
 */
export const desktopColumns: readonly (readonly AppId[])[] = [
  ["home", "about", "projects", "experience", "education", "skills"],
  ["terminal", "workshop", "homelab", "games", "contact", "resume"],
];

/** Desktop shortcuts, in display (and keyboard) order. */
export const desktopShortcuts: AppId[] = desktopColumns.flat();

/** The games the Games app launches; each stays its own app and window. */
export const gameApps: readonly AppId[] = ["snake", "mines"];

/** Taskbar quick-launch pins. */
export const pinnedApps: AppId[] = ["home", "terminal", "projects", "resume"];

export const appList: AppDefinition[] = Object.values(apps).filter((a) => !a.hidden);

export function isAppId(value: string): value is AppId {
  return Object.prototype.hasOwnProperty.call(apps, value);
}

/**
 * Launcher / search ranking. Plain substring scoring — the list is short and
 * predictable beats clever here. Empty query returns everything in registry
 * order.
 */
export function searchApps(query: string): AppDefinition[] {
  const q = query.trim().toLowerCase();
  if (!q) return appList;
  const scored: { app: AppDefinition; score: number }[] = [];
  for (const app of appList) {
    const title = app.title.toLowerCase();
    const label = (app.label ?? "").toLowerCase();
    let score = 0;
    if (title === q || label === q) score = 100;
    else if (title.startsWith(q) || label.startsWith(q)) score = 80;
    else if (title.includes(q) || label.includes(q)) score = 60;
    else if (app.keywords.some((k) => k.startsWith(q))) score = 40;
    else if (app.keywords.some((k) => k.includes(q)) || app.summary.toLowerCase().includes(q)) score = 20;
    if (score) scored.push({ app, score });
  }
  return scored.sort((a, b) => b.score - a.score).map((s) => s.app);
}
