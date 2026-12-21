import { academicDisciplines } from "@/data/education";
import { disciplineById } from "@/data/engineering";
import { parseView, viewPath } from "@/os/asgard-model";
import { ASGARD_EXPERIMENTS } from "@/data/asgard-experiments";
import { channelById } from "@/os/contact-model";
import { parseAcademicArg } from "@/os/education-model";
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
  if (app === "academic") {
    const a = parseAcademicArg(arg);
    if (a?.kind === "discipline") {
      const d = academicDisciplines.find((x) => x.id === a.id);
      if (d) return { icon: d.icon, accent: d.accent, path: `~/education/coursework/${d.dir}`, frame: d.accent };
    }
    if (a?.kind === "cert") return { icon: "award", accent: "green", path: "~/education/certifications", frame: "green" };
    if (a?.kind === "training") return { icon: "book", accent: "cyan", path: "~/education/training", frame: "cyan" };
    if (a?.kind === "dir") return { icon: "folder", accent: "green", path: `~/education/${a.id}`, frame: "green" };
    return { icon: "education", accent: "green", path: "~/education/birzeit-university", frame: "green" };
  }
  if (app === "channel") {
    const c = channelById(arg);
    const icon: Glyph = c?.id === "linkedin" ? "linkedin" : c?.id === "github" ? "github" : c?.id === "card" ? "idcard" : "contact";
    return { icon, accent: c?.accent ?? "green", path: c?.path ?? "~/contact", frame: c?.accent ?? "green" };
  }
  if (app === "asgard") {
    return { icon: "asgard", accent: "green", path: viewPath(parseView(arg ?? "", ASGARD_EXPERIMENTS)) };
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
