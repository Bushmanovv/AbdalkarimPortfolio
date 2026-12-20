/**
 * KARIM.OS persistence: storage envelopes, the file system's snapshot and
 * restore, and the desktop session record. `npm test`.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { EPHEMERAL_APPS, fromRecord, toRecord, type RestoreOptions } from "../src/os/desktop-state.ts";
import { KEYS, MIGRATIONS, SCHEMA, clear, historyToStore, load, save, validateFs, validatePrefs, validateShell, type KV } from "../src/os/persistence.ts";
import { FS_LIMITS, HOME, VFS, type PortfolioData } from "../src/os/vfs.ts";
import { emptyState, reduce, type WMState } from "../src/os/window-manager.ts";

/* ── fixtures ────────────────────────────────────────────────────────────── */

const data = (about = "Intro."): PortfolioData => ({
  profile: {
    name: "Test Person",
    username: "karim",
    host: "portfolio",
    primaryTitle: "Computer Engineer",
    location: "Ramallah, Palestine",
    email: "test@example.com",
    github: "https://github.com/example",
    linkedin: "https://linkedin.com/in/example",
    status: "Open to opportunities",
    welcomeIntro: about,
    welcomeDomains: ["Software", "Hardware"],
  },
  languages: [{ language: "English", level: "Fluent" }],
  projects: [{ slug: "alpha", title: "Alpha", categoryLabel: "AI", description: "A.", technologies: ["TS"] }],
  experience: [],
  skillGroups: [],
  education: { institution: "Uni", degree: "B.Sc.", year: "2025", location: "Here", coursework: [] },
  certifications: [],
});

