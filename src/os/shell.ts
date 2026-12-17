/**
 * KARIM.OS — SHELL
 * ================
 *
 * A small, stateful POSIX-flavoured shell over the virtual file system.
 * Pure: it takes the input and an environment, and returns output lines,
 * the new working directory and *effects* (open an app, clear the screen…)
 * for the Terminal app to carry out. No DOM, no React.
 *
 * Built-ins cover the file system (ls, cd, pwd, cat, tree, touch, mkdir, rm,
 * echo with `>` / `>>`, edit, open) and the system (help, clear, history,
 * whoami, hostname, uname, date, neofetch, exit). Anything else goes to the
 * portfolio's original command registry (`lib/commands.ts`: projects,
 * skills, ssh neurograsp, the easter eggs…), injected as `fallback`, whose
 * page navigations become app launches here.
 */
import type { AppId } from "./apps";
import { LOGO_BLOCK } from "./logo.ts";
import { appForPath, type AppTarget } from "./routes.ts";
import { HOME, VFS, basename, displayPath, resolvePath, type VNode } from "./vfs.ts";

export type Tone = "default" | "muted" | "green" | "cyan" | "purple" | "yellow" | "error";

export interface Line {
  text: string;
  tone?: Tone;
  /** Opens this internal route (as an app) when clicked. */
  href?: string;
  /** External link. */
  external?: string;
}

export interface Effects {
  open?: AppTarget;
  /** Opens a VFS path in the Text Editor. */
  edit?: string;
  openUrl?: string;
  clear?: boolean;
  /** Close this terminal window. */
  close?: boolean;
  frames?: Line[][];
  enterSession?: string;
  exitSession?: boolean;
}

export interface ShellResult extends Effects {
  lines: Line[];
  cwd: string;
}

/** Shape of the legacy registry's result (`lib/commands.ts`). */
export interface FallbackResult {
  lines: Line[];
  navigateTo?: string;
  openUrl?: string;
  clear?: boolean;
  frames?: Line[][];
  enterSession?: string;
  exitSession?: boolean;
}

export interface ShellEnv {
  vfs: VFS;
  cwd: string;
  /** Previous inputs, oldest first. */
  history: readonly string[];
  /** Remote session (e.g. the NeuroGrasp console) owning the input. */
  session?: string | null;
  fallback?: (input: string, ctx: { history: string[]; cwd: string; session?: string | null }) => FallbackResult;
  user?: string;
  host?: string;
  /** Milliseconds since the session started (uptime). */
  uptimeMs?: number;
  /** Terminal size in columns, for `ls` and `neofetch`. */
  columns?: number;
  now?: Date;
}

/* ── parsing ─────────────────────────────────────────────────────────────── */

/** Splits on whitespace, honouring single and double quotes and `\` escapes. */
export function tokenize(input: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quote: '"' | "'" | null = null;
  let has = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      if (ch === quote) quote = null;
      else if (ch === "\\" && quote === '"' && i + 1 < input.length) cur += input[++i];
      else cur += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      has = true;
    } else if (ch === "\\" && i + 1 < input.length) {
      cur += input[++i];
      has = true;
    } else if (/\s/.test(ch)) {
      if (has || cur) out.push(cur);
      cur = "";
      has = false;
    } else {
      cur += ch;
      has = true;
    }
  }
  if (has || cur) out.push(cur);
  return out;
}

function flags(args: string[]): { flags: Set<string>; rest: string[] } {
  const f = new Set<string>();
  const rest: string[] = [];
  for (const a of args) {
    if (/^-[a-zA-Z]+$/.test(a)) for (const c of a.slice(1)) f.add(c);
    else rest.push(a);
  }
  return { flags: f, rest };
}

const err = (text: string): Line => ({ text, tone: "error" });

/* ── built-ins ───────────────────────────────────────────────────────────── */

type Builtin = (args: string[], env: ShellEnv, raw: string) => Omit<ShellResult, "cwd"> & { cwd?: string };

