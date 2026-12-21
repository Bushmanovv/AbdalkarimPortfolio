"use client";

import { createContext, useContext, useEffect, useRef, useSyncExternalStore } from "react";

import { ASGARD_EXPERIMENTS } from "@/data/asgard-experiments";
import { ASGARD_MODULES } from "@/data/asgard-modules";
import { projects } from "@/data/projects";
import { ACCENT_HEX, type AsgardModule, type AsgardModuleId, type AsgardView } from "@/os/asgard-model";

export const MODULES = ASGARD_MODULES;
export const EXPERIMENTS = ASGARD_EXPERIMENTS;

export const moduleById = (id: AsgardModuleId) => MODULES.find((m) => m.id === id)!;
export const colorOf = (m: AsgardModule | AsgardModuleId) => ACCENT_HEX[(typeof m === "string" ? moduleById(m) : m).accent];
export const projectTitle = (slug: string) => projects.find((p) => p.slug === slug)?.title ?? slug;
export const projectExists = (slug: string) => projects.some((p) => p.slug === slug);

/** Navigation and animation state shared by every ASGARD view. */
export interface AsgardCtx {
  go: (v: AsgardView) => void;
  /** Animations may run: window visible, tab visible, motion allowed. */
  live: boolean;
  /** Window and tab visible (state machines may step, even with reduced motion). */
  visible: boolean;
  reduced: boolean;
  review: boolean;
  openProject: (slug: string, el: Element) => void;
}

export const AsgardContext = createContext<AsgardCtx | null>(null);

export function useAsgard(): AsgardCtx {
  const c = useContext(AsgardContext);
  if (!c) throw new Error("useAsgard outside AsgardApp");
  return c;
}

const subscribeVisibility = (cb: () => void) => {
  document.addEventListener("visibilitychange", cb);
  return () => document.removeEventListener("visibilitychange", cb);
};

export const usePageHidden = () => useSyncExternalStore(subscribeVisibility, () => document.hidden, () => false);

const REDUCED = "(prefers-reduced-motion: reduce)";
const subscribeReduced = (cb: () => void) => {
  const m = window.matchMedia(REDUCED);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

export const useReducedMotion = () => useSyncExternalStore(subscribeReduced, () => window.matchMedia(REDUCED).matches, () => false);

/**
 * Calls `fn` every `ms` while `on`. The simulations step only while the
 * window and the tab are visible and motion is allowed; otherwise they hold.
 */
export function useTicker(on: boolean, ms: number, fn: () => void) {
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  });
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => ref.current(), ms);
    return () => clearInterval(t);
  }, [on, ms]);
}
