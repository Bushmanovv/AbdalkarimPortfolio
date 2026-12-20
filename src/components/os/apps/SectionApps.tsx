"use client";

import { AboutSection } from "@/components/sections/AboutSection";
import { ContactSection } from "@/components/sections/ContactSection";
import { EducationSection } from "@/components/sections/EducationSection";
import { ExperienceSection } from "@/components/sections/ExperienceSection";
import { SkillsSection } from "@/components/sections/SkillsSection";

/**
 * The portfolio's sections as desktop apps. Each renders the very component
 * its standalone page renders (`components/sections/*`), so the desktop and
 * the shareable URLs can never drift apart. Internal links inside them are
 * turned into app launches by the window (see Window.tsx).
 *
 * Projects has its own desktop design (apps/projects/ProjectsApp.tsx); its
 * standalone pages keep the shared section components.
 */

export function AboutApp() {
  return <AboutSection />;
}
export function ContactApp() {
  return <ContactSection />;
}
export function EducationApp() {
  return <EducationSection />;
}
export function ExperienceApp() {
  return <ExperienceSection />;
}
export function SkillsApp() {
  return <SkillsSection />;
}
