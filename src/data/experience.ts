import type { ExperienceItem } from "@/types";

/**
 * EXPERIENCE DATA
 * ===============
 *
 * One entry per position, most recent start first (ties keep this order).
 * The Experience app, the classic /experience page, the terminal
 * (`cat experience.log`) and ~/experience/*.md all read this list.
 *
 * Logos: put the official file in public/experience/ and set `logo`:
 *   bank-of-palestine-logo.webp, progineer-technologies-logo.webp,
 *   orion-vlsi-technologies-logo.webp, bilsan-business-solutions-logo.webp
 * `logoBackground` is the logo's own field colour, so a logo drawn for a
 * light page keeps its colours on the dark desktop. Without a logo (or if
 * the file fails) the app shows the company's initials, and a code glyph
 * for the freelance position. Never recolour or redraw a logo.
 *
 * `technologies` are tools; `competencies` are methods and professional
 * skills. Nothing here is invented: the Bank of Palestine wording was
 * supplied for this portfolio (provisional public wording), the rest comes
 * from the earlier verified entries.
 */
export const experience: ExperienceItem[] = [
  {
    id: "bank-of-palestine",
    logo: "/experience/bank-of-palestine-logo.webp",
    logoBackground: "#a2015e",
    company: "Bank of Palestine",
    role: "Change & Release Officer",
    location: "Ramallah, Palestine",
    period: "Oct 2026 – Present",
    start: "2026-10",
    startYear: "2026",
    current: true,
    employmentType: "Full-time",
    discipline: { label: "Systems & IT Operations", accent: "green" },
    tags: ["IT Operations", "Change Management", "Release Management"],
    summary: "IT change governance, release coordination and production readiness across enterprise IT systems and services.",
    highlights: [
      "Coordinate IT change requests and release activities across enterprise systems",
      "Coordinate Change Advisory Board (CAB) activities and change approvals",
      "Support User Acceptance Testing (UAT) and production readiness validation",
      "Coordinate release scheduling and implementation activities",
      "Collaborate with technical teams and business stakeholders throughout the change lifecycle",
      "Support change governance, documentation and operational compliance",
    ],
    technologies: [],
    competencies: ["IT Governance", "Change Management", "Release Management", "IT Operations", "CAB Coordination", "UAT", "Production Readiness"],
    review: "Provisional public wording supplied for the portfolio; confirm before publishing. No internal systems, procedures or customer information may be added.",
  },
  {
    id: "progineer-technologies",
    logo: "/experience/progineer-technologies-logo.webp",
    logoBackground: "#ffffff",
    company: "Progineer Technologies",
    role: "Software Engineering Intern",
    location: "Ramallah, Palestine",
    period: "Oct 2025 – Feb 2026",
    start: "2025-10",
    startYear: "2025",
    employmentType: "Internship",
    discipline: { label: "Software Engineering", accent: "cyan" },
    tags: ["Software Engineering", "Full-Stack", "Automation"],
    summary:
      "Built a full-stack real-time Email Alert Management System that turned an unmanaged alert inbox into a tracked, assignable workflow.",
    highlights: [
      "Automated alert ingestion over IMAP: parsing, normalisation, deduplication and delegation",
      "Engineered a Flask REST API backed by SQLite",
      "Built the operator dashboard in React and Vite",
      "Implemented role-based access control and bulk actions across alert sets",
      "Added WebSocket live synchronisation across connected clients",
    ],
    technologies: ["Python", "Flask", "React", "Vite", "SQLite", "REST API", "WebSockets", "IMAP"],
    competencies: ["Automation"],
    projects: ["progineer-email-alert"],
  },
  {
    id: "orion-vlsi-technologies",
    logo: "/experience/orion-vlsi-technologies-logo.webp",
    logoBackground: "#ffffff",
    company: "Orion VLSI Technologies",
    role: "Digital Verification Intern",
    location: "Rawabi, Palestine",
    period: "Oct 2025 – Jan 2026",
    start: "2025-10",
    startYear: "2025",
    employmentType: "Internship",
    discipline: { label: "Hardware & Digital Verification", accent: "yellow" },
    tags: ["Digital Verification", "UVM", "RTL Validation"],
    summary:
      "Developed modular SystemVerilog/UVM testbenches and drove RTL validation through constrained-random verification and coverage closure.",
    highlights: [
      "Built reusable UVM components: drivers, monitors, scoreboards and sequences",
      "Applied constrained-random verification",
      "Wrote assertions for protocol and interface checking",
      "Collected and analysed functional and code coverage toward closure",
      "Validated RTL behaviour against the specification",
    ],
    technologies: ["SystemVerilog", "UVM", "RTL", "Assertions", "Functional Coverage", "Code Coverage"],
    competencies: ["Verification"],
    projects: ["dv-project"],
    review:
      "Related project supplied in the brief: the DV Project entry describes a four-person team project (academic). Confirm that it belongs with this internship.",
  },
  {
    id: "self-employed",
    company: "Self-Employed",
    role: "Freelance Software Developer",
    location: "Remote",
    period: "2023 – Present",
    start: "2023",
    startYear: "2023",
    current: true,
    employmentType: "Freelance",
    discipline: { label: "Software Engineering", accent: "cyan" },
    tags: ["Software Engineering", "Web Applications", "Automation"],
    summary:
      "Deliver web applications and workflow automation for clients, translating business requirements into working software.",
    highlights: [
      "Develop and deploy web applications",
      "Translate business requirements into working software",
      "Build workflow automation for repetitive operational tasks",
      "Integrate third-party APIs and AI services into existing products",
      "Design and integrate databases",
    ],
    technologies: ["APIs", "Databases"],
    competencies: ["Software Development", "Automation", "AI Integration", "Web Applications"],
    review: "Still marked Present while the Bank of Palestine role is full-time: confirm whether freelance work continues.",
  },
  {
    id: "bilsan-business-solutions",
    logo: "/experience/bilsan-business-solutions-logo.webp",
    logoBackground: "#ffffff",
    company: "Bilsan Business Solutions",
    role: "Web Development Intern",
    location: "Ramallah, Palestine",
    period: "2023 – 2024",
    start: "2023",
    startYear: "2023",
    employmentType: "Internship",
    discipline: { label: "Software Engineering", accent: "cyan" },
    tags: ["Web Development", "Responsive UI", "QA"],
    summary: "Built responsive interfaces and reusable UI components, with QA and debugging across browsers.",
    highlights: [
      "Built responsive interfaces in HTML, CSS and JavaScript",
      "Developed reusable UI components",
      "Performed QA on delivered interfaces",
      "Debugged cross-browser layout and behaviour issues",
    ],
    technologies: ["HTML", "CSS", "JavaScript"],
    competencies: ["Responsive Design", "QA"],
  },
];
