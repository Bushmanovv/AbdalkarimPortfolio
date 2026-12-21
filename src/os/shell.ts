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
 * mv, cp, echo, edit, open, df), text filters (grep, wc, head, tail, sort) and
 * the system (help, clear, history, reset, whoami, hostname, uname, date,
 * neofetch, true, false, exit) and the `asgard` app command. Anything else goes to the portfolio's
 * original command registry (`lib/commands.ts`: projects, skills,
 * ssh neurograsp, the easter eggs…), injected as `fallback`, whose page
 * navigations become app launches here.
 *
 * Command lines are parsed, never evaluated: `parse` turns the input into
 * a list of pipelines joined by `;`, `&&` and `||`, each pipeline a list of
 * commands joined by `|`, each command an argument vector with an optional
 * `>` / `>>` redirection. Only names in BUILTINS (or the frozen legacy
 * registry) can run. See docs/architecture.md ("Terminal") for the syntax.
 */
import { ASGARD_MODULES } from "../data/asgard-modules.ts";
import type { AppId } from "./apps";
import { isModuleId } from "./asgard-model.ts";
import { LOGO_BLOCK } from "./logo.ts";
import { appForPath, type AppTarget } from "./routes.ts";
import { FS_LIMITS, HOME, VFS, basename, displayPath, resolvePath, type VNode } from "./vfs.ts";

export type Tone = "default" | "muted" | "green" | "cyan" | "purple" | "yellow" | "error";

export interface Line {
  text: string;
  tone?: Tone;
  /** Opens this internal route (as an app) when clicked. */
  href?: string;
  /** External link. */
  external?: string;
}

/** An app launch requested by a command, in the order the commands ran. */
export type Launch = { open: AppTarget } | { edit: string };

/** Stored data a command asked to clear (`reset`, `history -c`). */
export type ResetScope = "files" | "desktop" | "history" | "all";

export interface Effects {
  open?: AppTarget;
  /** Opens a VFS path in the Text Editor. */
  edit?: string;
  /** Every launch of a command line, in order (`open` / `edit` are the last). */
  launches?: Launch[];
  reset?: ResetScope;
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
  /** Exit status of the last command that ran (0 = success). */
  status: number;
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
  /** Status of the previous command line, for `$?`. */
  lastStatus?: number;
}

/* ── parsing ─────────────────────────────────────────────────────────────── */

/** Stands in for an unquoted / double-quoted `$?` until execution. */
const STATUS_MARK = "\u0001";

/** Splits on whitespace, honouring single and double quotes and `\` escapes.
 *  Operators are not recognised here (see `parse`). */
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

export type ChainOp = ";" | "&&" | "||";
type Token = { kind: "word"; text: string; start: number; end: number } | { kind: "op"; op: ChainOp | "|" | ">" | ">>"; start: number };

export interface Command {
  argv: string[];
  redirect?: { op: ">" | ">>"; target: string };
  /** The command's own source text (no redirection), for the legacy registry. */
  src: string;
}

export interface Pipeline {
  commands: Command[];
}

/** `op` joins this pipeline to the previous one (null for the first). */
export type Chain = { op: ChainOp | null; pipeline: Pipeline }[];

export class ShellSyntaxError extends Error {}

/** Upper bounds that keep a single line cheap to run. */
export const LIMITS = { commands: 32, pipeBytes: 256 * 1024 };

function lex(input: string): Token[] {
  const tokens: Token[] = [];
  let cur = "";
  let has = false;
  let start = 0;
  let quote: '"' | "'" | null = null;
  const flush = (end: number) => {
    if (has) tokens.push({ kind: "word", text: cur, start, end });
    cur = "";
    has = false;
  };
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      if (ch === quote) quote = null;
      else if (ch === "\\" && quote === '"' && i + 1 < input.length) cur += input[++i];
      else if (ch === "$" && input[i + 1] === "?" && quote === '"') {
        cur += STATUS_MARK;
        i++;
      } else cur += ch;
      continue;
    }
    const begin = () => {
      if (!has) start = i;
      has = true;
    };
    if (ch === '"' || ch === "'") {
      begin();
      quote = ch;
    } else if (ch === "\\" && i + 1 < input.length) {
      begin();
      cur += input[++i];
    } else if (/\s/.test(ch)) {
      flush(i);
    } else if (ch === ";" || ch === "|" || ch === "&" || ch === ">") {
      flush(i);
      const two = input.slice(i, i + 2);
      if (two === "&&" || two === "||" || two === ">>") {
        tokens.push({ kind: "op", op: two, start: i });
        i++;
      } else if (ch === "&") {
        throw new ShellSyntaxError("background jobs (&) are not supported");
      } else {
        tokens.push({ kind: "op", op: ch as ";" | "|" | ">", start: i });
      }
    } else if (ch === "$" && input[i + 1] === "?") {
      begin();
      cur += STATUS_MARK;
      i++;
    } else {
      begin();
      cur += ch;
    }
  }
  if (quote) throw new ShellSyntaxError(`unexpected end of input (unclosed ${quote})`);
  flush(input.length);
  return tokens;
}

