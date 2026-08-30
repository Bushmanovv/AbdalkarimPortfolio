"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";

import { getFocus, type FocusId, type FocusMode } from "@/lib/focus";

/**
 * Reads the active focus from `?focus=` and returns a setter that writes it
 * back to the URL.
 *
 * The URL is the single source of truth, matching how `?filter=` already
 * works on the projects page: a chip click, a shared link and the terminal's
 * `focus --dv` all arrive through the same channel. An unrecognised value
 * falls back to `all` rather than rendering an empty or broken view.
 */
export function useFocus(): {
  focus: FocusMode;
  setFocus: (next: FocusId) => void;
} {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const focus = getFocus(searchParams.get("focus"));

  const setFocus = useCallback(
    (next: FocusId) => {
      const params = new URLSearchParams(searchParams.toString());
      if (next === "all") params.delete("focus");
      else params.set("focus", next);

      const query = params.toString();
      // `replace`, so the back button means "the page before this one" rather
      // than replaying every lens the visitor tried.
      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    },
    [router, pathname, searchParams],
  );

  return { focus, setFocus };
}
