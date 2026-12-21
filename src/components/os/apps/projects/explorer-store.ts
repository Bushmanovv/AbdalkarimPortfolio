import { DEFAULT_EXPLORER, parseExplorer, type ExplorerState } from "@/os/project-explorer";

/**
 * Explorer state kept for the browser session: the query, sort and view
 * survive closing and reopening the window and a reload. The explorer also
 * publishes its visible order, so a project window's Previous / Next
 * follow the list the visitor is looking at.
 */
const STATE_KEY = "karimos.projects-explorer";
const ORDER_KEY = "karimos.projects-order";

function read(key: string): unknown {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: the explorer still works, unsaved */
  }
}

export const loadExplorer = (): ExplorerState => (typeof window === "undefined" ? DEFAULT_EXPLORER : parseExplorer(read(STATE_KEY)));
export const saveExplorer = (s: ExplorerState) => write(STATE_KEY, s);

const listeners = new Set<() => void>();
let order: string[] | null = null;

export function setExplorerOrder(slugs: string[]) {
  if (order && order.join() === slugs.join()) return;
  order = slugs;
  write(ORDER_KEY, slugs);
  listeners.forEach((l) => l());
}

export function explorerOrder(): string[] {
  if (order) return order;
  const saved = read(ORDER_KEY);
  order = Array.isArray(saved) ? saved.filter((s): s is string => typeof s === "string") : [];
  return order;
}

export function subscribeOrder(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** The tab a project window last showed, per project. */
const TAB_KEY = "karimos.project-tabs";

export function savedTab(slug: string): string | null {
  const all = read(TAB_KEY);
  return all && typeof all === "object" && typeof (all as Record<string, unknown>)[slug] === "string" ? ((all as Record<string, string>)[slug] ?? null) : null;
}

export function saveTab(slug: string, tab: string) {
  const all = (read(TAB_KEY) as Record<string, string> | null) ?? {};
  write(TAB_KEY, { ...all, [slug]: tab });
}
