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
  pending: () => import("./apps/PendingApp").then((m) => ({ default: m.PendingApp })),
};

const ResumeApp = lazy(loaders.resume);
const PendingApp = lazy(loaders.pending);

/** Warm every app chunk. Called once the desktop is idle. */
export function preloadApps() {
  Object.values(loaders).forEach((load) => void load());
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
      {app === "resume" ? <ResumeApp /> : apps[app].status === "planned" ? <PendingApp app={app} /> : null}
    </Suspense>
  );
}