/** In-memory storage with optional failure modes. */
class MemoryKV implements KV {
  map = new Map<string, string>();
  quota = Infinity;
  broken = false;
  getItem(k: string) {
    if (this.broken) throw new Error("SecurityError");
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    if (this.broken) throw new Error("SecurityError");
    if (v.length > this.quota) {
      const e = new Error("full");
      e.name = "QuotaExceededError";
      throw e;
    }
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

const roundTrip = (vfs: VFS, next = new VFS(data())) => {
  const kv = new MemoryKV();
  assert.deepEqual(save(kv, "fs", vfs.snapshot()), { ok: true });
  const r = load(kv, "fs", validateFs);
  assert.equal(r.status, "ok");
  const report = next.restore(r.status === "ok" ? r.data : []);
  return { next, report };
};

/* ── storage envelope ────────────────────────────────────────────────────── */

test("records are versioned envelopes; corrupt and newer records are discarded", () => {
  const kv = new MemoryKV();
  save(kv, "prefs", { filesShowHidden: true });
  const env = JSON.parse(kv.map.get(KEYS.prefs)!);
  assert.equal(env.v, SCHEMA.prefs);
  assert.deepEqual(load(kv, "prefs", validatePrefs), { status: "ok", data: { filesShowHidden: true } });

  kv.map.set(KEYS.prefs, "{not json");
  assert.equal(load(kv, "prefs", validatePrefs).status, "corrupt");
  assert.equal(kv.map.has(KEYS.prefs), false, "a corrupt record is removed");

  kv.map.set(KEYS.prefs, JSON.stringify({ v: SCHEMA.prefs + 1, at: "", data: {} }));
  assert.equal(load(kv, "prefs", validatePrefs).status, "incompatible");

  kv.map.set(KEYS.shell, JSON.stringify({ v: 1, at: "", data: { history: "nope" } }));
  assert.equal(load(kv, "shell", validateShell).status, "corrupt");

  assert.equal(load(kv, "desktop", () => null).status, "empty");
});

test("older records are migrated step by step", () => {
  const kv = new MemoryKV();
  const was = SCHEMA.prefs;
  SCHEMA.prefs = 2;
  MIGRATIONS.prefs = { 1: (d) => ({ filesShowHidden: (d as { hidden: boolean }).hidden }) };
  try {
    kv.map.set(KEYS.prefs, JSON.stringify({ v: 1, at: "", data: { hidden: true } }));
    assert.deepEqual(load(kv, "prefs", validatePrefs), { status: "ok", data: { filesShowHidden: true } });
  } finally {
    SCHEMA.prefs = was;
    delete MIGRATIONS.prefs;
  }
});

test("missing or full storage is reported, never thrown", () => {
  assert.equal(load(null, "fs", validateFs).status, "unavailable");
  assert.deepEqual(save(null, "fs", []), { ok: false, reason: "unavailable" });
  const broken = new MemoryKV();
  broken.broken = true;
  assert.equal(load(broken, "fs", validateFs).status, "unavailable");
  assert.deepEqual(save(broken, "fs", []), { ok: false, reason: "unavailable" });
  const full = new MemoryKV();
  full.quota = 10;
  assert.deepEqual(save(full, "fs", ["x".repeat(50)]), { ok: false, reason: "quota" });
  clear(full);
});

test("terminal history drops secrets and keeps the last 100 lines", () => {
  const h = ["ls", "export TOKEN=abc", "echo my password is x", "cat about.md", ...Array.from({ length: 150 }, (_, i) => `echo ${i}`)];
  const stored = historyToStore(h);
  assert.equal(stored.length, 100);
  assert.ok(!stored.some((l) => /token|password/i.test(l)));
  assert.equal(stored.at(-1), "echo 149");
});

/* ── file system ─────────────────────────────────────────────────────────── */

test("visitor files, folders, renames and deletions survive a round trip", () => {
  const vfs = new VFS(data(), { now: () => 1000 });
  assert.ok(vfs.mkdir(`${HOME}/notes`).ok);
  assert.ok(vfs.write(`${HOME}/notes/a.txt`, "alpha\n").ok);
  assert.ok(vfs.write("/tmp/gone.txt", "x").ok);
  assert.ok(vfs.mkdir("/tmp/deep/er", true).ok);
  assert.ok(vfs.move(`${HOME}/notes/a.txt`, `${HOME}/notes/renamed.txt`).ok);
  assert.ok(vfs.remove("/tmp/gone.txt").ok);

  const { next, report } = roundTrip(vfs);
  assert.deepEqual(report.conflicts, []);
  const f = next.get(`${HOME}/notes/renamed.txt`);
  assert.ok(f?.kind === "file" && f.content === "alpha\n" && f.mtime === 1000 && !f.system);
  assert.equal(next.get(`${HOME}/notes/a.txt`), null);
  assert.equal(next.get("/tmp/gone.txt"), null);
  assert.equal(next.get("/tmp/deep/er")?.kind, "dir");
});

test("portfolio files: edits persist as overrides; they can't be removed or moved", () => {
  const vfs = new VFS(data());
  assert.equal(vfs.remove(`${HOME}/about.md`).ok, false);
  assert.equal(vfs.move(`${HOME}/about.md`, "/tmp/a.md").ok, false);
  assert.equal(vfs.remove("/tmp", true).ok, false, "system folders stay");
  assert.ok(vfs.copy(`${HOME}/about.md`, "/tmp/about-copy.md").ok);
  assert.ok(vfs.write(`${HOME}/README.md`, "mine\n").ok);
  assert.equal(vfs.remove(`${HOME}/README.md`).ok, false, "an edited portfolio file is still the portfolio's");

  const snap = vfs.snapshot();
  assert.equal(snap.length, 2, "only the visitor's side is stored");
  assert.ok(snap.find((e) => e.p === `${HOME}/README.md` && e.t === "f" && e.b));

  const { next } = roundTrip(vfs);
  const readme = next.get(`${HOME}/README.md`);
  assert.ok(readme?.kind === "file" && readme.content === "mine\n" && readme.system && readme.modified);
  const copy = next.get("/tmp/about-copy.md");
  assert.ok(copy?.kind === "file" && copy.content.includes("# Test Person"));
});

test("portfolio updates never overwrite visitor data, and visitor data never hides an update", () => {
  // Session 1: the visitor edits about.md and creates ~/brand-new.md.
  const old = new VFS(data("Old intro."));
  old.write(`${HOME}/about.md`, "my edit\n");
  old.write(`${HOME}/brand-new.md`, "visitor file\n");

  // A later portfolio release changes about.md.
  const { next: updated, report } = roundTrip(old, new VFS(data("New intro.")));

  const about = updated.get(`${HOME}/about.md`);
  assert.ok(about?.kind === "file" && about.content.includes("New intro."), "the updated portfolio file wins its path");
  const kept = updated.get(`${HOME}/about.local.md`);
  assert.ok(kept?.kind === "file" && kept.content === "my edit\n", "the visitor's edit is kept beside it");
  assert.deepEqual(report.conflicts, [{ from: `${HOME}/about.md`, to: `${HOME}/about.local.md` }]);
  assert.equal((updated.get(`${HOME}/brand-new.md`) as { content: string }).content, "visitor file\n");
});

test("a visitor file whose path the portfolio later uses is renamed, not lost", () => {
  const vfs = new VFS(data());
  vfs.write(`${HOME}/notes.md`, "mine\n");
  const snap = vfs.snapshot();
  // Pretend a later portfolio ships its own notes.md.
  const next = new VFS(data());
  next.write(`${HOME}/notes.md`, "portfolio\n");
  (next.get(`${HOME}/notes.md`) as { system?: boolean }).system = true;
  const report = next.restore(snap);
  assert.deepEqual(report.conflicts, [{ from: `${HOME}/notes.md`, to: `${HOME}/notes.local.md` }]);
  assert.equal((next.get(`${HOME}/notes.local.md`) as { content: string }).content, "mine\n");
});

test("restore drops entries it cannot place and rejects malformed records", () => {
  const next = new VFS(data());
  const report = next.restore([{ p: `${HOME}/about.md/inside.txt`, t: "f", c: "x" }]);
  assert.deepEqual(report.dropped, [`${HOME}/about.md/inside.txt`]);
  assert.equal(validateFs([{ p: "relative", t: "f", c: "" }]), null);
  assert.equal(validateFs([{ p: "/a", t: "x" }]), null);
  assert.equal(validateFs("nope"), null);
});

test("size limits are enforced with a clear error", () => {
  const vfs = new VFS(data());
  const big = vfs.write("/tmp/big.txt", "x".repeat(FS_LIMITS.file + 1));
  assert.equal(big.ok, false);
  assert.match(!big.ok ? big.error : "", /too large/);
  for (let i = 0; i < 4; i++) assert.ok(vfs.write(`/tmp/f${i}.txt`, "x".repeat(FS_LIMITS.file)).ok);
  const r = vfs.write("/tmp/f4.txt", "x");
  assert.equal(r.ok, false, "the total limit holds");
  assert.ok(vfs.write("/tmp/f0.txt", "small").ok, "replacing a file frees its space");
  vfs.reset();
  assert.deepEqual(vfs.snapshot(), []);
});

test("mv and cp handle folders, self-moves and existing targets", () => {
  const vfs = new VFS(data());
  vfs.mkdir("/tmp/a/b", true);
  vfs.write("/tmp/a/b/f.txt", "1");
  assert.equal(vfs.move("/tmp/a", "/tmp/a/b").ok, false, "not into itself");
  vfs.mkdir("/tmp/dst");
  assert.ok(vfs.move("/tmp/a", "/tmp/dst").ok);
  assert.equal(vfs.get("/tmp/dst/a/b/f.txt")?.kind, "file");
  assert.equal(vfs.copy("/tmp/dst/a", "/tmp/c").ok, false, "folders need -r");
  assert.ok(vfs.copy("/tmp/dst/a", "/tmp/c", true).ok);
  assert.equal(vfs.get("/tmp/c/b/f.txt")?.kind, "file");
  assert.ok(vfs.copy(`${HOME}/projects/alpha.md`, "/tmp").ok);
  assert.deepEqual((vfs.get("/tmp/alpha.md") as { opens?: unknown }).opens, { app: "projects", arg: "alpha" });
});

/* ── desktop session ─────────────────────────────────────────────────────── */

const APPS = new Set(["welcome", "terminal", "home", "editor", "projects", "workshop", "about"]);
const opts = (vp = { w: 1440, h: 900 }, extra: Partial<RestoreOptions> = {}): RestoreOptions => ({
  vp,
  isApp: (a) => APPS.has(a),
  isSingleton: (a) => a !== "editor" && a !== "terminal",
  ...extra,
});
const open = (s: WMState, app: string, vp = { w: 1440, h: 900 }, arg?: string) =>
  reduce(s, { type: "open", app, title: app, size: { w: 800, h: 500 }, vp, arg, compact: vp.w < 768 });

function sample(): WMState {
  let s = open(emptyState, "terminal", undefined, "/tmp");
  s = open(s, "editor", undefined, "/tmp/a.txt");
  s = reduce(s, { type: "workspace", n: 2 });
  s = open(s, "projects", undefined, "alpha");
  s = reduce(s, { type: "snap", id: "projects-3", to: "snap-left" });
  s = open(s, "workshop");
  s = reduce(s, { type: "minimize", id: "workshop-4" });
  s = reduce(s, { type: "focus", id: "projects-3" });
  return s;
}

test("the desktop record round-trips windows, stacking, modes and workspaces", () => {
  const s = sample();
  const record = JSON.parse(JSON.stringify(toRecord(s)));
  assert.ok(!record.windows.some((w: { app: string }) => EPHEMERAL_APPS.has(w.app)), "the Workshop window is not stored");
  const back = fromRecord(record, opts())!;
  assert.deepEqual(back.windows.map((w) => [w.id, w.workspace, w.mode, w.arg]), [
    ["terminal-1", 0, "normal", "/tmp"],
    ["editor-2", 0, "normal", "/tmp/a.txt"],
    ["projects-3", 2, "snap-left", "alpha"],
  ]);
  assert.equal(back.workspace, 2);
  assert.equal(back.focused, "projects-3");
  assert.equal(back.seq, 3);
  assert.deepEqual(back.windows.map((w) => w.z), [1, 2, 3]);
  const next = open(back, "about");
  assert.equal(next.windows.at(-1)!.id, "about-4", "new ids continue above restored ones");
});

test("invalid windows are dropped; garbage is rejected", () => {
  const record = toRecord(sample()) as unknown as { windows: Record<string, unknown>[] };
  record.windows.push(
    { ...record.windows[0], id: "terminal-9", app: "nope" },
    { ...record.windows[2], id: "projects-8" }, // second singleton
    { ...record.windows[0], id: "terminal-7", rect: { x: 0, y: 0, w: "wide", h: 10 } },
    { ...record.windows[0], id: "terminal-6", workspace: 9 },
  );
  const back = fromRecord(record, opts(undefined, { argOk: (app, arg) => app !== "editor" || arg !== "/tmp/a.txt" }))!;
  assert.deepEqual(back.windows.map((w) => w.id), ["terminal-1", "projects-3"]);
  assert.equal(fromRecord(null, opts()), null);
  assert.equal(fromRecord({ windows: "x" }, opts()), null);
  assert.equal(fromRecord({ windows: Array.from({ length: 99 }, () => ({})) }, opts()), null);
});

test("restored windows fit the current viewport, phone ↔ desktop", () => {
  let s = open(emptyState, "terminal");
  s = reduce(s, { type: "move", id: "terminal-1", x: 1200, y: 500, vp: { w: 1920, h: 1080 } });
  s = reduce(s, { type: "snap", id: "terminal-1", to: "snap-right" });
  const record = toRecord(s);

  // Restored on a phone: full screen, the snap remembered.
  const phone = fromRecord(record, opts({ w: 390, h: 844 }))!;
  assert.equal(phone.windows[0].mode, "maximized");
  assert.equal(phone.windows[0].beforeCompact, "snap-right");
  assert.equal(phone.windows[0].rect.w, record.windows[0].rect.w, "the floating size is kept for later");

  // Back on a laptop: the snap returns and the rect is inside the screen.
  const laptop = reduce(phone, { type: "viewport", vp: { w: 1280, h: 720 } });
  assert.equal(laptop.windows[0].mode, "snap-right");
  assert.equal(laptop.windows[0].beforeCompact, undefined);
  const r = laptop.windows[0].rect;
  assert.ok(r.x >= 0 && r.y >= 32 && r.x + r.w <= 1280 && r.y + r.h <= 720 - 44);
  assert.equal(r.w, 800, "the real width comes back, not the phone's");

  // A window that was already maximised stays so and remembers nothing.
  const m = reduce(reduce(open(emptyState, "about"), { type: "toggleMaximize", id: "about-1" }), { type: "viewport", vp: { w: 390, h: 844 } });
  assert.equal(m.windows[0].beforeCompact, undefined);
});

test("focus falls back to the topmost visible window", () => {
  const record = toRecord(sample());
  record.focused = "editor-2"; // not on the active workspace
  const back = fromRecord(record, opts())!;
  assert.equal(back.focused, "projects-3");
  record.workspace = 3;
  assert.equal(fromRecord(record, opts())!.focused, null);
});

test("the arg action records a location without touching focus or stacking", () => {
  const s = sample();
  const next = reduce(s, { type: "arg", id: "terminal-1", arg: "/home/karim" });
  assert.equal(next.windows[0].arg, "/home/karim");
  assert.equal(next.focused, s.focused);
  assert.equal(next.zTop, s.zTop);
  assert.equal(reduce(next, { type: "arg", id: "terminal-1", arg: "/home/karim" }), next);
});

test("a window saved under an older layout revision gets the new default size", () => {
  const vp = { w: 1440, h: 900 };
  let s = open(emptyState, "welcome", vp);
  s = reduce(s, { type: "resize", id: "welcome-1", rect: { x: 40, y: 60, w: 1100, h: 700 }, vp });
  s = open(s, "about", vp);
  const layout = (app: string) => (app === "welcome" ? { rev: 2, size: { w: 760, h: 460 } } : undefined);

  // A record from before the revision existed (no `layouts`): Welcome resets, About keeps its rect.
  const old = JSON.parse(JSON.stringify(toRecord(s)));
  const back = fromRecord(old, opts(vp, { layout }))!;
  const welcome = back.windows.find((w) => w.app === "welcome")!;
  assert.deepEqual([welcome.rect.w, welcome.rect.h], [760, 460]);
  assert.deepEqual(back.windows.find((w) => w.app === "about")!.rect, s.windows.find((w) => w.app === "about")!.rect);

  // A record written under the current revision keeps the visitor's own size.
  const current = JSON.parse(JSON.stringify(toRecord(s, { welcome: 2 })));
  const kept = fromRecord(current, opts(vp, { layout }))!.windows.find((w) => w.app === "welcome")!;
  assert.deepEqual(kept.rect, s.windows.find((w) => w.app === "welcome")!.rect);
});