const BUILTINS: Record<string, { help?: string; run: Builtin }> = {
  help: {
    help: "list commands",
    run: () => ({
      lines: [
        { text: "KARIM.OS shell — built-in commands", tone: "green" },
        { text: "" },
        ...Object.entries(BUILTINS)
          .filter(([, b]) => b.help)
          .map(([name, b]) => ({ text: `  ${name.padEnd(10)} ${b.help}` })),
        { text: "" },
        { text: "Portfolio commands still work too: projects, skills, experience, contact,", tone: "muted" },
        { text: "resume, ssh neurograsp … and a few you will have to find.", tone: "muted" },
      ],
    }),
  },
  pwd: { help: "print the working directory", run: (_a, env) => ({ lines: [{ text: env.cwd }] }) },
  cd: {
    help: "change directory",
    run: (args, env) => {
      const target = resolvePath(args[0] ?? "~", env.cwd);
      const node = env.vfs.get(target);
      if (!node) return { lines: [err(`cd: ${args[0]}: No such file or directory`)] };
      if (node.kind !== "dir") return { lines: [err(`cd: ${args[0]}: Not a directory`)] };
      return { lines: [], cwd: target };
    },
  },
  ls: {
    help: "list files (-a hidden, -l long)",
    run: (args, env) => {
      const { flags: f, rest } = flags(args);
      const targets = rest.length ? rest : ["."];
      const lines: Line[] = [];
      for (const t of targets) {
        const abs = resolvePath(t, env.cwd);
        const node = env.vfs.get(abs);
        if (!node) {
          lines.push(err(`ls: ${t}: No such file or directory`));
          continue;
        }
        if (targets.length > 1) lines.push({ text: `${t}:`, tone: "muted" });
        const entries: VNode[] = node.kind === "dir" ? env.vfs.list(abs, f.has("a")) : [node];
        if (f.has("l")) {
          for (const e of entries) {
            const perm = e.kind === "dir" ? "drwxr-xr-x" : e.readonly ? "-r--r--r--" : "-rw-r--r--";
            const size = e.kind === "file" ? String(e.content.length) : String(e.children.size);
            lines.push({ text: `${perm}  karim  ${size.padStart(6)}  ${e.name}${e.kind === "dir" ? "/" : ""}`, tone: e.kind === "dir" ? "cyan" : "default" });
          }
        } else {
          lines.push(...columns(entries.map((e) => e.name + (e.kind === "dir" ? "/" : "")), env.columns ?? 72));
        }
      }
      return { lines };
    },
  },
  tree: {
    help: "show a directory tree",
    run: (args, env) => {
      const abs = resolvePath(args[0] ?? ".", env.cwd);
      const node = env.vfs.get(abs);
      if (!node || node.kind !== "dir") return { lines: [err(`tree: ${args[0] ?? "."}: Not a directory`)] };
      const lines: Line[] = [{ text: displayPath(abs), tone: "cyan" }];
      let dirs = 0;
      let files = 0;
      const walk = (p: string, prefix: string) => {
        const items = env.vfs.list(p);
        items.forEach((it, i) => {
          const last = i === items.length - 1;
          lines.push({ text: `${prefix}${last ? "└── " : "├── "}${it.name}${it.kind === "dir" ? "/" : ""}`, tone: it.kind === "dir" ? "cyan" : "default" });
          if (it.kind === "dir") {
            dirs++;
            walk(`${p === "/" ? "" : p}/${it.name}`, prefix + (last ? "    " : "│   "));
          } else files++;
        });
      };
      walk(abs, "");
      lines.push({ text: "" }, { text: `${dirs} directories, ${files} files`, tone: "muted" });
      return { lines };
    },
  },
  cat: {
    help: "print files",
    run: (args, env) => {
      if (!args.length) return { lines: [err("cat: missing file operand")] };
      const lines: Line[] = [];
      for (const a of args) {
        const node = env.vfs.get(resolvePath(a, env.cwd));
        if (!node) lines.push(err(`cat: ${a}: No such file or directory`));
        else if (node.kind === "dir") lines.push(err(`cat: ${a}: Is a directory`));
        else lines.push(...node.content.replace(/\n$/, "").split("\n").map((text) => ({ text })));
      }
      return { lines };
    },
  },
  echo: {
    help: "print text (> file, >> append)",
    run: (_args, env, raw) => {
      const m = /^\s*echo\b(.*?)(?:\s*(>>?)\s*(\S+))?\s*$/.exec(raw);
      const text = tokenize(m?.[1] ?? "").join(" ");
      if (m?.[2]) {
        const abs = resolvePath(m[3], env.cwd);
        const prev = env.vfs.get(abs);
        if (prev?.kind === "dir") return { lines: [err(`echo: ${m[3]}: Is a directory`)] };
        const content = (m[2] === ">>" && prev?.kind === "file" ? prev.content : "") + text + "\n";
        const r = env.vfs.write(abs, content);
        return { lines: r.ok ? [] : [err(`echo: ${r.error}`)] };
      }
      return { lines: [{ text }] };
    },
  },
  touch: {
    help: "create an empty file",
    run: (args, env) => {
      const lines: Line[] = [];
      for (const a of args) {
        const abs = resolvePath(a, env.cwd);
        if (env.vfs.get(abs)) continue;
        const r = env.vfs.write(abs, "");
        if (!r.ok) lines.push(err(`touch: ${r.error}`));
      }
      return { lines: args.length ? lines : [err("touch: missing file operand")] };
    },
  },
  mkdir: {
    help: "create a directory",
    run: (args, env) => {
      if (!args.length) return { lines: [err("mkdir: missing operand")] };
      const lines: Line[] = [];
      for (const a of args) {
        const r = env.vfs.mkdir(resolvePath(a, env.cwd));
        if (!r.ok) lines.push(err(`mkdir: ${r.error}`));
      }
      return { lines };
    },
  },
  rm: {
    help: "remove files you created (-r for directories)",
    run: (args, env) => {
      const { flags: f, rest } = flags(args);
      if (!rest.length) return { lines: [err("rm: missing operand")] };
      const lines: Line[] = [];
      for (const a of rest) {
        const r = env.vfs.remove(resolvePath(a, env.cwd), f.has("r") || f.has("R"));
        if (!r.ok) lines.push(err(`rm: ${r.error}`));
      }
      return { lines };
    },
  },
  edit: {
    help: "open a file in the Text Editor",
    run: (args, env) => {
      if (!args[0]) return { lines: [err("edit: missing file operand")] };
      const abs = resolvePath(args[0], env.cwd);
      const node = env.vfs.get(abs);
      if (node?.kind === "dir") return { lines: [err(`edit: ${args[0]}: Is a directory`)] };
      if (!node) {
        const r = env.vfs.write(abs, "");
        if (!r.ok) return { lines: [err(`edit: ${r.error}`)] };
      }
      return { lines: [], edit: abs };
    },
  },
  open: {
    help: "open a file, folder or app",
    run: (args, env) => {
      const a = args[0];
      if (!a) return { lines: [err("open: missing operand")] };
      const abs = resolvePath(a, env.cwd);
      const node = env.vfs.get(abs);
      if (node?.kind === "dir") return { lines: [], open: { app: "home", arg: abs } };
      if (node?.kind === "file") {
        if (node.opens) return { lines: [], open: node.opens };
        return { lines: [], edit: abs };
      }
      const app = APP_NAMES[a.toLowerCase()];
      if (app) return { lines: [], open: { app } };
      return { lines: [err(`open: ${a}: No such file, folder or application`)] };
    },
  },
  clear: { help: "clear the screen", run: () => ({ lines: [], clear: true }) },
  history: {
    help: "show previous commands",
    run: (_a, env) => ({ lines: env.history.map((h, i) => ({ text: `${String(i + 1).padStart(4)}  ${h}` })) }),
  },
  whoami: { run: (_a, env) => ({ lines: [{ text: env.user ?? "karim" }] }) },
  hostname: { run: (_a, env) => ({ lines: [{ text: env.host ?? "portfolio" }] }) },
  uname: {
    run: (args) => ({
      lines: [{ text: args.includes("-a") ? "KARIM.OS portfolio 1.0.0-desktop #1 SMP web x86_64 GNU/Linux" : "KARIM.OS" }],
    }),
  },
  date: { run: (_a, env) => ({ lines: [{ text: (env.now ?? new Date()).toString() }] }) },
  neofetch: { help: "system information", run: (_a, env) => ({ lines: neofetch(env) }) },
  exit: {
    help: "close this terminal",
    run: () => ({ lines: [], close: true }),
  },
};

