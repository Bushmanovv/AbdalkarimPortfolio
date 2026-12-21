"use client";

import { lazy, Suspense } from "react";

import { apps, type AppId } from "@/os/apps";

import { Welcome } from "./apps/Welcome";

/**
 * Binds registry entries to components. Welcome is eager: it is in the
 * server-rendered first paint and is the boot cinematic's destination.
 * Everything else is split into its own chunk and only fetched when opened —
 * or earlier, at idle, by `preloadApps`, so opening is instant without
 * costing the first load.
 */

const loaders = {
  resume: () => import("./apps/ResumeApp"),
  terminal: () => import("./apps/TerminalApp"),
  home: () => import("./apps/FilesApp"),
  editor: () => import("./apps/EditorApp"),
  asgard: () => import("./apps/asgard/AsgardApp"),
  contact: () => import("./apps/contact/ContactApp"),
  channel: () => import("./apps/contact/ChannelDetail"),
  about: () => import("./apps/about/AboutApp").then((m) => ({ default: m.AboutApp })),
  engineering: () => import("./apps/about/EngineeringDetail"),
  project: () => import("./apps/projects/ProjectWindow"),
  experience: () => import("./apps/experience/ExperienceApp"),
  education: () => import("./apps/education/EducationApp"),
  skills: () => import("./apps/skills/SkillsApp"),
  academic: () => import("./apps/education/AcademicDetail"),
  workshop: () => import("./apps/WorkshopApp"),
  games: () => import("./apps/GamesApp"),
  projects: () => import("./apps/projects/ProjectsApp"),
  snake: () => import("./apps/SnakeApp"),
  mines: () => import("./apps/MinesApp"),
  pending: () => import("./apps/PendingApp").then((m) => ({ default: m.PendingApp })),
};

const ResumeApp = lazy(loaders.resume);
const TerminalApp = lazy(loaders.terminal);
const FilesApp = lazy(loaders.home);
const EditorApp = lazy(loaders.editor);
const PendingApp = lazy(loaders.pending);
const WorkshopApp = lazy(loaders.workshop);
const GamesApp = lazy(loaders.games);
const SnakeApp = lazy(loaders.snake);
const MinesApp = lazy(loaders.mines);
const ProjectsApp = lazy(loaders.projects);
const AboutApp = lazy(loaders.about);
const EngineeringDetail = lazy(loaders.engineering);
const ProjectWindow = lazy(loaders.project);
const AsgardApp = lazy(loaders.asgard);
const ContactApp = lazy(loaders.contact);
const ChannelDetail = lazy(loaders.channel);
const EducationApp = lazy(loaders.education);
const AcademicDetail = lazy(loaders.academic);
const ExperienceApp = lazy(loaders.experience);
const SkillsApp = lazy(loaders.skills);

function body(app: AppId) {
  switch (app) {
    case "resume":
      return <ResumeApp />;
    case "terminal":
      return <TerminalApp />;
    case "home":
      return <FilesApp />;
    case "editor":
      return <EditorApp />;
    case "about":
      return <AboutApp />;
    case "asgard":
      return <AsgardApp />;
    case "contact":
      return <ContactApp />;
    case "education":
      return <EducationApp />;
    case "experience":
      return <ExperienceApp />;
    case "skills":
      return <SkillsApp />;
    case "projects":
      return <ProjectsApp />;
    case "workshop":
      return <WorkshopApp />;
    case "games":
      return <GamesApp />;
    case "snake":
      return <SnakeApp />;
    case "mines":
      return <MinesApp />;
    case "channel":
      return <ChannelDetail />;
    case "academic":
      return <AcademicDetail />;
    case "engineering":
      return <EngineeringDetail />;
    case "project":
      return <ProjectWindow />;
    default:
      return apps[app].status === "planned" ? <PendingApp app={app} /> : null;
  }
}

/** Warm every app chunk. Called once the desktop is idle. */
export function preloadApps() {
  // The workshop pulls in three.js and its engine: it loads only when opened.
  Object.entries(loaders).forEach(([name, load]) => {
    if (name !== "workshop") void load();
  });
}

function Loading() {
  return (
    <p className="px-6 py-8 font-mono text-[12px] text-fg-muted">
      loading<span className="caret ml-1" />
    </p>
  );
}

export function AppContent({ app }: { app: AppId; arg?: string }) {
  if (app === "welcome") return <Welcome />;
  return (
    <Suspense fallback={<Loading />}>
      {body(app)}
    </Suspense>
  );
}
