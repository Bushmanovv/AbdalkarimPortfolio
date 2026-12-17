import type { Metadata } from "next";

import { SkillsSection } from "@/components/sections/SkillsSection";

export const metadata: Metadata = {
  title: "Skills",
  description:
    "Engineering stack — Python, C/C++, SystemVerilog, PyTorch, TensorFlow, OpenCV, LangChain, RAG, FastAPI, Flask, React, Raspberry Pi, ESP32, Embedded Linux and UVM verification.",
  alternates: { canonical: "/skills" },
};

export default function SkillsPage() {
  return <SkillsSection />;
}