/** Names `open` accepts for applications. */
const APP_NAMES: Record<string, AppId> = {
  files: "home",
  home: "home",
  terminal: "terminal",
  projects: "projects",
  about: "about",
  experience: "experience",
  education: "education",
  skills: "skills",
  contact: "contact",
  resume: "resume",
  workshop: "workshop",
  editor: "editor",
  welcome: "welcome",
};

export const builtinNames = Object.keys(BUILTINS);

/* ── output helpers ──────────────────────────────────────────────────────── */

function columns(names: string[], width: number): Line[] {
  if (!names.length) return [];
  const col = Math.max(...names.map((n) => n.length)) + 2;
  const per = Math.max(1, Math.floor(width / col));
  const lines: Line[] = [];
  for (let i = 0; i < names.length; i += per) {
    lines.push({ text: names.slice(i, i + per).map((n) => n.padEnd(col)).join("").trimEnd() });
  }
  return lines;
}

function neofetch(env: ShellEnv): Line[] {
  const user = env.user ?? "karim";
  const host = env.host ?? "portfolio";
  const up = Math.floor((env.uptimeMs ?? 0) / 60000);
  const projects = env.vfs.list(`${HOME}/projects`).length;
  const info = [
    `${user}@${host}`,
    "-".repeat(user.length + host.length + 1),
    "OS: KARIM.OS Desktop Edition",
    "Kernel: 1.0.0-desktop",
    `Uptime: ${up} min`,
    "Shell: ksh (karim shell)",
    "WM: KARIM.OS window manager",
    `Projects: ${projects}`,
    "Theme: phosphor green on charcoal",
  ];
  const wide = (env.columns ?? 80) >= LOGO_BLOCK[0].length + 34;
  if (!wide) return [...LOGO_BLOCK.map((text) => ({ text, tone: "green" as const })), { text: "" }, ...info.map((text) => ({ text }))];
  const rows = Math.max(LOGO_BLOCK.length, info.length);
  const pad = " ".repeat(LOGO_BLOCK[0].length);
  return Array.from({ length: rows }, (_, i) => ({
    text: `${LOGO_BLOCK[i] ?? pad}   ${info[i] ?? ""}`.trimEnd(),
    tone: (i < LOGO_BLOCK.length ? "green" : "default") as Tone,
  }));
}

