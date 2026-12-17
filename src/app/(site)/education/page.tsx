import type { Metadata } from "next";

import { EducationSection } from "@/components/sections/EducationSection";

export const metadata: Metadata = {
  title: "Education",
  description:
    "B.Sc. in Computer Engineering from Birzeit University (2026), with certifications from Udacity and Gaza Sky Geeks.",
  alternates: { canonical: "/education" },
};

export default function EducationPage() {
  return <EducationSection />;
}
