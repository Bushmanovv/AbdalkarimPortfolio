/**
 * KARIM.OS — BROWSER PERSISTENCE
 * ==============================
 *
 * Small, versioned records in `localStorage`, one key per concern:
 *
 *   karimos.desktop   windows, stacking, workspaces       (os/desktop-state.ts)
 *   karimos.fs        the visitor's files and edits        (VFS.snapshot)
 *   karimos.shell     terminal history                      (filtered, capped)
 *   karimos.prefs     small UI preferences
 *
 * Why localStorage rather than IndexedDB: everything stored is text, the
 * file system is capped at 1 MB of visitor data (FS_LIMITS), and the desktop
 * must be restored synchronously before first interaction. A synchronous
 * key/value store fits that exactly; IndexedDB would add async start-up for
 * no capacity the model needs.
 *
 * Every record is an envelope `{ v, at, data }`. On load:
 *  - unknown or newer `v`        → discarded (status "incompatible")
 *  - older `v`                   → passed through MIGRATIONS[key] in order
 *  - unparsable / fails checks   → discarded (status "corrupt")
 * so a bad record can never break the desktop; it only costs that record.
 *
 * Storage can be missing (private modes, disabled cookies, sandboxed
 * frames) or full. Both are reported, never thrown: the desktop keeps
 * working for the session.
 *
 * Pure apart from the injected `KV`; the browser binding is `browserKV()`.
 */
import type { FsEntry } from "./vfs.ts";

export interface KV {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const KEYS = {
  desktop: "karimos.desktop",
  fs: "karimos.fs",
  shell: "karimos.shell",
  prefs: "karimos.prefs",
} as const;

export type StoreKey = keyof typeof KEYS;

/** Current schema version of each record. Bump and add a migration when a
 *  record's shape changes. */
export const SCHEMA: Record<StoreKey, number> = { desktop: 1, fs: 1, shell: 1, prefs: 1 };

/** `MIGRATIONS[key][n]` turns version n data into version n + 1. */
export const MIGRATIONS: Partial<Record<StoreKey, Record<number, (data: unknown) => unknown>>> = {};

export type LoadResult<T> =
  | { status: "ok"; data: T }
  | { status: "empty" }
  | { status: "corrupt" | "incompatible" | "unavailable"; reason: string };

export type SaveResult = { ok: true } | { ok: false; reason: "quota" | "unavailable" };

interface Envelope {
  v: number;
  at: string;
  data: unknown;
}

export function load<T>(kv: KV | null, key: StoreKey, validate: (data: unknown) => T | null): LoadResult<T> {
  if (!kv) return { status: "unavailable", reason: "storage unavailable" };
  let raw: string | null;
  try {
    raw = kv.getItem(KEYS[key]);
  } catch {
    return { status: "unavailable", reason: "storage unavailable" };
  }
  if (raw === null) return { status: "empty" };
  const discard = (status: "corrupt" | "incompatible", reason: string): LoadResult<T> => {
    try {
      kv.removeItem(KEYS[key]);
    } catch {
      /* nothing more to do */
    }
    return { status, reason };
  };
  let env: Envelope;
  try {
    env = JSON.parse(raw) as Envelope;
  } catch {
    return discard("corrupt", "unparsable record");
  }
  if (!env || typeof env !== "object" || !Number.isInteger(env.v)) return discard("corrupt", "missing version");
  if (env.v > SCHEMA[key] || env.v < 1) return discard("incompatible", `schema ${env.v} (expected ≤ ${SCHEMA[key]})`);
  let data = env.data;
  for (let v = env.v; v < SCHEMA[key]; v++) {
    const step = MIGRATIONS[key]?.[v];
    if (!step) return discard("incompatible", `no migration from schema ${v}`);
    try {
      data = step(data);
    } catch {
      return discard("corrupt", `migration from schema ${v} failed`);
    }
  }
  const valid = validate(data);
  if (valid === null) return discard("corrupt", "failed validation");
  return { status: "ok", data: valid };
}

export function save(kv: KV | null, key: StoreKey, data: unknown, now = new Date()): SaveResult {
  if (!kv) return { ok: false, reason: "unavailable" };
  const env: Envelope = { v: SCHEMA[key], at: now.toISOString(), data };
  try {
    kv.setItem(KEYS[key], JSON.stringify(env));
    return { ok: true };
  } catch (e) {
    const name = (e as { name?: string })?.name ?? "";
    return { ok: false, reason: /quota/i.test(name) || (e as { code?: number })?.code === 22 ? "quota" : "unavailable" };
  }
}

export function clear(kv: KV | null, keys: readonly StoreKey[] = Object.keys(KEYS) as StoreKey[]): void {
  if (!kv) return;
  for (const k of keys) {
    try {
      kv.removeItem(KEYS[k]);
    } catch {
      /* ignore */
    }
  }
}

/* ── browser binding ─────────────────────────────────────────────────────── */

let cached: KV | null | undefined;

/**
 * `window.localStorage` if it exists and accepts a write, else null. Checked
 * once per page. A `?reset` query parameter clears every KARIM.OS record
 * first — the escape hatch for a saved state that misbehaves.
 */
export function browserKV(): KV | null {
  if (cached !== undefined) return cached;
  cached = null;
  if (typeof window === "undefined") return null;
  try {
    const ls = window.localStorage;
    const probe = "karimos.probe";
    ls.setItem(probe, "1");
    ls.removeItem(probe);
    cached = ls;
  } catch {
    return null;
  }
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has("reset")) {
      clear(cached);
      url.searchParams.delete("reset");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    }
  } catch {
    /* ignore */
  }
  return cached;
}

/* ── shell history ───────────────────────────────────────────────────────── */

export interface ShellRecord {
  history: string[];
}

export const HISTORY_LIMIT = 100;

/** Inputs never written to storage: anything that looks like it carries a
 *  secret, and over-long lines. */
const SENSITIVE = /(pass(word|wd)?|secret|token|api[-_]?key|credential|bearer|private[-_]?key)/i;

export function historyToStore(history: readonly string[]): string[] {
  return history
    .filter((h) => h.trim() && h.length <= 300 && !SENSITIVE.test(h))
    .slice(-HISTORY_LIMIT);
}

export function validateShell(data: unknown): ShellRecord | null {
  if (!data || typeof data !== "object") return null;
  const h = (data as { history?: unknown }).history;
  if (!Array.isArray(h)) return null;
  return { history: historyToStore(h.filter((x): x is string => typeof x === "string")) };
}

/* ── preferences ─────────────────────────────────────────────────────────── */

export interface Prefs {
  /** Files app: show dot-files. */
  filesShowHidden: boolean;
}

export const defaultPrefs: Prefs = { filesShowHidden: false };

export function validatePrefs(data: unknown): Prefs | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  return { filesShowHidden: d.filesShowHidden === true };
}

/* ── file system ─────────────────────────────────────────────────────────── */

export function validateFs(data: unknown): FsEntry[] | null {
  if (!Array.isArray(data)) return null;
  const out: FsEntry[] = [];
  for (const e of data) {
    if (!e || typeof e !== "object") return null;
    const { p, t, c, m, b } = e as Record<string, unknown>;
    if (typeof p !== "string" || !p.startsWith("/") || p.length > 1024) return null;
    if (m !== undefined && (typeof m !== "number" || !Number.isFinite(m))) return null;
    if (t === "d") out.push({ p, t, m: m as number | undefined });
    else if (t === "f" && typeof c === "string" && (b === undefined || typeof b === "string")) {
      out.push({ p, t, c, m: m as number | undefined, b: b as string | undefined });
    } else return null;
  }
  return out;
}
