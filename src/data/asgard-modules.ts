/**
 * ASGARD — module definitions.
 *
 * Ten public-facing engineering modules named after Norse figures. The
 * names are aliases for areas of practice, never hostnames: nothing here
 * describes a real machine, network or service.
 *
 * Colours follow the KARIM.OS discipline palette:
 *   systems & infrastructure #39E88B · networking & security #39CDE8 ·
 *   hardware #EAC85A. (AI & ML #BF83EC has no module here.)
 *
 * Data only: no imports but types, so the shell and tests can read it.
 */
import type { AsgardModule } from "../os/asgard-model";

export const ASGARD_MODULES: readonly AsgardModule[] = [
  {
    id: "odin",
    name: "ODIN",
    subtitle: "Monitoring & Observability",
    accent: "green",
    symbol: "All-seeing eye",
    role: "Watches every layer: metrics, health and alerts.",
    summary:
      "How a system is observed: resource metrics, health checks, alert rules and the dashboards that make them readable.",
    topics: ["CPU & memory metrics", "Resource utilisation", "Health indicators", "Alert rules & thresholds", "Observability concepts", "Prometheus & Grafana (planned)"],
    projects: [{ slug: "progineer-email-alert", why: "Ingests and routes operational alerts" }],
  },
  {
    id: "thor",
    name: "THOR",
    subtitle: "Compute & Virtualization",
    accent: "yellow",
    symbol: "Hammer and lightning",
    role: "Provides compute: hosts, virtual machines and containers.",
    summary:
      "Where workloads run: physical compute, hypervisors, virtual machines, containers and how their resources are allocated.",
    topics: ["Physical compute", "Virtual machines", "Hypervisors", "Containers", "Resource allocation", "Virtual networking"],
    projects: [
      { slug: "eeg-prosthetic-hand", why: "Raspberry Pi 5 inference host under Embedded Linux" },
      { slug: "ai-clinic-secretary", why: "Services containerised with Docker" },
    ],
  },
  {
    id: "loki",
    name: "LOKI",
    subtitle: "Logging & Troubleshooting",
    accent: "green",
    symbol: "Terminal and flame",
    role: "Collects events and traces faults back to their cause.",
    summary:
      "Reading what systems say about themselves: severity levels, filtering, correlation and root-cause analysis of incidents.",
    topics: ["Log filtering", "Severity levels", "System events", "Troubleshooting case studies", "Root-cause analysis", "Centralised logging (planned)"],
    projects: [],
  },
  {
    id: "freya",
    name: "FREYA",
    subtitle: "Storage & Data Management",
    accent: "yellow",
    symbol: "Database",
    role: "Holds data: volumes, filesystems, databases and replicas.",
    summary:
      "Where data lives and how it survives: filesystems, volumes, RAID levels, replication, database storage and integrity.",
    topics: ["Filesystems", "Database infrastructure", "Storage volumes", "RAID concepts", "Data replication", "Data integrity"],
    projects: [
      { slug: "ai-clinic-secretary", why: "PostgreSQL as the authority on application state" },
      { slug: "topcar", why: "MySQL-backed records" },
      { slug: "progineer-email-alert", why: "Flask REST API over SQLite" },
    ],
  },
  {
    id: "heimdall",
    name: "HEIMDALL",
    subtitle: "Networking & Security",
    accent: "cyan",
    symbol: "Guardian shield",
    role: "Connects and guards: routing, segmentation and access lists.",
    summary:
      "How traffic moves and what is allowed to move: routing and switching, VLAN segmentation, subnetting, ACLs, firewalls and defensive security.",
    topics: ["Routing & switching", "VLANs & segmentation", "Subnetting", "Access control lists", "Firewall concepts", "Defensive security", "Network troubleshooting", "Cisco Packet Tracer labs"],
    projects: [],
  },
  {
    id: "tyr",
    name: "TYR",
    subtitle: "Identity & Access Management",
    accent: "cyan",
    symbol: "Key and Tiwaz rune",
    role: "Decides who may do what: authentication and authorisation.",
    summary:
      "Who is allowed to do what: authentication, authorisation, role-based access control and least privilege.",
    topics: ["Authentication", "Authorisation", "Role-based access control", "Least privilege", "Identity management", "Access policies"],
    projects: [],
  },
  {
    id: "hermod",
    name: "HERMOD",
    subtitle: "Automation & CI/CD",
    accent: "green",
    symbol: "Connected pipeline",
    role: "Carries changes from source to production, automatically.",
    summary:
      "Turning repeatable work into code: shell scripting, provisioning, continuous integration and delivery, and release checks.",
    topics: ["Shell scripting", "Infrastructure automation", "Continuous integration", "Continuous delivery", "Deployment workflows", "Configuration management"],
    projects: [{ slug: "eeg-prosthetic-hand", why: "Install script provisions the device and its boot service" }],
  },
  {
    id: "mimir",
    name: "MIMIR",
    subtitle: "Engineering Journal",
    accent: "green",
    symbol: "Knowledge archive",
    role: "Remembers: every experiment, decision and lesson, in order.",
    summary:
      "The written record of the laboratory: experiment notes, troubleshooting records, decisions and lessons learned, searchable by module, topic, date and status.",
    topics: ["Experiment documentation", "Technical notes", "Troubleshooting records", "Engineering decisions", "Lessons learned", "Study notes"],
    projects: [],
  },
  {
    id: "baldr",
    name: "BALDR",
    subtitle: "Backup & Disaster Recovery",
    accent: "green",
    symbol: "Recovery cycle",
    role: "Brings things back: backups, restores and recovery drills.",
    summary:
      "Planning for failure: backup strategies, recovery procedures, RPO and RTO, integrity verification and resilience testing.",
    topics: ["Backup strategies", "Recovery procedures", "Recovery Point Objective", "Recovery Time Objective", "Integrity verification", "Resilience testing"],
    projects: [],
  },
  {
    id: "yggdrasil",
    name: "YGGDRASIL",
    subtitle: "Infrastructure Topology",
    accent: "green",
    symbol: "Branching network tree",
    role: "Ties the modules together: how each layer depends on the others.",
    summary:
      "The conceptual architecture of the laboratory: how compute, storage, network, access, automation, monitoring, logging, recovery and knowledge depend on one another. A model of relationships, not a real network.",
    topics: ["Architecture relationships", "Dependencies between layers", "Signal paths"],
    projects: [],
  },
];
