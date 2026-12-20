"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { cn } from "@/lib/utils";
import { browserKV, defaultPrefs, load, save, validatePrefs } from "@/os/persistence";
import { getVFS } from "@/os/portfolio-fs";
import { HOME, basename, dirname, displayPath, type VNode } from "@/os/vfs";

import { useDesktop } from "../DesktopProvider";
import { OsIcon, type Glyph } from "../icons";
import { useWindow } from "../window-context";

/**
 * FILES — a file manager over the virtual file system.
 *
 * Double-click (or Enter) opens: folders navigate in place, files open in
 * the app that shows them (a project in Projects, Resume.pdf in the viewer)
 * or else in the Text Editor. Right-click offers the alternatives. Arrow
 * keys move the selection; Backspace / Alt+↑ goes up. The listing re-reads
 * when the file system changes (e.g. `echo > /tmp/x` in a terminal).
 */

const PLACES: { label: string; path: string; icon: Glyph }[] = [
  { label: "Home", path: HOME, icon: "home" },
  { label: "Projects", path: `${HOME}/projects`, icon: "projects" },
  { label: "Experience", path: `${HOME}/experience`, icon: "experience" },
  { label: "Scratch (/tmp)", path: "/tmp", icon: "folder" },
  { label: "System (/etc)", path: "/etc", icon: "folder" },
];

function glyphFor(n: VNode): Glyph {
  if (n.kind === "dir") return "folder";
  if (n.name.endsWith(".pdf")) return "resume";
  if (/\.(md|txt)$/.test(n.name) || !n.name.includes(".")) return "file-text";
  return "file";
}

