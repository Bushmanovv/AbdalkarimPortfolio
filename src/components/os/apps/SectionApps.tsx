"use client";

import { ContactSection } from "@/components/sections/ContactSection";
import { EducationSection } from "@/components/sections/EducationSection";
import { SkillsSection } from "@/components/sections/SkillsSection";

/**
 * The portfolio's sections as desktop apps. Each renders the very component
 * its standalone page renders (`components/sections/*`), so the desktop and
 * the shareable URLs can never drift apart. Internal links inside them are
 * turned into app launches by the window (see Window.tsx).
 *
 * Projects (apps/projects/), About Me (apps/about/) and Experience
 * (apps/experience/) have their own desktop
 * designs; their standalone pages keep the shared section components.
 */

export function ContactApp() {
  return <ContactSection />;
}
export function EducationApp() {
  return <EducationSection />;
}
export function SkillsApp() {
  return <SkillsSection />;
}
