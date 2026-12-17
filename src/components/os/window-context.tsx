"use client";

import { createContext, useContext } from "react";

import type { AppId } from "@/os/apps";

/** What an app knows about the window it runs in. */
export interface WindowInfo {
  id: string;
  app: AppId;
  /** The launch argument (a path, a project slug…), updated when a
   *  singleton is re-launched with a new one. */
  arg?: string;
  focused: boolean;
  /** False while minimised or on another workspace: heavy apps should rest. */
  visible: boolean;
}

export const WindowContext = createContext<WindowInfo | null>(null);

export function useWindow(): WindowInfo {
  const ctx = useContext(WindowContext);
  if (!ctx) throw new Error("useWindow must be used inside an app window");
  return ctx;
}
