"use client";

import { useEffect, useRef, useState } from "react";

import { getVFS } from "@/os/portfolio-fs";
import { basename, displayPath } from "@/os/vfs";

import { useDesktop } from "../DesktopProvider";
import { OsIcon } from "../icons";
import { useWindow } from "../window-context";

/**
 * TEXT EDITOR — opens one file of the virtual file system.
 *
 * Saving writes to the visitor's side of the file system (`os/vfs.ts`), which
 * is kept in this browser between visits. Portfolio files can be edited too:
 * the edit is the visitor's own override and `reset files` restores the
 * original. Ctrl/⌘+S saves; the title shows a ● while there are unsaved
 * changes.
 */

export default function EditorApp() {
  const desktop = useDesktop();
  const win = useWindow();
  const vfs = getVFS();
  const path = win.arg ?? "/tmp/untitled.txt";

  const initial = (() => {
    const n = vfs.get(path);
    return n?.kind === "file" ? n.content : "";
  })();
  const [text, setText] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [pos, setPos] = useState({ line: 1, col: 1 });
  const [note, setNote] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const gutter = useRef<HTMLDivElement>(null);

  const node = vfs.get(path);
  const wasGenerated = node?.kind === "file" && !!node.system;
  const dirty = text !== saved;

  useEffect(() => {
    desktop.retitle(win.id, `${dirty ? "● " : ""}${basename(path)} — Text Editor`);
  }, [desktop, win.id, path, dirty]);

  useEffect(() => {
    if (win.focused) area.current?.focus({ preventScroll: true });
  }, [win.focused]);

  // Every launch with a path creates its file first (`edit`, "new file"), so a
  // missing file means a restored window whose file is gone: don't show it.
  useEffect(() => {
    if (win.arg && !vfs.get(path)) desktop.close(win.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = () => {
    const r = vfs.write(path, text);
    if (r.ok) {
      setSaved(text);
      setNote(wasGenerated ? "Saved in this browser — `reset files` in the Terminal restores the original." : "Saved in this browser.");
    } else setNote(r.error);
  };

  const updatePos = () => {
    const el = area.current;
    if (!el) return;
    const before = el.value.slice(0, el.selectionStart);
    const lines = before.split("\n");
    setPos({ line: lines.length, col: lines.at(-1)!.length + 1 });
  };

  const lineCount = text.split("\n").length;

  return (
    <div className="flex h-full min-h-[300px] flex-col font-mono text-[12px]">
      <div className="flex shrink-0 items-center gap-2 border-b border-line bg-bg-secondary px-2 py-1.5">
        <button
          type="button"
          onClick={save}
          disabled={!dirty}
          className="flex h-7 items-center gap-1.5 border border-line px-2 text-fg-secondary transition-colors hover:border-line-strong hover:text-fg disabled:opacity-40"
        >
          <OsIcon name="save" size={13} />
          Save
          <kbd className="text-[10px] text-fg-muted">⌘S</kbd>
        </button>
        <span className="min-w-0 truncate text-fg-muted" title={path}>
          {displayPath(path)}
        </span>
      </div>

      <div className="flex min-h-0 flex-1 bg-bg">
        <div
          ref={gutter}
          aria-hidden="true"
          className="w-11 shrink-0 select-none overflow-hidden border-r border-line py-2 pr-2 text-right leading-[1.6] text-fg-muted/70"
        >
          {Array.from({ length: lineCount }, (_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>
        <textarea
          ref={area}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setNote(null);
          }}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
              e.preventDefault();
              save();
            } else if (e.key === "Tab" && !e.shiftKey) {
              e.preventDefault();
              const el = e.currentTarget;
              const { selectionStart: s, selectionEnd: t } = el;
              const next = el.value.slice(0, s) + "  " + el.value.slice(t);
              setText(next);
              requestAnimationFrame(() => el.setSelectionRange(s + 2, s + 2));
            }
          }}
          onKeyUp={updatePos}
          onClick={updatePos}
          onScroll={(e) => {
            if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop;
          }}
          spellCheck={false}
          aria-label={`Contents of ${basename(path)}`}
          className="min-h-0 flex-1 resize-none bg-transparent px-3 py-2 leading-[1.6] text-fg caret-term-green outline-none"
          wrap="off"
        />
      </div>

      <div className="flex shrink-0 items-center justify-between gap-3 border-t border-line bg-bg-secondary px-3 py-1 text-[11px] text-fg-muted">
        <span className="truncate">{note ?? (wasGenerated ? "Portfolio file — your edits stay in this browser" : dirty ? "Modified" : "")}</span>
        <span className="shrink-0 tabular-nums">
          Ln {pos.line}, Col {pos.col} · {lineCount} lines
        </span>
      </div>
    </div>
  );
}