/**
 * Parses one command line into a chain of pipelines. Throws
 * `ShellSyntaxError` for malformed input (a dangling operator, an empty
 * command, a redirection without a target, an unclosed quote).
 */
export function parse(input: string): Chain {
  const tokens = lex(input);
  const chain: Chain = [];
  let op: ChainOp | null = null;
  let pipeline: Command[] = [];
  let words: Token[] = [];
  let redirect: Command["redirect"];
  const near = (t?: Token) => (t ? (t.kind === "op" ? t.op : t.text) : "newline");

  const endCommand = (at: Token | undefined) => {
    if (!words.length) throw new ShellSyntaxError(`syntax error near unexpected token \`${near(at)}'`);
    const first = words[0] as Extract<Token, { kind: "word" }>;
    const last = words[words.length - 1] as Extract<Token, { kind: "word" }>;
    pipeline.push({
      argv: words.map((w) => (w as Extract<Token, { kind: "word" }>).text),
      redirect,
      src: input.slice(first.start, last.end),
    });
    words = [];
    redirect = undefined;
  };

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.kind === "word") {
      words.push(t);
      continue;
    }
    if (t.op === ">" || t.op === ">>") {
      const target = tokens[i + 1];
      if (!target || target.kind !== "word") throw new ShellSyntaxError(`syntax error near unexpected token \`${near(target)}'`);
      redirect = { op: t.op, target: target.text };
      i++;
      continue;
    }
    endCommand(t);
    if (t.op === "|") continue;
    chain.push({ op, pipeline: { commands: pipeline } });
    pipeline = [];
    op = t.op;
  }
  if (words.length || redirect) endCommand(undefined);
  else if (pipeline.length) throw new ShellSyntaxError("syntax error near unexpected token `newline'");
  else if (op && op !== ";") throw new ShellSyntaxError("syntax error near unexpected token `newline'");
  if (pipeline.length) chain.push({ op, pipeline: { commands: pipeline } });
  const count = chain.reduce((n, c) => n + c.pipeline.commands.length, 0);
  if (count > LIMITS.commands) throw new ShellSyntaxError(`too many commands in one line (limit ${LIMITS.commands})`);
  return chain;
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

interface Io {
  /** Text piped in from the previous command, if any. */
  stdin?: string;
  /** False when output goes to a pipe or a file (ls prints one per line). */
  tty: boolean;
}

type BuiltinOut = Omit<ShellResult, "cwd" | "status"> & { cwd?: string; status?: number };
type Builtin = (args: string[], env: ShellEnv, io: Io) => BuiltinOut;

/** Text of stdin, or of the named files, for the filters. */
function inputOf(name: string, files: string[], env: ShellEnv, io: Io): { text?: string; errors: Line[] } {
  if (!files.length) return io.stdin !== undefined ? { text: io.stdin, errors: [] } : { errors: [err(`${name}: no input (pipe text into it or name a file)`)] };
  const errors: Line[] = [];
  const parts: string[] = [];
  for (const f of files) {
    const node = env.vfs.get(resolvePath(f, env.cwd));
    if (!node) errors.push(err(`${name}: ${f}: No such file or directory`));
    else if (node.kind === "dir") errors.push(err(`${name}: ${f}: Is a directory`));
    else parts.push(node.content.replace(/\n$/, ""));
  }
  return { text: parts.length ? parts.join("\n") : undefined, errors };
}

const toLines = (text: string): Line[] => (text === "" ? [] : text.split("\n").map((t) => ({ text: t })));

