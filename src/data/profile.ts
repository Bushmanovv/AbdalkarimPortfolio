import { asset, siteUrl } from "@/lib/site";
import type { LanguageProficiency, NavItem } from "@/types";

/**
 * Single source of truth for identity, contact details and links.
 * Nothing in this object should be duplicated inside components.
 */
export const profile = {
  name: "Abdalkarim Dwikat",
  username: "abdalkarim",
  host: "portfolio",

  /**
   * Broadened from "Software & AI Engineer" so the title covers the hardware
   * half of the degree too. The disciplines line underneath is what keeps the
   * AI identity explicit — the title generalises, it does not replace.
   */
  primaryTitle: "Computer Engineer",
  degree: "B.Sc. Computer Engineering",
  university: "Birzeit University",

  location: "Ramallah, Palestine",

  email: "karimdwikat22@gmail.com",

  github: "https://github.com/Bushmanovv",
  githubHandle: "github.com/Bushmanovv",

  linkedin: "https://linkedin.com/in/abdalkarim-dwikat",
  linkedinHandle: "linkedin.com/in/abdalkarim-dwikat",

  /** Public origin of the deployment — see `src/lib/site.ts`. */
  website: siteUrl,

  status: "Open to opportunities",

  /** Drop a replacement PDF at `public/resume.pdf` to update the résumé.
   *  Base-path prefixed: it is opened by plain anchors, not `next/link`. */
  resumeUrl: asset("/resume.pdf"),

  /** Disciplines shown directly under the primary title. */
  domains: [
    "AI & Software",
    "Digital Design & Verification",
    "Embedded Systems",
  ],

  heroStatement:
    "Building intelligent software and digital systems — from AI-powered applications and embedded intelligence to RTL design and verification.",

  /** The desktop Welcome window's disciplines line and introduction. The
   *  classic page keeps `domains` / `heroStatement` above. */
  welcomeDomains: ["Software", "Hardware", "Infrastructure", "Intelligent Systems"],

  welcomeIntro:
    "Computer engineer exploring the intersection of software, hardware and infrastructure, with a focus on building reliable, intelligent systems.",

  /** The Welcome window's words, exactly as approved: nothing is added. */
  welcome: {
    greeting: "Hello, I'm",
    name: "Abdalkarim Dwikat.",
    intro: "I like understanding how things work, taking them apart and building something better.",
    detail: "Exploring computing, from hardware and software to networks and infrastructure.",
  },

  positioning:
    "Computer Engineering graduate working across the full stack of the discipline — AI and backend software, real-time ML on embedded Linux, and RTL design and SystemVerilog/UVM verification.",
} as const;

/** `user@host` string used by every prompt on the site. */
export const promptUser = `${profile.username}@${profile.host}`;

/**
 * Each nav item carries the command the terminal types when it is activated.
 * Every one of these strings must resolve in `src/lib/commands.ts`, so that a
 * click and a typed command run the exact same code path.
 */
export const navigation: NavItem[] = [
  { label: "home", href: "/", command: "cd ~" },
  { label: "about", href: "/about", command: "whoami" },
  { label: "projects", href: "/projects", command: "cd ~/projects && ls" },
  { label: "experience", href: "/experience", command: "git log --experience" },
  { label: "skills", href: "/skills", command: "tree ~/skills" },
  { label: "education", href: "/education", command: "cat education.txt" },
  { label: "contact", href: "/contact", command: "contact --me" },
];

/** External sidebar links, which also echo a command before opening. */
export const externalLinks = [
  { label: "resume.pdf", href: profile.resumeUrl, command: "open resume.pdf" },
  { label: "github", href: profile.github, command: "open github" },
  { label: "linkedin", href: profile.linkedin, command: "open linkedin" },
];

export const languages: LanguageProficiency[] = [
  { language: "Arabic", level: "Native" },
  { language: "Russian", level: "Bilingual" },
  { language: "English", level: "C1" },
  { language: "German", level: "C1" },
  { language: "Ukrainian", level: "A2" },
  { language: "Hebrew", level: "A1" },
];

export const professionalSkills = [
  "Leadership",
  "Problem Solving",
  "Critical Thinking",
  "Teamwork",
  "Communication",
  "Adaptability",
  "Working Under Pressure",
];

/** The layer-crossing story told on the About page. */
export const engineeringLayers = [
  { label: "AI / ML", accent: "purple" as const },
  { label: "Software", accent: "cyan" as const },
  { label: "Linux / Systems", accent: "green" as const },
  { label: "Embedded", accent: "yellow" as const },
  { label: "Digital Design / RTL", accent: "yellow" as const },
  { label: "Verification", accent: "green" as const },
  { label: "Hardware / Digital Logic", accent: "yellow" as const },
];

/**
 * The span paragraph on the About page. It sits after the existing bio rather
 * than in place of it: the AI/software identity leads, this widens it.
 */
export const engineeringSpan =
  "My work spans both intelligent software and digital hardware. Alongside AI and software engineering, I have hands-on experience in RTL verification with SystemVerilog/UVM, processor design, digital systems and embedded hardware. I enjoy working across abstraction levels — from digital logic and verification to embedded systems and AI-powered applications.";

export const engineeringPhilosophy =
  "I enjoy engineering problems that cross traditional boundaries — where software needs to understand hardware, AI needs to operate under real-world constraints, or automation needs to integrate with existing systems.";
