import type { Metadata } from "next";

import { AboutSection } from "@/components/sections/AboutSection";

export const metadata: Metadata = {
  title: "About",
  description:
    "Abdalkarim Dwikat — Software & AI Engineer with a B.Sc. in Computer Engineering from Birzeit University, building systems across AI, backend software, embedded Linux and hardware integration.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return <AboutSection />;
}
