"use client";

import { ContactSection } from "@/components/sections/ContactSection";

/**
 * The portfolio's sections as desktop apps. Each renders the very component
 * its standalone page renders (`components/sections/*`), so the desktop and
 * the shareable URLs can never drift apart. Internal links inside them are
 * turned into app launches by the window (see Window.tsx).
 *
 * Projects, About Me, Experience, Education and Skills (apps/<name>/)
 * have their own desktop designs; their standalone pages keep the shared section components.
 */

export function ContactApp() {
  return <ContactSection />;
}