/* ── execution ───────────────────────────────────────────────────────────── */

export function execute(input: string, env: ShellEnv): ShellResult {
  const raw = input.trim();
  const cwd = env.cwd;
  if (!raw) return { lines: [], cwd };

  // A remote session (ssh neurograsp) owns the input until it exits.
  if (env.session && env.fallback) return fromFallback(env.fallback(raw, ctx(env)), cwd);

  const [cmd, ...args] = tokenize(raw);
  const builtin = BUILTINS[cmd];
  // `cd <project-slug>` and similar legacy forms fall through when the path
  // does not exist in the file system.
  if (builtin && !(cmd === "cd" && args[0] && !env.vfs.get(resolvePath(args[0], cwd)) && env.fallback)) {
    const r = builtin.run(args, env, raw);
    return { ...r, cwd: r.cwd ?? cwd };
  }
  if (env.fallback) return fromFallback(env.fallback(raw, ctx(env)), cwd);
  return { lines: [err(`ksh: ${cmd}: command not found`), { text: "Try 'help'.", tone: "muted" }], cwd };
}

function ctx(env: ShellEnv) {
  return { history: [...env.history], cwd: displayPath(env.cwd), session: env.session ?? null };
}

function fromFallback(r: FallbackResult, cwd: string): ShellResult {
  const out: ShellResult = {
    lines: r.lines.map((l) => ({ ...l, text: l.text.replace(/^bash: /, "ksh: ") })),
    cwd,
    clear: r.clear,
    frames: r.frames,
    openUrl: r.openUrl,
    enterSession: r.enterSession,
    exitSession: r.exitSession,
  };
  if (r.navigateTo) {
    const target = appForPath(r.navigateTo);
    if (target) out.open = target;
  }
  return out;
}

/* ── completion ──────────────────────────────────────────────────────────── */

/**
 * Tab completion for the last word: commands in first position, paths
 * otherwise. Returns the completed input and, when ambiguous, the options.
 */
export function complete(input: string, env: Pick<ShellEnv, "vfs" | "cwd">, extraCommands: readonly string[] = []): { input: string; options: string[] } {
  const m = /^(.*?)(\S*)$/.exec(input)!;
  const head = m[1];
  const word = m[2];
  let options: string[];
  if (!head.trim()) {
    options = [...new Set([...builtinNames, ...extraCommands])].filter((c) => c.startsWith(word)).sort();
  } else {
    const slash = word.lastIndexOf("/");
    const dirPart = slash >= 0 ? word.slice(0, slash + 1) : "";
    const base = slash >= 0 ? word.slice(slash + 1) : word;
    const abs = resolvePath(dirPart || ".", env.cwd);
    options = env.vfs
      .list(abs, base.startsWith("."))
      .filter((n) => n.name.startsWith(base))
      .map((n) => dirPart + n.name + (n.kind === "dir" ? "/" : ""));
  }
  if (!options.length) return { input, options: [] };
  if (options.length === 1) {
    const done = options[0];
    return { input: head + done + (done.endsWith("/") ? "" : " "), options: [] };
  }
  let prefix = options[0];
  for (const o of options) while (!o.startsWith(prefix)) prefix = prefix.slice(0, -1);
  return { input: head + (prefix.length > word.length ? prefix : word), options };
}

export { basename, displayPath, HOME };
