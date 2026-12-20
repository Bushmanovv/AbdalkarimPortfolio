"use client";

import { useState } from "react";

import { asset } from "@/lib/site";
import { cn } from "@/lib/utils";
import type { MediaItem } from "@/types";

import { MediaViewer } from "./MediaViewer";

/**
 * Thumbnails of a project's media; each opens the viewer at that item.
 * Images load lazily; videos show their poster (or a play mark) and never
 * load until played in the viewer. A file that fails to load is replaced by
 * its description rather than a broken image.
 */
export function MediaGallery({ items }: { items: MediaItem[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  if (!items.length) return null;

  return (
    <>
      <ul className="grid gap-4 @[40rem]:grid-cols-2" data-media="">
        {items.map((m, i) => {
          const thumb = m.kind === "video" ? m.poster : m.src;
          const broken = !thumb || failed.has(thumb);
          return (
            <li key={m.src}>
              <figure>
                <button
                  type="button"
                  onClick={() => setOpen(i)}
                  aria-label={`${m.kind === "video" ? "Play video" : "Enlarge"}: ${m.alt}`}
                  className="group relative block aspect-[16/10] w-full overflow-hidden border border-line/50 bg-bg-secondary outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-term-green"
                  data-media-item={i}
                >
                  {broken ? (
                    <span className="absolute inset-0 grid place-items-center px-4 text-center font-mono text-[11.5px] text-fg-muted">{m.alt}</span>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element -- static export: no image optimiser
                    <img
                      src={asset(thumb)}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      onError={() => setFailed((f) => new Set(f).add(thumb))}
                      style={{ objectPosition: m.position }}
                      className="h-full w-full object-cover transition-[filter] duration-300 group-hover:brightness-110"
                    />
                  )}
                  {m.kind === "video" ? (
                    <span aria-hidden className="absolute inset-0 grid place-items-center">
                      <span className="grid h-11 w-11 place-items-center border border-fg/40 bg-bg/70 font-mono text-[13px] text-fg">▶</span>
                    </span>
                  ) : null}
                </button>
                {m.caption ? <figcaption className={cn("mt-2 font-mono text-[11.5px] text-fg-muted")}>{m.caption}</figcaption> : null}
              </figure>
            </li>
          );
        })}
      </ul>
      {open !== null ? <MediaViewer items={items} start={open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}
