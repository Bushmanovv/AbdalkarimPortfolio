"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { profile } from "@/data/profile";
import { documentedAliases, runCommand } from "@/lib/commands";
import { motd as neurograspMotd } from "@/lib/neurograsp/console";
import { cn } from "@/lib/utils";
import { browserKV, historyToStore, load, save, validateShell } from "@/os/persistence";
import { fsPersistStatus, getVFS } from "@/os/portfolio-fs";
import { takeTerminalCommand } from "@/os/demo-bus";
import { appForPath } from "@/os/routes";
import { HOME, complete, displayPath, execute, type Line, type Tone } from "@/os/shell";

import { useDesktop } from "../DesktopProvider";
import { useWindow } from "../window-context";

/**
 * TERMINAL — the shell over the virtual file system.
 *
 * All behaviour is in `os/shell.ts` (pure, tested); this component only
 * renders the scrollback and carries out the shell's effects: launching
 * apps, opening the editor, streaming frames, closing its own window.
 *
 * Keys: Enter runs, ↑/↓ walk history, Tab completes, Ctrl+L clears,
 * Ctrl+C abandons the line (and stops a streaming command).
 *
 * Kept between visits: the command history (shared by every terminal,
 * filtered of anything that looks like a secret, last 100 lines — see
 * os/persistence.ts) and each window's working directory (as its launch
 * argument, restored with the desktop). Scrollback is not kept.
 */

const toneClass: Record<Tone, string> = {
  default: "text-fg",
  muted: "text-fg-muted",
  green: "text-term-green",
  cyan: "text-term-cyan",
  purple: "text-term-purple",
  yellow: "text-term-yellow",
  error: "text-term-red",
};

const FRAME_MS = 260;
const MAX_ENTRIES = 600;
const started = Date.now();

interface Entry {
  key: number;
  prompt?: { cwd: string; host: string; input: string };
  line?: Line;
}

function Prompt({ cwd, host }: { cwd: string; host: string }) {
  const attached = host !== profile.host;
  return (
    <span className="shrink-0 whitespace-pre">
      <span className={attached ? "text-term-purple" : "text-term-green"}>
        {profile.username}@{host}
      </span>
      <span className="text-fg-muted">:</span>
      <span className="text-term-cyan">{cwd}</span>
      <span className="text-fg-muted">$ </span>
    </span>
  );
}

let keySeq = 0;
const asEntries = (lines: Line[]): Entry[] => lines.map((line) => ({ key: ++keySeq, line }));

function storedHistory(): string[] {
  const r = load(browserKV(), "shell", validateShell);
  return r.status === "ok" ? r.data.history : [];
}

/** One-off notes about how this browser keeps the visitor's data. */
function storageNotes(): Line[] {
  const s = fsPersistStatus();
  const notes: Line[] = [];
  if (s.state === "session") notes.push({ text: "Storage is unavailable in this browser: files and history last for this visit only.", tone: "yellow" });
  if (s.state === "full") notes.push({ text: "Storage is full: recent file changes could not be saved. Try `df` and `rm`.", tone: "yellow" });
  if (s.recovered) notes.push({ text: `Saved files could not be read (${s.recovered}) and were reset.`, tone: "yellow" });
  for (const c of s.report?.conflicts ?? []) {
    notes.push({ text: `The portfolio now uses ${displayPath(c.from)}; your version was kept as ${displayPath(c.to)}.`, tone: "yellow" });
  }
  if (s.report?.dropped.length) notes.push({ text: `${s.report.dropped.length} saved item(s) could not be restored.`, tone: "yellow" });
  return notes;
}

