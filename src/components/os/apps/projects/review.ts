"use client";

import { useSyncExternalStore } from "react";

/**
 * REVIEW MODE — for working on content, never for visitors.
 *
 * On: in `next dev`, or after opening any page with `?review` (remembered
 * for the browser tab). Off: everywhere else, including the published site.
 *
 * In review mode the Projects app shows what is missing: placeholders for
 * missing hero media, diagrams and gallery media, flags on unverified
 * metrics, and a per-project list of gaps (os/project-model.ts auditProject).
 * Without it, missing sections are simply not rendered.
 */
const KEY = "karimos.review";

function read(): boolean {
  if (process.env.NODE_ENV === "development") return true;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.has("review")) {
      const on = params.get("review") !== "0";
      if (on) window.sessionStorage.setItem(KEY, "1");
      else window.sessionStorage.removeItem(KEY);
      return on;
    }
    return window.sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

const noop = () => () => {};

export function useReviewMode(): boolean {
  return useSyncExternalStore(noop, read, () => false);
}
