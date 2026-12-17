import type { Metadata } from "next";

import { ProjectsSection } from "@/components/sections/ProjectsSection";

export const metadata: Metadata = {
  title: "Projects",
  description:
    "Engineering projects by Abdalkarim Dwikat — real-time EEG classification driving a prosthetic hand, Arabic RAG assistant, LLM code review tooling, computer vision and digital verification work.",
  alternates: { canonical: "/projects" },
};

export default function ProjectsPage() {
  return <ProjectsSection />;
}
