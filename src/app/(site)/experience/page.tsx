import type { Metadata } from "next";

import { ExperienceSection } from "@/components/sections/ExperienceSection";

export const metadata: Metadata = {
  title: "Experience",
  description:
    "Software Engineering and Digital Verification internships, freelance software development and web development experience — Abdalkarim Dwikat.",
  alternates: { canonical: "/experience" },
};

export default function ExperiencePage() {
  return <ExperienceSection />;
}
