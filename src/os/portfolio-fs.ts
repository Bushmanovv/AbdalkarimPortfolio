/**
 * The session's file system, generated from the real portfolio data. One
 * instance per page load, shared by the Terminal, Files and Text Editor.
 */
import { certifications, education } from "@/data/education";
import { experience } from "@/data/experience";
import { languages, profile } from "@/data/profile";
import { publishedProjects } from "@/data/projects";
import { skillGroups } from "@/data/skills";

import { VFS } from "./vfs";

let shared: VFS | null = null;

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
    });
  }
  return shared;
}
