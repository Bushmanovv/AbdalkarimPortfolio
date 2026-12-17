/**
 * Site routes ↔ desktop apps. Pure and shared: the shell uses it to turn a
 * legacy command's navigation into an app launch, and windows use it to
 * open internal links as apps instead of leaving the desktop.
 */
import type { AppId } from "./apps";

export interface AppTarget {
  app: AppId;
  arg?: string;
}

const SECTION: Record<string, AppId> = {
  about: "about",
  projects: "projects",
  experience: "experience",
  education: "education",
  skills: "skills",
  contact: "contact",
};

/**
 * Maps an internal pathname (base path already removed, query and hash
 * ignored) to the app that shows the same content, or null when the route
 * has no desktop counterpart (e.g. /classic).
 */
export function appForPath(pathname: string): AppTarget | null {
  const path = pathname.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  if (path === "/") return { app: "welcome" };
  if (/^\/resume\.pdf$/i.test(path)) return { app: "resume" };
  if (path === "/workshop") return { app: "workshop" };
  const parts = path.split("/").filter(Boolean);
  const app = SECTION[parts[0]];
  if (!app) return null;
  if (parts.length === 1) return { app };
  if (app === "projects" && parts.length === 2) return { app, arg: decodeURIComponent(parts[1]) };
  return null;
}
