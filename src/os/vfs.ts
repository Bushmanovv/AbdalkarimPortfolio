/**
 * KARIM.OS — VIRTUAL FILE SYSTEM
 * ==============================
 *
 * A read-mostly Unix-style tree, generated from the portfolio's data files
 * (`src/data/*`) — nothing is copied by hand, so the files always say what
 * the site says. The shell, the Files app and the Text Editor all read it.
 *
 *   /home/karim/
 *     README.md               about.md  contact.md  skills.md  education.md
 *     Resume.pdf              → opens the Resume app
 *     projects/<slug>.md      one per published project
 *     experience/<n>-<company>.md
 *     .profile                (hidden)
 *   /etc/os-release           /etc/motd
 *   /tmp/                     writable scratch space
 *
 * Two kinds of node live in one tree:
 *  - system nodes (`system: true`) are generated from the data. They can be
 *    read, copied and edited (an edit is a per-visitor override), but never
 *    removed or moved;
 *  - visitor nodes are everything a visitor creates.
 * `snapshot()` captures only the visitor's side (their files and folders,
 * plus overrides of system files keyed by the original's hash), and
 * `restore()` replays it onto a freshly generated tree. Portfolio updates can
 * therefore add or change system files without ever overwriting a visitor's
 * file, and nothing a visitor types can alter the portfolio itself
 * (see `os/persistence.ts` for where snapshots are stored).
 *
 * Pure: no DOM, no React. Paths are POSIX strings; `~` is /home/karim.
 */
import type { AppId } from "./apps";

/** The slice of the portfolio's data the tree is generated from. Injected
 *  (see `os/portfolio-fs.ts`) so this module stays free of app imports and
 *  testable under plain `node --test`. */
export interface PortfolioData {
  profile: {
    name: string;
    username: string;
    host: string;
    primaryTitle: string;
    location: string;
    email: string;
    github: string;
    linkedin: string;
    status: string;
    welcomeIntro: string;
    welcomeDomains: readonly string[];
  };
  languages: readonly { language: string; level: string }[];
  projects: readonly {
    slug: string;
    title: string;
    categoryLabel: string;
    year?: string;
    role?: string;
    description: string;
    overview?: string[];
    features?: string[];
    results?: string[];
    metrics?: { value: string; label: string; review?: string }[];
    technologies: string[];
    github?: string;
  }[];
  experience: readonly {
    company: string;
    role: string;
    location: string;
    period: string;
    current?: boolean;
    summary: string;
    highlights: string[];
    technologies: string[];
    competencies?: string[];
  }[];
  skillGroups: readonly { label: string; items: string[] }[];
  education: { institution: string; degree: string; year: string; location: string; coursework: string[] };
  certifications: readonly { issuer: string; title: string; year?: string }[];
}

export const HOME = "/home/karim";

export interface VFile {
  kind: "file";
  name: string;
  /** Text content (generated or edited). */
  content: string;
  /** Opening the file launches this app instead of the editor. */
  opens?: { app: AppId; arg?: string };
  /** Generated from data and not edited: shown read-only. */
  readonly?: boolean;
  /** Part of the generated portfolio tree (possibly overridden by an edit). */
  system?: boolean;
  /** A system file the visitor has edited. */
  modified?: boolean;
  /** Last modification, ms since the epoch. Generated files have none. */
  mtime?: number;
}

export interface VDir {
  kind: "dir";
  name: string;
  children: Map<string, VNode>;
  readonly?: boolean;
  system?: boolean;
  mtime?: number;
}

/** What a VFS operation returns. */
export type FsResult = { ok: true } | { ok: false; error: string };

/** The visitor's side of the tree, as stored between visits. Paths are
 *  absolute; parents precede children. `b` marks an override of a system
 *  file and holds the hash of the generated content it was based on. */
export type FsEntry =
  | { p: string; t: "d"; m?: number }
  | { p: string; t: "f"; c: string; m?: number; b?: string };

export interface RestoreReport {
  restored: number;
  /** Entries kept under a new name because a portfolio update took theirs. */
  conflicts: { from: string; to: string }[];
  /** Entries that could not be placed (e.g. their parent became a file). */
  dropped: string[];
}

/** Storage limits for visitor data (UTF-16 code units ≈ bytes for text). */
export const FS_LIMITS = { file: 256 * 1024, total: 1024 * 1024, entries: 2000 };

export type VNode = VFile | VDir;

/* ── generation ──────────────────────────────────────────────────────────── */

const file = (name: string, content: string, extra: Partial<VFile> = {}): VFile => ({
  kind: "file",
  name,
  content,
  readonly: true,
  system: true,
  ...extra,
});

