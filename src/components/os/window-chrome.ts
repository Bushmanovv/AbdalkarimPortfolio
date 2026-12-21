import { disciplineById } from "@/data/engineering";
import { projectPath } from "@/os/project-explorer";
import { apps, type AppAccent, type AppId } from "@/os/apps";

import type { Glyph } from "./icons";

/**
 * What a window's title bar shows besides its title: icon, accent, path and
 * an optional accent frame. Most apps take these from the registry; a window
 * whose identity depends on its argument (the engineering detail window)
 * derives them here.
 */
export interface WindowChrome {
  icon: Glyph;
  accent: AppAccent;
  /** Shown muted after the title, e.g. `~/about`. */
  path?: string;
  /** Border and soft glow in this accent (the engineering detail window). */
  frame?: AppAccent;
}

export function windowChrome(app: string, arg?: string): WindowChrome {
  const def = apps[app as AppId];
  if (app === "engineering") {
    const d = disciplineById(arg);
    if (d) return { icon: d.icon, accent: d.accent, path: d.path, frame: d.accent };
    return { icon: "engineering", accent: def.accent, path: "~/about", frame: def.accent };
  }
  if (app === "project") {
    return { icon: "project", accent: "green", path: arg ? projectPath(arg) : "~/projects", frame: "green" };
  }
  return {
    icon: def?.id ?? "welcome",
    accent: def?.accent ?? "neutral",
    path: def?.href && def.href !== "/" ? `~${def.href}` : undefined,
  };
}
