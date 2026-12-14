"use client";

import dynamic from "next/dynamic";
import { useState } from "react";

/**
 * Hero slot for the ASCII avatar.
 *
 * three.js (~600 KB) loads in its own chunk, client-only, and only on pages
 * that render this slot — which the home page does only when the personal GLB
 * actually exists in `public/`. If the model or WebGL turns out to be
 * unavailable at runtime, the slot removes itself and the hero looks exactly
 * as it did before the avatar existed.
 */
/**
 * ASCII conversion is OFF while the model's facial likeness is under review:
 * the slot shows the plain shaded 3D model. Turn back on only after the
 * likeness is approved.
 */
const ASCII_ENABLED = false;

const AsciiAvatar = dynamic(() => import("./AsciiAvatar"), {
  ssr: false,
  loading: () => null,
});

export function HeroAvatar({ src, className = "" }: { src: string; className?: string }) {
  const [unavailable, setUnavailable] = useState(false);
  if (unavailable) return null;
  return (
    <div data-avatar="" className={className}>
      <AsciiAvatar
        src={src}
        ascii={ASCII_ENABLED}
        onUnavailable={() => setUnavailable(true)}
      />
    </div>
  );
}