const dir = (name: string, nodes: VNode[], readonly = true): VDir => ({
  kind: "dir",
  name,
  children: new Map(nodes.map((n) => [n.name, n])),
  readonly,
  system: true,
});

/** FNV-1a, 32-bit, hex. Identifies a generated file's content cheaply. */
export function contentHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** `notes.md` → `notes.local.md`, then `notes.local-2.md`, … */
function conflictName(abs: string, taken: (p: string) => boolean): string {
  const dir = dirname(abs);
  const name = basename(abs);
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  for (let i = 1; ; i++) {
    const candidate = `${dir === "/" ? "" : dir}/${stem}.local${i > 1 ? `-${i}` : ""}${ext}`;
    if (!taken(candidate)) return candidate;
  }
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function bullets(items: readonly string[] | undefined): string {
  return (items ?? []).map((i) => `- ${i}`).join("\n");
}

function projectMarkdown(p: PortfolioData["projects"][number]): string {
  const parts = [
    `# ${p.title}`,
    "",
    `${p.categoryLabel}${p.year ? ` · ${p.year}` : ""}${p.role ? ` · ${p.role}` : ""}`,
    "",
    p.description,
  ];
  if (p.overview?.length) parts.push("", "## Overview", "", p.overview.join("\n\n"));
  if (p.features?.length) parts.push("", "## Features", "", bullets(p.features));
  if (p.results?.length) parts.push("", "## Results", "", bullets(p.results));
  // Unconfirmed figures (`review`) are never published as fact.
  const metrics = p.metrics?.filter((m) => !m.review) ?? [];
  if (metrics.length) parts.push("", "## Metrics", "", metrics.map((m) => `- ${m.value} — ${m.label}`).join("\n"));
  parts.push("", "## Stack", "", p.technologies.join(", "));
  if (p.github) parts.push("", `Source: ${p.github}`);
  parts.push("", `Open in Projects: open ~/projects/${p.slug}.md`);
  return parts.join("\n") + "\n";
}

function experienceMarkdown(e: PortfolioData["experience"][number]): string {
  return [
    `# ${e.role} — ${e.company}`,
    "",
    `${e.period} · ${e.location}${e.current ? " · current" : ""}`,
    "",
    e.summary,
    "",
    bullets(e.highlights),
    "",
    `Stack: ${[...e.technologies, ...(e.competencies ?? [])].join(", ")}`,
    "",
  ].join("\n");
}

function buildTree(d: PortfolioData): VDir {
  const { profile, languages, experience, skillGroups, education, certifications } = d;
  const projects = dir(
    "projects",
    d.projects.map((p) => file(`${p.slug}.md`, projectMarkdown(p), { opens: { app: "projects", arg: p.slug } })),
  );

  const exp = dir(
    "experience",
    experience.map((e, i) => file(`${String(i + 1).padStart(2, "0")}-${slugify(e.company)}.md`, experienceMarkdown(e))),
  );

  const about = [
    `# ${profile.name}`,
    "",
    `${profile.primaryTitle} · ${profile.location}`,
    "",
    profile.welcomeIntro,
    "",
    `Disciplines: ${profile.welcomeDomains.join(" · ")}`,
    "",
    `Languages: ${languages.map((l) => `${l.language} (${l.level})`).join(", ")}`,
    "",
  ].join("\n");

  const contact = [
    "# Contact",
    "",
    `Email     ${profile.email}`,
    `GitHub    ${profile.github}`,
    `LinkedIn  ${profile.linkedin}`,
    `Location  ${profile.location}`,
    "",
    `Status: ${profile.status}`,
    "",
  ].join("\n");

  const skills = [
    "# Skills",
    "",
    ...skillGroups.flatMap((g) => [`## ${g.label}`, "", g.items.join(", "), ""]),
  ].join("\n");

  const edu = [
    "# Education",
    "",
    `${education.degree} — ${education.institution}`,
    `${education.year} · ${education.location}`,
    "",
    "## Coursework",
    "",
    bullets(education.coursework),
    "",
    ...(certifications.length
      ? ["## Certifications", "", certifications.map((c) => `- ${c.title} — ${c.issuer}${c.year ? ` (${c.year})` : ""}`).join("\n"), ""]
      : []),
  ].join("\n");

  const readme = [
    "# Welcome to KARIM.OS",
    "",
    "This home directory is the portfolio, as files.",
    "",
    "  about.md        who I am",
    "  projects/       one file per project",
    "  experience/     one file per role",
    "  skills.md       what I work with",
    "  education.md    degree and coursework",
    "  contact.md      how to reach me",
    "  Resume.pdf      the résumé",
    "",
    "Try:  ls · cd projects · cat about.md · open Resume.pdf · neofetch · help",
    "",
  ].join("\n");

  const home = dir("karim", [
    file("README.md", readme),
    file("about.md", about, { opens: { app: "about" } }),
    file("contact.md", contact, { opens: { app: "contact" } }),
    file("skills.md", skills, { opens: { app: "skills" } }),
    file("education.md", edu, { opens: { app: "education" } }),
    file("Resume.pdf", "%PDF — binary file. Use `open Resume.pdf`.\n", { opens: { app: "resume" } }),
    projects,
    exp,
    file(".profile", `export USER=${profile.username}\nexport HOST=${profile.host}\nexport SHELL=/bin/ksh\n`),
  ]);

  const etc = dir("etc", [
    file("os-release", 'NAME="KARIM.OS"\nVERSION="Desktop Edition"\nID=karimos\nPRETTY_NAME="KARIM.OS Desktop Edition"\n'),
    file("motd", "Welcome to KARIM.OS. Type `help` to see what this shell can do.\n"),
    file("hostname", `${profile.host}\n`),
  ]);

  return dir("", [dir("home", [home]), etc, dir("tmp", [], false)]);
}

/* ── paths ───────────────────────────────────────────────────────────────── */

/** Resolves `input` against `cwd` into a normalised absolute path. */
export function resolvePath(input: string, cwd: string): string {
  let p = input.trim() || "~";
  if (p === "~" || p.startsWith("~/")) p = HOME + p.slice(1);
  if (!p.startsWith("/")) p = `${cwd.replace(/\/$/, "")}/${p}`;
  const out: string[] = [];
  for (const part of p.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  return "/" + out.join("/");
}

/** `/home/karim/projects` → `~/projects`. */
export function displayPath(abs: string): string {
  if (abs === HOME) return "~";
  if (abs.startsWith(HOME + "/")) return "~" + abs.slice(HOME.length);
  return abs;
}

export const basename = (abs: string) => abs.split("/").filter(Boolean).pop() ?? "/";
export const dirname = (abs: string) => {
  const parts = abs.split("/").filter(Boolean);
  parts.pop();
  return "/" + parts.join("/");
};

/* ── file system ─────────────────────────────────────────────────────────── */

const join = (parent: string, name: string) => `${parent === "/" ? "" : parent}/${name}`;

export class VFS {
  private root: VDir;
  private readonly data: PortfolioData;
  /** Content hash of every generated file, by path — for override checks. */
  private systemHashes = new Map<string, string>();
  private readonly now: () => number;
  /** Monotonic; bumped on every change, so views can re-read. */
  version = 0;
  private listeners = new Set<() => void>();
  private quiet = false;

  constructor(data: PortfolioData, options: { now?: () => number } = {}) {
    this.data = data;
    this.now = options.now ?? Date.now;
    this.root = this.generate();
  }

  private generate(): VDir {
    const root = buildTree(this.data);
    this.systemHashes.clear();
    const walk = (d: VDir, p: string) => {
      for (const n of d.children.values()) {
        const abs = join(p, n.name);
        if (n.kind === "dir") walk(n, abs);
        else this.systemHashes.set(abs, contentHash(n.content));
      }
    };
    walk(root, "/");
    return root;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private changed() {
    this.version++;
    if (!this.quiet) this.listeners.forEach((fn) => fn());
  }

  get(abs: string): VNode | null {
    let node: VNode = this.root;
    for (const part of abs.split("/").filter(Boolean)) {
      if (node.kind !== "dir") return null;
      const next = node.children.get(part);
      if (!next) return null;
      node = next;
    }
    return node;
  }

  /** Directory entries, sorted: directories first, then names; hidden files
   *  only when asked. */
  list(abs: string, all = false): VNode[] {
    const node = this.get(abs);
    if (!node || node.kind !== "dir") return [];
    return [...node.children.values()]
      .filter((n) => all || !n.name.startsWith("."))
      .sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "dir" ? -1 : 1));
  }

  /** Bytes held by visitor files and overrides (what storage must hold). */
  usage(): { bytes: number; entries: number } {
    let bytes = 0;
    let entries = 0;
    const walk = (d: VDir) => {
      for (const n of d.children.values()) {
        if (n.kind === "dir") {
          if (!n.system) entries++;
          walk(n);
        } else if (!n.system || n.modified) {
          entries++;
          bytes += n.content.length;
        }
      }
    };
    walk(this.root);
    return { bytes, entries };
  }

  private fits(addBytes: number, addEntries: number, replacing = 0): FsResult {
    const u = this.usage();
    if (u.entries + addEntries > FS_LIMITS.entries) return { ok: false, error: "No space left on device (too many files)" };
    if (u.bytes - replacing + addBytes > FS_LIMITS.total) return { ok: false, error: "No space left on device (1 MB limit)" };
    return { ok: true };
  }

  /** Writes a text file (creating it if needed). A generated file may be
   *  edited too: the edit becomes the visitor's override of it. */
  write(abs: string, content: string): FsResult {
    const parent = this.get(dirname(abs));
    if (!parent || parent.kind !== "dir") return { ok: false, error: `${displayPath(dirname(abs))}: No such directory` };
    const name = basename(abs);
    if (!name || abs === "/") return { ok: false, error: `${displayPath(abs)}: Is a directory` };
    const existing = parent.children.get(name);
    if (existing?.kind === "dir") return { ok: false, error: `${displayPath(abs)}: Is a directory` };
    if (content.length > FS_LIMITS.file) return { ok: false, error: `${displayPath(abs)}: File too large (256 KB limit)` };
    const counted = existing && (!existing.system || existing.modified) ? existing.content.length : 0;
    const room = this.fits(content.length, existing && (!existing.system || existing.modified) ? 0 : 1, counted);
    if (!room.ok) return room;
    if (existing?.system) {
      parent.children.set(name, { ...existing, content, readonly: false, modified: true, mtime: this.now() });
    } else {
      parent.children.set(name, { kind: "file", name, content, mtime: this.now() });
    }
    this.changed();
    return { ok: true };
  }

  mkdir(abs: string, parents = false): FsResult {
    if (parents) {
      let p = "";
      for (const part of abs.split("/").filter(Boolean)) {
        p += "/" + part;
        const n = this.get(p);
        if (n?.kind === "file") return { ok: false, error: `${displayPath(p)}: Not a directory` };
        if (!n) {
          const r = this.mkdir(p);
          if (!r.ok) return r;
        }
      }
      return { ok: true };
    }
    const parent = this.get(dirname(abs));
    if (!parent || parent.kind !== "dir") return { ok: false, error: `${displayPath(dirname(abs))}: No such directory` };
    const name = basename(abs);
    if (parent.children.has(name) || abs === "/") return { ok: false, error: `${displayPath(abs)}: File exists` };
    const room = this.fits(0, 1);
    if (!room.ok) return room;
    parent.children.set(name, { kind: "dir", name, children: new Map(), mtime: this.now() });
    this.changed();
    return { ok: true };
  }

  remove(abs: string, recursive = false): FsResult {
    const node = this.get(abs);
    if (!node || abs === "/") return { ok: false, error: `${displayPath(abs)}: No such file or directory` };
    if (node.system) return { ok: false, error: `${displayPath(abs)}: Permission denied (portfolio files are read-only; copies in /tmp are yours)` };
    if (node.kind === "dir" && node.children.size && !recursive) return { ok: false, error: `${displayPath(abs)}: Directory not empty` };
    const parent = this.get(dirname(abs)) as VDir;
    parent.children.delete(node.name);
    this.changed();
    return { ok: true };
  }

  /** `mv`: renames or moves the visitor's own files and folders. Moving onto
   *  an existing directory moves into it; onto a visitor file replaces it. */
  move(src: string, dst: string): FsResult {
    const node = this.get(src);
    if (!node || src === "/") return { ok: false, error: `${displayPath(src)}: No such file or directory` };
    if (node.system) return { ok: false, error: `${displayPath(src)}: Permission denied (portfolio files cannot be moved; use cp)` };
    let target = dst;
    const at = this.get(dst);
    if (at?.kind === "dir") target = join(dst, node.name);
    if (target === src) return { ok: true };
    if (target.startsWith(src + "/")) return { ok: false, error: `cannot move ${displayPath(src)} into itself` };
    const parent = this.get(dirname(target));
    if (!parent || parent.kind !== "dir") return { ok: false, error: `${displayPath(dirname(target))}: No such directory` };
    const existing = parent.children.get(basename(target));
    if (existing) {
      if (existing.system) return { ok: false, error: `${displayPath(target)}: Permission denied` };
      if (existing.kind === "dir") return { ok: false, error: `${displayPath(target)}: Directory exists` };
      if (node.kind === "dir") return { ok: false, error: `${displayPath(target)}: Not a directory` };
    }
    (this.get(dirname(src)) as VDir).children.delete(node.name);
    const name = basename(target);
    parent.children.set(name, { ...node, name, mtime: this.now() });
    this.changed();
    return { ok: true };
  }

  /** `cp`: copies any file (portfolio files included) as a visitor file;
   *  directories need `recursive`. */
  copy(src: string, dst: string, recursive = false): FsResult {
    const node = this.get(src);
    if (!node) return { ok: false, error: `${displayPath(src)}: No such file or directory` };
    if (node.kind === "dir" && !recursive) return { ok: false, error: `${displayPath(src)}: Is a directory (use cp -r)` };
    let target = dst;
    if (this.get(dst)?.kind === "dir") target = join(dst, node.name);
    if (node.kind === "dir" && (target === src || target.startsWith(src + "/"))) return { ok: false, error: `cannot copy ${displayPath(src)} into itself` };
    if (node.kind === "file") {
      const r = this.write(target, node.content);
      // A copy of a portfolio file opens the same way the original does.
      const placed = this.get(target);
      if (r.ok && placed?.kind === "file" && !placed.system && node.opens) placed.opens = node.opens;
      return r;
    }
    const made = this.get(target) ? { ok: true as const } : this.mkdir(target);
    if (!made.ok) return made;
    for (const child of node.children.values()) {
      const r = this.copy(join(src, child.name), join(target, child.name), true);
      if (!r.ok) return r;
    }
    return { ok: true };
  }

  /* ── persistence ─────────────────────────────────────────────────────── */

  /** The visitor's side of the tree: their folders and files, and edits of
   *  portfolio files (with the hash of the original they were based on). */
  snapshot(): FsEntry[] {
    const out: FsEntry[] = [];
    const walk = (d: VDir, p: string) => {
      for (const n of d.children.values()) {
        const abs = join(p, n.name);
        if (n.kind === "dir") {
          if (!n.system) out.push({ p: abs, t: "d", m: n.mtime });
          walk(n, abs);
        } else if (!n.system) {
          out.push({ p: abs, t: "f", c: n.content, m: n.mtime });
        } else if (n.modified) {
          out.push({ p: abs, t: "f", c: n.content, m: n.mtime, b: this.systemHashes.get(abs) });
        }
      }
    };
    walk(this.root, "/");
    return out;
  }

  /**
   * Replays a snapshot onto the generated tree. System content always wins
   * its path: a visitor entry whose path the portfolio now uses, or an edit
   * of a portfolio file that has since changed, is kept beside it under a
   * `.local` name instead of being lost or overwriting anything.
   */
  restore(entries: readonly FsEntry[]): RestoreReport {
    const report: RestoreReport = { restored: 0, conflicts: [], dropped: [] };
    this.quiet = true;
    try {
      const sorted = [...entries].sort((a, b) => a.p.split("/").length - b.p.split("/").length);
      for (const e of sorted) {
        const abs = resolvePath(e.p, "/");
        if (abs === "/") continue;
        const ensured = this.mkdir(dirname(abs), true);
        const parent = this.get(dirname(abs));
        if (!ensured.ok || parent?.kind !== "dir") {
          report.dropped.push(abs);
          continue;
        }
        const existing = this.get(abs);
        if (e.t === "d") {
          if (existing?.kind === "dir") continue;
          let target = abs;
          if (existing) {
            target = conflictName(abs, (p) => !!this.get(p));
            report.conflicts.push({ from: abs, to: target });
          }
          if (!this.mkdir(target).ok) report.dropped.push(abs);
          else {
            const made = this.get(target);
            if (made && e.m) made.mtime = e.m;
            report.restored++;
          }
          continue;
        }
        // Files.
        if (e.b !== undefined && existing?.kind === "file" && existing.system && this.systemHashes.get(abs) === e.b) {
          if (this.write(abs, e.c).ok) {
            const n = this.get(abs);
            if (n && e.m) n.mtime = e.m;
            report.restored++;
          } else report.dropped.push(abs);
          continue;
        }
        let target = abs;
        if (existing) {
          target = conflictName(abs, (p) => !!this.get(p));
          report.conflicts.push({ from: abs, to: target });
        }
        if (this.write(target, e.c).ok) {
          const n = this.get(target);
          if (n && e.m) n.mtime = e.m;
          report.restored++;
        } else report.dropped.push(abs);
      }
    } finally {
      this.quiet = false;
    }
    this.changed();
    return report;
  }

  /** Back to the generated tree: every visitor file and edit is discarded. */
  reset(): void {
    this.root = this.generate();
    this.changed();
  }
}
