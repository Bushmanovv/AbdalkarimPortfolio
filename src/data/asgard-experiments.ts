/**
 * ASGARD — experiment records.
 *
 * Three kinds of entry, always distinguishable in the interface:
 *  - experiment + verified source: engineering work that exists elsewhere in
 *    the portfolio (a project, or this site's own repository). Only facts
 *    already published there are repeated.
 *  - simulation: an interactive demonstration built into ASGARD itself. It
 *    runs locally on synthetic data.
 *  - planned / learning: intended work. Never presented as done.
 *
 * Add an entry here to extend ASGARD; no component needs to change.
 * Privacy: no hostnames, addresses, versions, credentials, logs or employer
 * details. Network examples use documentation ranges (RFC 5737).
 */
import type { AsgardExperiment } from "../os/asgard-model";

const PLANNED_REVIEW = "Planned item drawn from the ASGARD brief. Confirm it is intended, or remove it.";

export const ASGARD_EXPERIMENTS: readonly AsgardExperiment[] = [
  /* ── verified ─────────────────────────────────────────────────────── */
  {
    id: "asg-001",
    slug: "static-export-pipeline",
    title: "Static export pipeline for KARIM.OS",
    module: "hermod",
    also: ["yggdrasil"],
    kind: "experiment",
    status: "completed",
    date: "2026-08-19",
    source: { kind: "repository", label: "This portfolio's repository (.github/workflows/deploy.yml)" },
    description: "The workflow that builds this site and publishes it as a static export on every push to the main branch.",
    objective: "Publish the portfolio reproducibly from source, with no manual build step and a guard against shipping assets that must stay private.",
    technologies: ["GitHub Actions", "Node.js", "Next.js static export", "GitHub Pages"],
    topics: ["Continuous integration", "Continuous delivery", "Deployment workflows"],
    architecture: [
      "Trigger: a push to main, or a manual dispatch.",
      "Build job: checkout → install with npm ci → configure Pages → static export.",
      "Guard step: fails the run if 3D workshop assets reach the output.",
      "Deploy job: publishes the uploaded artifact; runs are queued, never cancelled mid-deploy.",
    ],
    method: [
      "Dependencies are installed from the lockfile only (npm ci), so every run builds the same tree.",
      "The base path is read from the Pages configuration, so the build needs no change for a custom domain.",
    ],
    testing: ["The guard step searches the export for 3D models, compressed textures and HDR files and stops the deployment if it finds any."],
    results: ["Every merge to main publishes the site without a manual step."],
    lessons: ["A deployment guard is cheaper than a takedown: check the artifact for what must never ship."],
    links: [{ label: "Repository", href: "https://github.com/Bushmanovv/AbdalkarimPortfolio" }],
  },
  {
    id: "asg-002",
    slug: "headless-linux-inference-host",
    title: "Headless Linux inference host",
    module: "thor",
    also: ["hermod"],
    kind: "experiment",
    status: "completed",
    date: "2026-07",
    source: { kind: "project", slug: "eeg-prosthetic-hand", label: "EEG-Based Artifact Recognition & Prosthetic Hand Control" },
    description: "The classifier of the EEG prosthetic-hand project runs on a Raspberry Pi 5 under Embedded Linux and starts by itself after a power cycle.",
    objective: "Bring an embedded inference host up unattended: no keyboard, no manual start.",
    technologies: ["Raspberry Pi 5", "Embedded Linux", "systemd", "Shell"],
    topics: ["Physical compute", "Infrastructure automation"],
    method: [
      "A single install script provisions the Python virtual environment, configures the UART peripheral and registers a systemd boot service.",
    ],
    results: ["The unit comes up ready after a power cycle with no keyboard attached."],
    related: ["compute-allocation-simulator"],
  },
  {
    id: "asg-003",
    slug: "containerised-application-stack",
    title: "Containerised application stack",
    module: "thor",
    also: ["freya"],
    kind: "experiment",
    status: "completed",
    date: "2025-11",
    source: { kind: "project", slug: "ai-clinic-secretary", label: "AI Clinic Secretary — Arabic Medical Assistant" },
    description: "The AI Clinic Secretary project runs its API, database and retrieval layer as one reproducible Docker stack.",
    objective: "Start every service the application needs with one command, identically on any machine.",
    technologies: ["Docker", "PostgreSQL", "Python"],
    topics: ["Containers", "Database infrastructure"],
    architecture: ["API, database and retrieval layer as separate containers started together.", "PostgreSQL is the authority on appointment state; the language model never writes to it directly."],
    lessons: ["Keep the model out of the write path: intent detection and state change are separate steps."],
    related: ["raid-failure-simulator"],
  },

  /* ── learning ─────────────────────────────────────────────────────── */
  {
    id: "asg-004",
    slug: "ccna-routing-and-switching",
    title: "CCNA study track: routing & switching",
    module: "heimdall",
    kind: "experiment",
    status: "learning",
    source: { kind: "learning", label: "Current learning (Engineering Profile)" },
    description: "Deepening practical networking skills along the Cisco CCNA curriculum.",
    objective: "Move from studied networking theory to configured, tested topologies.",
    technologies: ["Cisco IOS concepts", "Cisco Packet Tracer"],
    topics: ["Routing & switching", "VLANs & segmentation", "Subnetting"],
    related: ["segmentation-and-acl-simulator", "packet-tracer-vlan-lab"],
    review: "From the brief's learning list; no certification is claimed.",
  },

  /* ── simulations (built into ASGARD) ──────────────────────────────── */
  sim("asg-101", "telemetry-and-alerting-simulator", "Telemetry & alerting simulator", "odin",
    "Three simulated nodes emit CPU and memory samples; an alert rule fires when load stays above its threshold.",
    ["Resource utilisation", "Alert rules & thresholds"],
    ["Inject load on a node and watch the rule move from OK to PENDING to FIRING, then resolve."]),
  sim("asg-102", "compute-allocation-simulator", "Compute allocation simulator", "thor",
    "A schematic rack of simulated hosts: inspect a node and place virtual machines or containers within its capacity.",
    ["Resource allocation", "Virtual machines", "Containers"],
    ["Placement refuses a guest that would overcommit memory, and explains why."]),
  sim("asg-103", "log-triage-simulator", "Log triage simulator", "loki",
    "A synthetic event stream with severity filters, search and a guided incident whose root cause can be traced through the logs.",
    ["Log filtering", "Severity levels", "Root-cause analysis"],
    ["Trigger the incident, then follow the correlated events back to the first fault."]),
  sim("asg-104", "raid-failure-simulator", "RAID & failure simulator", "freya",
    "Choose a RAID level for four fictional disks, see usable capacity and fault tolerance, then fail disks and rebuild.",
    ["RAID concepts", "Data integrity"],
    ["Fail one disk under RAID 0, 1, 5 and 10 and compare which arrays survive."]),
  sim("asg-105", "segmentation-and-acl-simulator", "Segmentation & ACL simulator", "heimdall",
    "A segmented network on documentation address ranges: inspect devices, send packets between VLANs and see which access-list rule decides.",
    ["VLANs & segmentation", "Access control lists", "Subnetting"],
    ["Send ICMP, HTTP and SSH between segments and read the matching rule for each result."]),
  sim("asg-106", "rbac-policy-simulator", "RBAC policy simulator", "tyr",
    "A fictional permission matrix: pick a role and an action and follow the request through authentication and policy evaluation.",
    ["Role-based access control", "Least privilege"],
    ["Privileged actions require MFA; switch it off and see them denied."]),
  sim("asg-107", "deployment-pipeline-simulator", "Deployment pipeline simulator", "hermod",
    "A generic six-stage pipeline, SOURCE to VERIFY, with an approval gate, injectable failures and an automatic rollback.",
    ["Continuous integration", "Continuous delivery"],
    ["Fail the test stage or the post-deploy check and see where the pipeline stops."]),
  sim("asg-108", "backup-and-recovery-drill", "Backup & recovery drill", "baldr",
    "A 24-hour backup timeline: choose a schedule, cause a failure at any hour and measure the data lost (RPO) and time to restore (RTO).",
    ["Recovery Point Objective", "Recovery Time Objective", "Integrity verification"],
    ["Move the failure point and compare full-only and full + incremental schedules."]),
  sim("asg-109", "yggdrasil-topology", "YGGDRASIL topology", "yggdrasil",
    "The conceptual architecture of the laboratory as an interactive tree of dependencies.",
    ["Architecture relationships"],
    ["Select a module to see what it depends on and what depends on it."]),

  /* ── planned ──────────────────────────────────────────────────────── */
  planned("asg-201", "prometheus-grafana-stack", "Prometheus & Grafana monitoring stack", "odin",
    "Scrape metrics from lab services with Prometheus and build Grafana dashboards and alert rules on them.",
    ["Prometheus", "Grafana"], ["Resource utilisation", "Alert rules & thresholds"]),
  planned("asg-202", "type-1-hypervisor", "Type-1 hypervisor with virtual machines", "thor",
    "Install a bare-metal hypervisor, create isolated virtual machines and compare their resource allocation.",
    ["Hypervisor", "Virtual machines"], ["Hypervisors", "Virtual networking"]),
  planned("asg-203", "centralised-logging", "Centralised logging pipeline", "loki",
    "Ship logs from several lab services to one searchable store and write queries for common faults.",
    ["Log shipping", "Log queries"], ["Centralised logging (planned)"]),
  planned("asg-204", "filesystem-benchmark", "Filesystem and RAID benchmarking", "freya",
    "Measure throughput and latency for different filesystems and RAID levels on lab disks.",
    ["Linux filesystems", "Software RAID"], ["Filesystems", "RAID concepts"]),
  planned("asg-205", "packet-tracer-vlan-lab", "Packet Tracer: VLANs and inter-VLAN routing", "heimdall",
    "Build a segmented network in Cisco Packet Tracer with VLANs, a trunk and router-on-a-stick inter-VLAN routing.",
    ["Cisco Packet Tracer", "VLANs", "802.1Q"], ["VLANs & segmentation", "Routing & switching"]),
  planned("asg-206", "acl-hardening-lab", "Access-list hardening lab", "heimdall",
    "Write standard and extended ACLs for the segmented lab and test each rule with permitted and denied traffic.",
    ["Cisco Packet Tracer", "ACLs"], ["Access control lists", "Defensive security"]),
  planned("asg-207", "least-privilege-accounts", "Least-privilege lab accounts", "tyr",
    "Separate administrative and everyday accounts, use key-based remote access and document who can do what.",
    ["Linux users & groups", "SSH keys"], ["Least privilege", "Authentication"]),
  planned("asg-208", "lab-configuration-scripts", "Lab configuration as scripts", "hermod",
    "Rebuild a lab machine from shell scripts alone and verify the result is identical each time.",
    ["Shell", "Git"], ["Shell scripting", "Configuration management"]),
  planned("asg-209", "three-two-one-backups", "3-2-1 backups with a restore test", "baldr",
    "Keep three copies on two media with one off-site, and schedule a restore test that verifies checksums.",
    ["Backups", "Checksums"], ["Backup strategies", "Integrity verification"]),
];

function sim(
  id: string,
  slug: string,
  title: string,
  module: AsgardExperiment["module"],
  description: string,
  topics: string[],
  testing: string[],
): AsgardExperiment {
  return {
    id,
    slug,
    title,
    module,
    kind: "simulation",
    status: "completed",
    date: "2026-12-21",
    source: { kind: "asgard", label: "Interactive simulation built into ASGARD" },
    description,
    objective: "Demonstrate the concept interactively. Runs in the browser on synthetic data; connects to nothing.",
    technologies: ["TypeScript", "React", "SVG"],
    topics,
    testing,
  };
}

function planned(
  id: string,
  slug: string,
  title: string,
  module: AsgardExperiment["module"],
  objective: string,
  technologies: string[],
  topics: string[],
): AsgardExperiment {
  return {
    id,
    slug,
    title,
    module,
    kind: "experiment",
    status: "planned",
    source: { kind: "planned", label: "Planned" },
    description: objective,
    objective,
    technologies,
    topics,
    review: PLANNED_REVIEW,
  };
}
