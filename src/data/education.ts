import type { AcademicDiscipline, AcademicDocument, Certification, Education, Training } from "@/types";

/**
 * EDUCATION DATA
 * ==============
 *
 * One source for the Education app (the academic motherboard), the classic
 * /education page, ~/education.md and the terminal.
 *
 * Assets (supply the real files, then set the field; never draw a logo):
 *   public/education/birzeit-university-logo.webp   → education.logo
 *   public/education/udacity-logo.webp               → certification.logo
 *   public/education/gaza-sky-geeks-logo.webp        → certification.logo
 *   public/education/<id>.pdf | .webp                → certification.preview
 *   degree / transcript: only if approved for public display → documents[].src
 */
export const education: Education = {
  institution: "Birzeit University",
  degree: "B.Sc. in Computer Engineering",
  year: "2026",
  location: "Birzeit, Palestine",
  // As on the résumé.
  coursework: [
    "Artificial Intelligence",
    "Information Retrieval & NLP",
    "Algorithms",
    "Operating Systems",
    "Computer Networks",
    "Embedded Systems",
    "Digital Signal Processing",
  ],
};

const SUPPLIED = "Supplied for the Education app (not on the résumé's coursework list): confirm the exact course name.";

/**
 * The four modules of the academic motherboard. The groupings are
 * organisational, not official specialisations. Courses from the résumé
 * carry no flag; the rest were supplied in the Education brief and are
 * flagged in review mode until their exact names are confirmed.
 */
export const academicDisciplines: readonly AcademicDiscipline[] = [
  {
    id: "systems",
    name: "Systems & Infrastructure",
    lines: ["Systems &", "Infrastructure"],
    accent: "green",
    icon: "layers",
    dir: "systems",
    context: "How software meets the machine: operating systems, processor and memory organisation, and working on Linux.",
    courses: [
      { name: "Operating Systems" },
      { name: "Computer Architecture", review: SUPPLIED },
      { name: "Computer Organization", review: SUPPLIED },
      { name: "Linux Laboratory", review: SUPPLIED },
    ],
    projects: ["5-stage-pipelined-risc", "rescue-robot-ga"],
  },
  {
    id: "software",
    name: "Software & Networking",
    lines: ["Software &", "Networking"],
    accent: "cyan",
    icon: "nodes",
    dir: "networking",
    context: "Networked software and its foundations: protocols, security and cryptography, algorithms, databases and engineering practice.",
    courses: [
      { name: "Computer Networks" },
      { name: "Information Security", review: SUPPLIED },
      { name: "Applied Cryptography", review: SUPPLIED },
      { name: "Data Structures & Algorithms", review: "Listed on the résumé as \"Algorithms\": confirm the official course name." },
      { name: "Database Systems", review: SUPPLIED },
      { name: "Software Engineering", review: SUPPLIED },
    ],
    projects: ["progineer-email-alert", "ai-code-review-assistant", "topcar"],
  },
  {
    id: "hardware",
    name: "Hardware & Embedded Systems",
    lines: ["Hardware &", "Embedded Systems"],
    accent: "yellow",
    icon: "chip",
    dir: "hardware",
    context: "From logic to devices: digital system design, integrated circuits, embedded and real-time systems, and processor design in the lab.",
    courses: [
      { name: "Advanced Digital Systems", review: SUPPLIED },
      { name: "Digital Integrated Circuits", review: SUPPLIED },
      { name: "Embedded & Real-Time Systems", review: "Listed on the résumé as \"Embedded Systems\": confirm the official course name." },
      { name: "Computer Design Laboratory", review: SUPPLIED },
    ],
    projects: ["5-stage-pipelined-risc", "riscv-mini-soc", "apb-uvm-verification", "micromouse"],
  },
  {
    id: "ai",
    name: "AI & Machine Learning",
    lines: ["AI &", "Machine Learning"],
    accent: "purple",
    icon: "brain",
    dir: "ai-ml",
    context: "Intelligent systems and the signals they learn from: search and learning, signal processing, and language and retrieval.",
    courses: [{ name: "Artificial Intelligence" }, { name: "Digital Signal Processing" }, { name: "Information Retrieval & NLP" }],
    projects: ["eeg-prosthetic-hand", "ai-clinic-secretary", "neural-vision"],
  },
];

/** Grouped coursework for the classic page and ~/education.md (derived, never duplicated). */
education.courseworkGroups = academicDisciplines.map((d) => ({
  label: d.name,
  accent: d.accent,
  items: d.courses.map((c) => c.name),
}));

/**
 * Earned credentials, as listed on the résumé. `credentialUrl`, `completed`,
 * `logo` and `preview` stay empty until the real link, date and files exist;
 * the UI hides each one while it is blank.
 */
export const certifications: Certification[] = [
  {
    id: "udacity-ai-tensorflow",
    issuer: "Udacity",
    title: "AI with TensorFlow Nanodegree",
    credentialUrl: "",
    description: "Nanodegree programme in AI with TensorFlow, listed on the résumé under Certifications.",
  },
  {
    id: "udacity-data-analysis",
    issuer: "Udacity",
    title: "Data Analysis Nanodegree",
    credentialUrl: "",
    description: "Nanodegree programme in data analysis, listed on the résumé under Certifications.",
  },
  {
    id: "gsg-data-science",
    issuer: "Gaza Sky Geeks",
    title: "Data Science Program",
    credentialUrl: "",
    description: "Data science programme, listed on the résumé under Certifications.",
  },
];

/** Training in progress: not credentials. */
export const training: Training[] = [
  {
    id: "ggateway-data-science",
    provider: "GGateway",
    title: "Data Science & Machine Learning",
    area: "Data Science & ML",
    label: "GGateway — Data Science & ML",
    review: "Supplied in the Education brief \"subject to confirmation of current status\": confirm it is ongoing.",
  },
  {
    id: "ccna",
    provider: "Cisco",
    title: "CCNA — Networking",
    area: "Networking",
    label: "CCNA — Networking",
    review: "Supplied in the Education brief (also on the About Me map): confirm it is ongoing.",
  },
  {
    id: "ibs-ai-ds-bootcamp",
    provider: "IBS",
    title: "AI & Data Science Bootcamp",
    area: "AI & Data Science",
    label: "IBS — AI/DS Bootcamp",
    progress: { label: "Halfway", fraction: 0.5 },
    review: "Supplied by the owner as \"halfway\" (replaces the PMP entry in the reference): confirm the provider's full name.",
  },
];

/** Academic documents. None is public yet. */
export const academicDocuments: AcademicDocument[] = [
  { id: "degree", file: "degree.pdf", label: "Degree certificate", unavailable: "Not published yet." },
];

export const disciplineByIdEdu = (id: string | undefined) => academicDisciplines.find((d) => d.id === id);
