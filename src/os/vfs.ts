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
 * Changes made in the session (new files, edits, deletions) live in an
 * overlay map, never in the generated tree, so a reload restores the
 * original and nothing a visitor types can alter the portfolio itself.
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
    metrics?: { value: string; label: string }[];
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
  /** Generated from data: read-only unless the overlay replaces it. */
  readonly?: boolean;
}

export interface VDir {
  kind: "dir";
  name: string;
  children: Map<string, VNode>;
  readonly?: boolean;
}

export type VNode = VFile | VDir;

/* ── generation ──────────────────────────────────────────────────────────── */

const file = (name: string, content: string, extra: Partial<VFile> = {}): VFile => ({
  kind: "file",
  name,
  content,
  readonly: true,
  ...extra,
});

const dir = (name: string, nodes: VNode[], readonly = true): VDir => ({
  kind: "dir",
  name,
  children: new Map(nodes.map((n) => [n.name, n])),
  readonly,
});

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
  if (p.metrics?.length) parts.push("", "## Metrics", "", p.metrics.map((m) => `- ${m.value} — ${m.label}`).join("\n"));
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
    `Stack: ${e.technologies.join(", ")}`,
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

/* ── file system with a session overlay ──────────────────────────────────── */

export class VFS {
  private root: VDir;
  /** Monotonic; bumped on every change, so views can re-read. */
  version = 0;
  private listeners = new Set<() => void>();

  constructor(data: PortfolioData) {
    this.root = buildTree(data);
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private changed() {
    this.version++;
    this.listeners.forEach((fn) => fn());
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

  /** Writes a text file (creating it if needed). Generated files may be
   *  edited too: the edit replaces them for this session only. */
  write(abs: string, content: string): { ok: true } | { ok: false; error: string } {
    const parent = this.get(dirname(abs));
    if (!parent || parent.kind !== "dir") return { ok: false, error: `${displayPath(dirname(abs))}: No such directory` };
    const name = basename(abs);
    const existing = parent.children.get(name);
    if (existing?.kind === "dir") return { ok: false, error: `${displayPath(abs)}: Is a directory` };
    parent.children.set(name, { kind: "file", name, content, opens: existing?.kind === "file" ? existing.opens : undefined });
    this.changed();
    return { ok: true };
  }

  mkdir(abs: string): { ok: true } | { ok: false; error: string } {
    const parent = this.get(dirname(abs));
    if (!parent || parent.kind !== "dir") return { ok: false, error: `${displayPath(dirname(abs))}: No such directory` };
    const name = basename(abs);
    if (parent.children.has(name)) return { ok: false, error: `${displayPath(abs)}: File exists` };
    parent.children.set(name, { kind: "dir", name, children: new Map() });
    this.changed();
    return { ok: true };
  }

  remove(abs: string, recursive = false): { ok: true } | { ok: false; error: string } {
    const node = this.get(abs);
    if (!node || abs === "/") return { ok: false, error: `${displayPath(abs)}: No such file or directory` };
    if (node.kind === "dir" && node.children.size && !recursive) return { ok: false, error: `${displayPath(abs)}: Directory not empty` };
    if (node.readonly) return { ok: false, error: `${displayPath(abs)}: Permission denied (portfolio files are read-only; copies in /tmp are yours)` };
    const parent = this.get(dirname(abs)) as VDir;
    parent.children.delete(node.name);
    this.changed();
    return { ok: true };
  }
}

