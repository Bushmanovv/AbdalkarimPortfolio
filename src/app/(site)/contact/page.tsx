import type { Metadata } from "next";

import { ContactSection } from "@/components/sections/ContactSection";
import { profile } from "@/data/profile";

export const metadata: Metadata = {
  title: "Contact",
  description: `Get in touch with ${profile.name} — Software & AI Engineer based in ${profile.location}. ${profile.status}.`,
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  return <ContactSection />;
}