/** `-n 5` or `-5` → 5. */
function countArg(args: string[], fallback = 10): { n: number; rest: string[]; bad?: string } {
  const rest: string[] = [];
  let n = fallback;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "-n") {
      const v = Number(args[++i]);
      if (!Number.isInteger(v) || v < 0) return { n, rest, bad: args[i] ?? "" };
      n = v;
    } else if (/^-\d+$/.test(a)) n = Number(a.slice(1));
    else rest.push(a);
  }
  return { n, rest };
}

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
        { text: "Chain with ;  &&  ||   pipe with |   redirect with > and >>   last status: $?", tone: "muted" },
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
    run: (args, env, io) => {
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
        } else if (!io.tty) {
          lines.push(...entries.map((e) => ({ text: e.name })));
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
    help: "print files (or piped text)",
    run: (args, env, io) => {
      if (!args.length) {
        if (io.stdin === undefined) return { lines: [err("cat: missing file operand")] };
        return { lines: toLines(io.stdin) };
      }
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
    help: "print text",
    run: (args) => ({ lines: [{ text: args.join(" ") }] }),
  },
  grep: {
    help: "print matching lines (-i -v -n -c -F)",
    run: (args, env, io) => {
      const { flags: f, rest } = flags(args);
      const [pattern, ...files] = rest;
      if (pattern === undefined) return { lines: [err("grep: missing pattern")], status: 2 };
      const { text, errors } = inputOf("grep", files, env, io);
      if (text === undefined) return { lines: errors, status: 2 };
      let test: (s: string) => boolean;
      const ci = f.has("i");
      try {
        if (f.has("F")) throw new Error("fixed");
        const re = new RegExp(pattern, ci ? "i" : "");
        test = (s) => re.test(s);
      } catch {
        const needle = ci ? pattern.toLowerCase() : pattern;
        test = (s) => (ci ? s.toLowerCase() : s).includes(needle);
      }
      const hits: Line[] = [];
      text.split("\n").forEach((l, i) => {
        if (test(l) !== f.has("v")) hits.push({ text: f.has("n") ? `${i + 1}:${l}` : l });
      });
      const out = f.has("c") ? [{ text: String(hits.length) }] : hits;
      return { lines: [...errors, ...out], status: errors.length ? 2 : hits.length ? 0 : 1 };
    },
  },
  wc: {
    help: "count lines, words, characters (-l -w -c)",
    run: (args, env, io) => {
      const { flags: f, rest } = flags(args);
      const { text, errors } = inputOf("wc", rest, env, io);
      if (text === undefined) return { lines: errors, status: 1 };
      const l = text === "" ? 0 : text.split("\n").length;
      const w = text.split(/\s+/).filter(Boolean).length;
      const c = text.length + (text === "" ? 0 : 1);
      const pick = f.size ? [f.has("l") && l, f.has("w") && w, f.has("c") && c].filter((v) => v !== false) : [l, w, c];
      return { lines: [...errors, { text: pick.map((v) => String(v).padStart(pick.length > 1 ? 7 : 0)).join(" ").trim() }] };
    },
  },
  head: {
    help: "first lines (-n N)",
    run: (args, env, io) => {
      const { n, rest, bad } = countArg(args);
      if (bad !== undefined) return { lines: [err(`head: invalid number of lines: '${bad}'`)], status: 2 };
      const { text, errors } = inputOf("head", rest, env, io);
      if (text === undefined) return { lines: errors, status: 1 };
      return { lines: [...errors, ...toLines(text).slice(0, n)] };
    },
  },
  tail: {
    help: "last lines (-n N)",
    run: (args, env, io) => {
      const { n, rest, bad } = countArg(args);
      if (bad !== undefined) return { lines: [err(`tail: invalid number of lines: '${bad}'`)], status: 2 };
      const { text, errors } = inputOf("tail", rest, env, io);
      if (text === undefined) return { lines: errors, status: 1 };
      const all = toLines(text);
      return { lines: [...errors, ...(n ? all.slice(-n) : [])] };
    },
  },
  sort: {
    help: "sort lines (-r reverse)",
    run: (args, env, io) => {
      const { flags: f, rest } = flags(args);
      const { text, errors } = inputOf("sort", rest, env, io);
      if (text === undefined) return { lines: errors, status: 1 };
      const sorted = toLines(text).sort((a, b) => a.text.localeCompare(b.text));
      if (f.has("r")) sorted.reverse();
      return { lines: [...errors, ...sorted] };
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
    help: "create a directory (-p with parents)",
    run: (args, env) => {
      const { flags: f, rest } = flags(args);
      if (!rest.length) return { lines: [err("mkdir: missing operand")] };
      const lines: Line[] = [];
      for (const a of rest) {
        const abs = resolvePath(a, env.cwd);
        if (f.has("p") && env.vfs.get(abs)?.kind === "dir") continue;
        const r = env.vfs.mkdir(abs, f.has("p"));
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
  mv: {
    help: "rename or move your files",
    run: (args, env) => {
      if (args.length < 2) return { lines: [err("mv: missing destination operand")] };
      const dst = resolvePath(args[args.length - 1], env.cwd);
      const srcs = args.slice(0, -1);
      if (srcs.length > 1 && env.vfs.get(dst)?.kind !== "dir") return { lines: [err(`mv: target '${args[args.length - 1]}' is not a directory`)] };
      const lines: Line[] = [];
      for (const s of srcs) {
        const r = env.vfs.move(resolvePath(s, env.cwd), dst);
        if (!r.ok) lines.push(err(`mv: ${r.error}`));
      }
      return { lines };
    },
  },
  cp: {
    help: "copy files (-r for directories)",
    run: (args, env) => {
      const { flags: f, rest } = flags(args);
      if (rest.length < 2) return { lines: [err("cp: missing destination operand")] };
      const dst = resolvePath(rest[rest.length - 1], env.cwd);
      const srcs = rest.slice(0, -1);
      if (srcs.length > 1 && env.vfs.get(dst)?.kind !== "dir") return { lines: [err(`cp: target '${rest[rest.length - 1]}' is not a directory`)] };
      const lines: Line[] = [];
      for (const s of srcs) {
        const r = env.vfs.copy(resolvePath(s, env.cwd), dst, f.has("r") || f.has("R"));
        if (!r.ok) lines.push(err(`cp: ${r.error}`));
      }
      return { lines };
    },
  },
  df: {
    help: "space used by your files",
    run: (_a, env) => {
      const u = env.vfs.usage();
      const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;
      return {
        lines: [
          { text: `your files: ${kb(u.bytes)} of ${kb(FS_LIMITS.total)} · ${u.entries} of ${FS_LIMITS.entries} entries` },
          { text: "Kept in this browser (when it allows storage). `reset files` restores the original tree.", tone: "muted" },
        ],
      };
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
    help: "show previous commands (-c clears)",
    run: (args, env) => {
      if (args.includes("-c")) return { lines: [], reset: "history" };
      return { lines: env.history.map((h, i) => ({ text: `${String(i + 1).padStart(4)}  ${h}` })) };
    },
  },
  reset: {
    help: "restore defaults: reset files | desktop | history | all",
    run: (args, env) => {
      const scope = args[0] as ResetScope | undefined;
      if (scope && ["files", "desktop", "history", "all"].includes(scope)) {
        // The file system resets at once, so later commands on the same line
        // see the original tree; the host clears storage and the rest.
        if (scope === "files" || scope === "all") env.vfs.reset();
        const what = { files: "the original file tree", desktop: "the default desktop", history: "an empty history", all: "a fresh session" }[scope];
        return { lines: [{ text: `reset: restored ${what}.`, tone: "muted" }], reset: scope };
      }
      return {
        lines: [
          { text: "usage: reset files | desktop | history | all", tone: "muted" },
          { text: "  files    remove your files and edits (the portfolio's own files stay)", tone: "muted" },
          { text: "  desktop  forget saved windows and workspaces", tone: "muted" },
          { text: "  history  forget terminal history", tone: "muted" },
          { text: "  all      all of the above", tone: "muted" },
        ],
        status: scope ? 2 : 0,
      };
    },
  },
  true: { run: () => ({ lines: [], status: 0 }) },
  false: { run: () => ({ lines: [], status: 1 }) },
  whoami: { run: (_a, env) => ({ lines: [{ text: env.user ?? "karim" }] }) },
  hostname: { run: (_a, env) => ({ lines: [{ text: env.host ?? "portfolio" }] }) },
  uname: {
    run: (args) => ({
      lines: [{ text: args.includes("-a") ? "KARIM.OS portfolio 1.0.0-desktop #1 SMP web x86_64 GNU/Linux" : "KARIM.OS" }],
    }),
  },
  date: { run: (_a, env) => ({ lines: [{ text: (env.now ?? new Date()).toString() }] }) },
  neofetch: { help: "system information", run: (_a, env) => ({ lines: neofetch(env) }) },
  asgard: { help: "the infrastructure lab (asgard --help)", run: (args) => asgard(args) },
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
  asgard: "asgard",
  homelab: "asgard",
  editor: "editor",
  welcome: "welcome",
};

export const builtinNames = Object.keys(BUILTINS);

/* ── asgard ──────────────────────────────────────────────────────────── */

const ASGARD_USAGE: Line[] = [
  { text: "ASGARD — Infrastructure Engineering Laboratory", tone: "green" },
  { text: "Design. Deploy. Secure. Experiment.", tone: "muted" },
  { text: "" },
  { text: "usage: asgard [command]" },
  { text: "  (none)          open ASGARD" },
  { text: "  --help          show this help" },
  { text: "  --modules       list the ten modules" },
  { text: "  open <module>   open a module (e.g. asgard open heimdall)" },
  { text: "  topology        open YGGDRASIL, the architecture map" },
  { text: "  journal         open MIMIR, the engineering journal" },
  { text: "" },
  { text: "Files: ~/asgard · Simulated infrastructure: nothing here is a real host.", tone: "muted" },
];

/** `asgard`: opens the app; never touches anything outside the portfolio. */
function asgard(args: string[]): BuiltinOut {
  const [cmd, arg] = args;
  if (!cmd) return { lines: [{ text: "Opening ASGARD…", tone: "muted" }], open: { app: "asgard" } };
  if (cmd === "--help" || cmd === "-h" || cmd === "help") return { lines: ASGARD_USAGE };
  if (cmd === "--modules" || cmd === "modules") {
    return {
      lines: [
        ...ASGARD_MODULES.map((m) => ({ text: `  ${m.name.padEnd(10)} ${m.subtitle}`, tone: (m.accent === "cyan" ? "cyan" : m.accent === "yellow" ? "yellow" : "green") as Tone })),
        { text: "" },
        { text: "Open one with: asgard open <module>", tone: "muted" },
      ],
    };
  }
  if (cmd === "topology") return { lines: [{ text: "Opening YGGDRASIL…", tone: "muted" }], open: { app: "asgard", arg: "yggdrasil" } };
  if (cmd === "journal") return { lines: [{ text: "Opening MIMIR…", tone: "muted" }], open: { app: "asgard", arg: "mimir" } };
  if (cmd === "open") {
    const id = arg?.toLowerCase();
    if (!id) return { lines: [err("asgard open: missing module"), { text: "Try 'asgard --modules'.", tone: "muted" }], status: 2 };
    if (!isModuleId(id)) return { lines: [err(`asgard open: ${arg}: no such module`), { text: "Try 'asgard --modules'.", tone: "muted" }], status: 1 };
    const m = ASGARD_MODULES.find((x) => x.id === id)!;
    return { lines: [{ text: `Opening ${m.name} — ${m.subtitle}…`, tone: "muted" }], open: { app: "asgard", arg: id } };
  }
  return { lines: [err(`asgard: unknown command '${cmd}'`), { text: "Try 'asgard --help'.", tone: "muted" }], status: 2 };
}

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

const isError = (l: Line) => l.tone === "error";

/** Runs one simple command. `src` is its source text for the legacy registry. */
function runCommand(cmd: Command, env: ShellEnv, io: Io): BuiltinOut {
  const status = String(env.lastStatus ?? 0);
  const argv = cmd.argv.map((a) => a.split(STATUS_MARK).join(status));
  const src = cmd.src.split(STATUS_MARK).join(status).replace(/\$\?/g, status);
  const [name, ...args] = argv;
  const builtin = Object.prototype.hasOwnProperty.call(BUILTINS, name) ? BUILTINS[name] : undefined;
  // `cd <project-slug>` and similar legacy forms fall through when the path
  // does not exist in the file system.
  if (builtin && !(name === "cd" && args[0] && !env.vfs.get(resolvePath(args[0], env.cwd)) && env.fallback)) {
    return builtin.run(args, env, io);
  }
  if (env.fallback) {
    const r = fromFallback(env.fallback(src, ctx(env)), env.cwd);
    const notFound = r.lines.some((l) => /command not found/.test(l.text));
    return { ...r, status: notFound ? 127 : r.lines.some(isError) ? 1 : 0 };
  }
  return { lines: [err(`ksh: ${name}: command not found`), { text: "Try 'help'.", tone: "muted" }], status: 127 };
}

/** Writes a command's standard output to a file (`>` / `>>`). */
function redirectTo(target: string, op: ">" | ">>", out: Line[], env: ShellEnv): Line[] {
  const abs = resolvePath(target, env.cwd);
  const prev = env.vfs.get(abs);
  if (prev?.kind === "dir") return [err(`ksh: ${target}: Is a directory`)];
  const body = out.map((l) => l.text).join("\n");
  const content = (op === ">>" && prev?.kind === "file" ? prev.content : "") + (out.length ? body + "\n" : "");
  const r = env.vfs.write(abs, content);
  return r.ok ? [] : [err(`ksh: ${r.error}`)];
}

function runPipeline(p: Pipeline, env: ShellEnv): BuiltinOut & { status: number } {
  let stdin: string | undefined;
  const stderr: Line[] = [];
  let last: BuiltinOut & { status: number } = { lines: [], status: 0 };
  p.commands.forEach((cmd, i) => {
    const final = i === p.commands.length - 1;
    const r = runCommand(cmd, env, { stdin, tty: final && !cmd.redirect });
    const status = r.status ?? (r.lines.some(isError) ? 1 : 0);
    const errs = r.lines.filter(isError);
    const out = r.lines.filter((l) => !isError(l));
    const redirectErrs = cmd.redirect ? redirectTo(cmd.redirect.target, cmd.redirect.op, out, env) : [];
    if (final) {
      last = {
        ...r,
        lines: [...stderr, ...(cmd.redirect ? [...errs, ...redirectErrs] : r.lines)],
        status: redirectErrs.length ? 1 : status,
      };
    } else {
      stderr.push(...errs, ...redirectErrs);
      const text = cmd.redirect ? "" : out.map((l) => l.text).join("\n");
      stdin = text.length > LIMITS.pipeBytes ? text.slice(0, LIMITS.pipeBytes) : text;
    }
  });
  return last;
}

export function execute(input: string, env: ShellEnv): ShellResult {
  const raw = input.trim();
  const startCwd = env.cwd;
  if (!raw) return { lines: [], cwd: startCwd, status: env.lastStatus ?? 0 };

  // A remote session (ssh neurograsp) owns the input until it exits.
  if (env.session && env.fallback) return { ...fromFallback(env.fallback(raw, ctx(env)), startCwd), status: 0 };

  let chain: Chain;
  try {
    chain = parse(raw);
  } catch (e) {
    if (e instanceof ShellSyntaxError) return { lines: [err(`ksh: ${e.message}`)], cwd: startCwd, status: 2 };
    throw e;
  }

  const result: ShellResult = { lines: [], cwd: startCwd, status: env.lastStatus ?? 0 };
  const launches: Launch[] = [];
  let cur: ShellEnv = { ...env };
  for (const { op, pipeline } of chain) {
    if (op === "&&" && result.status !== 0) continue;
    if (op === "||" && result.status === 0) continue;
    const r = runPipeline(pipeline, cur);
    if (r.clear) {
      result.lines = [];
      result.clear = true;
    }
    result.lines.push(...r.lines);
    result.status = r.status;
    // A pipeline's cd only counts when it is a single command (as in Bash,
    // where each pipe stage runs in a subshell).
    if (r.cwd && pipeline.commands.length === 1) result.cwd = r.cwd;
    if (r.open) {
      result.open = r.open;
      launches.push({ open: r.open });
    }
    if (r.edit) {
      result.edit = r.edit;
      launches.push({ edit: r.edit });
    }
    if (r.openUrl) result.openUrl = r.openUrl;
    if (r.frames) result.frames = r.frames;
    if (r.reset) result.reset = result.reset && result.reset !== r.reset ? "all" : r.reset;
    if (r.exitSession) result.exitSession = true;
    cur = { ...cur, cwd: result.cwd, lastStatus: result.status };
    if (r.close) {
      result.close = true;
      break;
    }
    if (r.enterSession) {
      // The remote session owns everything typed after this point.
      result.enterSession = r.enterSession;
      break;
    }
  }
  if (launches.length) result.launches = launches;
  return result;
}

function ctx(env: ShellEnv) {
  return { history: [...env.history], cwd: displayPath(env.cwd), session: env.session ?? null };
}

function fromFallback(r: FallbackResult, cwd: string): Omit<ShellResult, "status"> {
  const out: Omit<ShellResult, "status"> = {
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
 * Tab completion for the last word: commands in first position (or after
 * `;`, `|`, `&&`, `||`), paths otherwise. Returns the completed input and,
 * when ambiguous, the options.
 */
export function complete(input: string, env: Pick<ShellEnv, "vfs" | "cwd">, extraCommands: readonly string[] = []): { input: string; options: string[] } {
  const m = /^(.*?)(\S*)$/.exec(input)!;
  const head = m[1];
  const word = m[2];
  let options: string[];
  if (!head.trim() || /(;|\||&&)\s*$/.test(head)) {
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
