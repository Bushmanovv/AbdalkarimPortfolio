/**
 * The visitor's file system, generated from the real portfolio data. One
 * instance per page load, shared by the Terminal, Files and Text Editor.
 *
 * In the browser it is also persistent: the visitor's side of the tree
 * (their files, folders and edits — never the generated portfolio files) is
 * restored from `localStorage` when the instance is created and written back
 * after every change. See `os/persistence.ts` and `VFS.snapshot`.
 */
import { ASGARD_EXPERIMENTS } from "@/data/asgard-experiments";
import { ASGARD_MODULES } from "@/data/asgard-modules";
import { certifications, education } from "@/data/education";
import { experience } from "@/data/experience";
import { languages, profile } from "@/data/profile";
import { publishedProjects } from "@/data/projects";
import { skillGroups } from "@/data/skills";

import { asgardTree } from "./asgard-model";
import { browserKV, clear, load, save, validateFs } from "./persistence";
import { VFS, type RestoreReport } from "./vfs";

export interface FsPersistStatus {
  /** ok: saved after every change · session: storage unavailable, files last
   *  for this visit · full: the last change could not be saved */
  state: "ok" | "session" | "full";
  /** Set when a stored record was unreadable and was discarded. */
  recovered?: string;
  report?: RestoreReport;
}

let shared: VFS | null = null;
let status: FsPersistStatus = { state: "ok" };

export function getVFS(): VFS {
  if (!shared) {
    shared = new VFS({
      profile,
      languages,
      projects: publishedProjects,
      experience,
      skillGroups,
      education,
      certifications,
      asgard: asgardTree(ASGARD_MODULES, ASGARD_EXPERIMENTS),
    });
    if (typeof window !== "undefined") attach(shared);
  }
  return shared;
}

function attach(vfs: VFS) {
  const kv = browserKV();
  if (!kv) {
    status = { state: "session" };
    return;
  }
  const r = load(kv, "fs", validateFs);
  if (r.status === "ok") status = { state: "ok", report: vfs.restore(r.data) };
  else if (r.status === "corrupt" || r.status === "incompatible") status = { state: "ok", recovered: r.reason };
  vfs.subscribe(() => {
    const s = save(kv, "fs", vfs.snapshot());
    status = { ...status, state: s.ok ? "ok" : s.reason === "quota" ? "full" : "session" };
  });
}

/** How the file system is being kept, for the Terminal's start-up notes. */
export function fsPersistStatus(): FsPersistStatus {
  return status;
}

/** `reset files`: back to the generated tree, and nothing stored. */
export function resetFiles(): void {
  const vfs = getVFS();
  vfs.reset();
  clear(browserKV(), ["fs"]);
}