export default function FilesApp() {
  const desktop = useDesktop();
  const win = useWindow();
  const vfs = getVFS();
  const version = useSyncExternalStore(
    (fn) => vfs.subscribe(fn),
    () => vfs.version,
    () => 0,
  );

  const start = win.arg && vfs.get(win.arg)?.kind === "dir" ? win.arg : HOME;
  const [path, setPath] = useState(start);
  const [back, setBack] = useState<string[]>([]);
  const [forward, setForward] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [showHidden, setShowHiddenState] = useState(() => {
    const r = load(browserKV(), "prefs", validatePrefs);
    return r.status === "ok" ? r.data.filesShowHidden : defaultPrefs.filesShowHidden;
  });
  const setShowHidden = (next: (v: boolean) => boolean) =>
    setShowHiddenState((v) => {
      const value = next(v);
      save(browserKV(), "prefs", { ...defaultPrefs, filesShowHidden: value });
      return value;
    });
  const listRef = useRef<HTMLDivElement>(null);

  // A re-launch of this window with a new folder (e.g. `open ~/projects`).
  const lastArg = useRef(win.arg);
  useEffect(() => {
    if (win.arg !== lastArg.current && win.arg && vfs.get(win.arg)?.kind === "dir") navigate(win.arg);
    lastArg.current = win.arg;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [win.arg]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const entries = useMemo(() => vfs.list(path, showHidden), [path, showHidden, version]);

  useEffect(() => {
    desktop.retitle(win.id, `Files — ${displayPath(path)}`);
    // Remembered with the desktop, so a restored window reopens here.
    desktop.setArg(win.id, path);
  }, [desktop, win.id, path]);

  function navigate(to: string) {
    if (to === path) return;
    setBack((b) => [...b, path]);
    setForward([]);
    setPath(to);
    setSelected(null);
  }

  const goBack = () => {
    const prev = back.at(-1);
    if (!prev) return;
    setBack((b) => b.slice(0, -1));
    setForward((f) => [path, ...f]);
    setPath(prev);
    setSelected(null);
  };
  const goForward = () => {
    const next = forward[0];
    if (!next) return;
    setForward((f) => f.slice(1));
    setBack((b) => [...b, path]);
    setPath(next);
    setSelected(null);
  };
  const goUp = () => {
    if (path !== "/") navigate(dirname(path));
  };

  const childPath = (n: VNode) => `${path === "/" ? "" : path}/${n.name}`;

  const open = (n: VNode, how: "default" | "editor" = "default") => {
    const p = childPath(n);
    if (n.kind === "dir") return navigate(p);
    if (how === "default" && n.opens) return desktop.launch(n.opens.app, { arg: n.opens.arg });
    desktop.launch("editor", { arg: p });
  };

  const menuFor = (n: VNode | null, x: number, y: number) => {
    const items =
      n === null
        ? [
            { label: "Open terminal here", onSelect: () => desktop.launch("terminal", { arg: path }) },
            { label: showHidden ? "Hide hidden files" : "Show hidden files", onSelect: () => setShowHidden((v) => !v) },
            ...(vfs.get(path)?.readonly
              ? []
              : [
                  {
                    label: "New text file",
                    onSelect: () => {
                      let i = 1;
                      while (vfs.get(`${path}/untitled-${i}.txt`)) i++;
                      const p = `${path === "/" ? "" : path}/untitled-${i}.txt`;
                      vfs.write(p, "");
                      desktop.launch("editor", { arg: p });
                    },
                  },
                ]),
          ]
        : [
            { label: "Open", onSelect: () => open(n) },
            ...(n.kind === "file" && n.opens ? [{ label: "Open in Text Editor", onSelect: () => open(n, "editor") }] : []),
            ...(n.kind === "dir"
              ? [{ label: "Open terminal here", onSelect: () => desktop.launch("terminal", { arg: childPath(n) }) }]
              : []),
          ];
    desktop.openMenu({ x, y, label: n ? `${n.name}` : "Folder", items });
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const i = entries.findIndex((n) => n.name === selected);
    if (e.key === "ArrowDown" || e.key === "ArrowRight") {
      e.preventDefault();
      setSelected(entries[Math.min(entries.length - 1, i + 1)]?.name ?? null);
    } else if (e.key === "ArrowUp" && e.altKey) {
      e.preventDefault();
      goUp();
    } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
      e.preventDefault();
      setSelected(entries[Math.max(0, i - 1)]?.name ?? null);
    } else if (e.key === "Enter" && i >= 0) {
      e.preventDefault();
      open(entries[i]);
    } else if (e.key === "Backspace") {
      e.preventDefault();
      goUp();
    }
  };

  const crumbs = useMemo(() => {
    const parts = path.split("/").filter(Boolean);
    return [{ label: "/", path: "/" }, ...parts.map((p, i) => ({ label: p, path: "/" + parts.slice(0, i + 1).join("/") }))];
  }, [path]);

  const sel = entries.find((n) => n.name === selected);

  return (
    <div className="flex h-full min-h-[320px] flex-col font-mono text-[12px]">
      {/* toolbar */}
      <div className="flex shrink-0 items-center gap-1 border-b border-line bg-bg-secondary px-2 py-1.5">
        <ToolButton label="Back" disabled={!back.length} onClick={goBack}>
          <OsIcon name="chevron" size={14} className="rotate-180" />
        </ToolButton>
        <ToolButton label="Forward" disabled={!forward.length} onClick={goForward}>
          <OsIcon name="chevron" size={14} />
        </ToolButton>
        <ToolButton label="Up one level" disabled={path === "/"} onClick={goUp}>
          <OsIcon name="up" size={14} />
        </ToolButton>
        <nav aria-label="Path" className="ml-1 flex min-w-0 flex-1 items-center overflow-x-auto border border-line bg-bg px-1.5 py-1">
          {crumbs.map((c, i) => (
            <span key={c.path} className="flex shrink-0 items-center">
              {i > 1 ? <span className="px-0.5 text-fg-muted">/</span> : null}
              <button
                type="button"
                onClick={() => navigate(c.path)}
                className={cn("px-1 hover:text-term-green", i === crumbs.length - 1 ? "text-fg" : "text-fg-secondary")}
              >
                {c.label}
              </button>
            </span>
          ))}
        </nav>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* places */}
        <nav aria-label="Places" className="hidden w-44 shrink-0 border-r border-line bg-bg-secondary/60 py-2 @[36rem]:block">
          <p className="px-3 pb-1 text-[10px] tracking-[0.18em] text-fg-muted">PLACES</p>
          {PLACES.map((p) => (
            <button
              key={p.path}
              type="button"
              onClick={() => navigate(p.path)}
              className={cn(
                "flex w-full items-center gap-2 px-3 py-1.5 text-left",
                path === p.path ? "bg-term-green/10 text-fg" : "text-fg-secondary hover:bg-elevated hover:text-fg",
              )}
            >
              <OsIcon name={p.icon} size={14} className="shrink-0" />
              <span className="truncate">{p.label}</span>
            </button>
          ))}
        </nav>

        {/* listing */}
        <div
          ref={listRef}
          role="listbox"
          aria-label={`Contents of ${displayPath(path)}`}
          tabIndex={0}
          onKeyDown={onKeyDown}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) setSelected(null);
          }}
          onContextMenu={(e) => {
            if (e.target !== e.currentTarget) return;
            e.preventDefault();
            e.stopPropagation();
            menuFor(null, e.clientX, e.clientY);
          }}
          className="grid min-h-0 flex-1 auto-rows-[92px] grid-cols-[repeat(auto-fill,minmax(96px,1fr))] content-start gap-1 overflow-auto p-3 outline-none"
        >
          {entries.length === 0 ? <p className="col-span-full text-fg-muted">This folder is empty.</p> : null}
          {entries.map((n) => {
            const isSel = n.name === selected;
            return (
              <div
                key={n.name}
                role="option"
                aria-selected={isSel}
                title={n.name}
                onClick={() => setSelected(n.name)}
                onDoubleClick={() => open(n)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setSelected(n.name);
                  menuFor(n, e.clientX, e.clientY);
                }}
                className={cn(
                  "flex cursor-default flex-col items-center gap-1.5 border px-1 pt-2 text-center",
                  isSel ? "border-term-green/40 bg-term-green/10" : "border-transparent hover:bg-elevated",
                )}
              >
                <OsIcon
                  name={glyphFor(n)}
                  size={30}
                  strokeWidth={1.35}
                  className={n.kind === "dir" ? "text-term-cyan" : n.opens ? "text-term-green" : "text-fg-secondary"}
                />
                <span className={cn("line-clamp-2 break-all px-0.5 leading-4", isSel ? "text-fg" : "text-fg-secondary")}>{n.name}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* status */}
      <div className="flex shrink-0 items-center justify-between gap-3 border-t border-line bg-bg-secondary px-3 py-1 text-[11px] text-fg-muted">
        <span>
          {entries.length} item{entries.length === 1 ? "" : "s"}
        </span>
        <span className="truncate">
          {sel
            ? sel.kind === "dir"
              ? `${sel.name}/ — folder`
              : `${sel.name} — ${sel.content.length} bytes${sel.readonly ? " · read-only" : ""}`
            : basename(path) === "karim"
              ? "your files"
              : ""}
        </span>
      </div>
    </div>
  );
}

function ToolButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-7 w-7 shrink-0 items-center justify-center text-fg-secondary transition-colors hover:bg-elevated hover:text-fg disabled:opacity-35 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}