export default function TerminalApp() {
  const desktop = useDesktop();
  const win = useWindow();
  const vfs = getVFS();

  const [entries, setEntries] = useState<Entry[]>(() =>
    asEntries([
      { text: "KARIM.OS Desktop Edition — ksh", tone: "green" },
      { text: "Type 'help' for commands, 'ls' to look around, 'neofetch' for the system.", tone: "muted" },
      ...storageNotes(),
      { text: "" },
    ]),
  );
  const [cwd, setCwd] = useState(() => (win.arg && vfs.get(win.arg)?.kind === "dir" ? win.arg : HOME));
  const [session, setSession] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [history, setHistory] = useState<string[]>(storedHistory);
  const [lastStatus, setLastStatus] = useState(0);
  const [cursor, setCursor] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const host = session ?? profile.host;

  const push = useCallback((more: Entry[]) => {
    setEntries((prev) => {
      const next = [...prev, ...more];
      return next.length > MAX_ENTRIES ? next.slice(next.length - MAX_ENTRIES) : next;
    });
  }, []);

  const stopStream = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setBusy(false);
  }, []);

  useEffect(() => stopStream, [stopStream]);

  // `reset history` / `history -c` in any terminal empties every terminal.
  const epoch = useRef(desktop.historyEpoch);
  useEffect(() => {
    if (epoch.current === desktop.historyEpoch) return;
    epoch.current = desktop.historyEpoch;
    setHistory([]);
    setCursor(null);
  }, [desktop.historyEpoch]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [entries]);

  // Focus the prompt whenever this window gains focus.
  useEffect(() => {
    if (win.focused) inputRef.current?.focus({ preventScroll: true });
  }, [win.focused]);

  const run = (raw: string) => {
    const promptEntry: Entry = { key: ++keySeq, prompt: { cwd: displayPath(cwd), host, input: raw } };
    // Inside a remote session (ssh neurograsp) input is not history.
    const nextHistory = raw.trim() && !session ? [...history, raw].slice(-500) : history;
    setHistory(nextHistory);
    setCursor(null);
    if (nextHistory !== history) save(browserKV(), "shell", { history: historyToStore(nextHistory) });

    const r = execute(raw, {
      vfs,
      cwd,
      history,
      session,
      fallback: (i, ctx) => runCommand(i, ctx),
      user: profile.username,
      host: profile.host,
      uptimeMs: Date.now() - started,
      columns: 96,
      lastStatus,
    });
    setLastStatus(r.status);

    if (r.clear) setEntries([]);
    else push([promptEntry, ...asEntries(r.lines)]);
    setCwd(r.cwd);
    if (r.cwd !== cwd) desktop.setArg(win.id, r.cwd);

    if (r.enterSession) {
      setSession(r.enterSession);
      if (r.enterSession === "neurograsp" && !r.lines.length) push(asEntries(neurograspMotd()));
    }
    if (r.exitSession) {
      push(asEntries([{ text: `Connection to ${session ?? "host"} closed.`, tone: "muted" }]));
      setSession(null);
    }
    if (r.frames?.length) {
      setBusy(true);
      r.frames.forEach((frame, i) => {
        timers.current.push(
          setTimeout(() => {
            push(asEntries(frame));
            if (i === r.frames!.length - 1) setBusy(false);
          }, FRAME_MS * (i + 1)),
        );
      });
    }
    if (r.openUrl) window.open(r.openUrl, "_blank", "noopener,noreferrer");
    for (const l of r.launches ?? []) {
      if ("open" in l) desktop.launch(l.open.app, { arg: l.open.arg });
      else desktop.launch("editor", { arg: l.edit });
    }
    if (r.reset) {
      if (r.reset === "history" || r.reset === "all") setHistory([]);
      desktop.resetStored(r.reset);
    }
    if (r.close) desktop.close(win.id);
  };
  // A demonstration launched from Projects (os/demo-bus) types its command
  // once into this new window. Deferred a tick so the window has painted.
  const demoCommand = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    // Taken once, kept in a ref: development mode runs this effect twice.
    if (demoCommand.current === undefined) demoCommand.current = takeTerminalCommand();
    const command = demoCommand.current;
    if (!command) return;
    const t = setTimeout(() => {
      demoCommand.current = null;
      run(command);
    }, 60);
    return () => clearTimeout(t);
    // Mount only: the command belongs to the window that was opened for it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.ctrlKey && e.key.toLowerCase() === "l") {
      e.preventDefault();
      setEntries([]);
      return;
    }
    if (e.ctrlKey && e.key.toLowerCase() === "c") {
      if (window.getSelection()?.toString()) return; // copy, not interrupt
      e.preventDefault();
      stopStream();
      push([{ key: ++keySeq, prompt: { cwd: displayPath(cwd), host, input: input + "^C" } }]);
      setInput("");
      return;
    }
    if (busy) {
      e.preventDefault();
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const raw = input;
      setInput("");
      run(raw);
      return;
    }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      if (!history.length) return;
      const next =
        e.key === "ArrowUp"
          ? cursor === null
            ? history.length - 1
            : Math.max(0, cursor - 1)
          : cursor === null
            ? null
            : cursor + 1 >= history.length
              ? null
              : cursor + 1;
      setCursor(next);
      setInput(next === null ? "" : history[next]);
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      if (session) return;
      const legacy = documentedAliases.filter((a) => !a.includes(" "));
      const c = complete(input, { vfs, cwd }, legacy);
      setInput(c.input);
      if (c.options.length > 1) {
        push([
          { key: ++keySeq, prompt: { cwd: displayPath(cwd), host, input } },
          ...asEntries([{ text: c.options.join("   "), tone: "muted" }]),
        ]);
      }
    }
  };

  const openHref = (href: string) => {
    const target = appForPath(href);
    if (target) desktop.launch(target.app, { arg: target.arg });
  };

  return (
    <div
      className="flex min-h-full flex-col bg-bg px-4 py-3 font-mono text-[13px] leading-[1.55]"
      onMouseUp={() => {
        if (!window.getSelection()?.toString()) inputRef.current?.focus({ preventScroll: true });
      }}
    >
      <div role="log" aria-live="polite" aria-label="Terminal output" className="min-w-0">
        {entries.map((en) =>
          en.prompt ? (
            <div key={en.key} className="flex min-w-0 flex-wrap">
              <Prompt cwd={en.prompt.cwd} host={en.prompt.host} />
              <span className="whitespace-pre-wrap break-all text-fg">{en.prompt.input}</span>
            </div>
          ) : en.line ? (
            <div key={en.key} className={cn("min-h-[1.55em] whitespace-pre-wrap break-words", toneClass[en.line.tone ?? "default"])}>
              {en.line.href ? (
                <button type="button" className="underline decoration-dotted underline-offset-2 hover:text-term-green" onClick={() => openHref(en.line!.href!)}>
                  {en.line.text}
                </button>
              ) : en.line.external ? (
                <a href={en.line.external} target="_blank" rel="noreferrer" className="underline decoration-dotted underline-offset-2 hover:text-term-green">
                  {en.line.text}
                </a>
              ) : (
                en.line.text
              )}
            </div>
          ) : null,
        )}
      </div>

      <label className="flex min-w-0 items-center">
        <Prompt cwd={displayPath(cwd)} host={host} />
        <span className="sr-only">Command</span>
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKeyDown}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          aria-label="Command input"
          disabled={false}
          className="min-w-0 flex-1 bg-transparent text-fg caret-term-green outline-none"
        />
      </label>
      <div ref={endRef} />
    </div>
  );
}
