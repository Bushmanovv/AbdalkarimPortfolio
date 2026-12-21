import type { Project } from "@/types";

/**
 * PROJECT DATA
 * ============
 *
 * Sourcing rules used when writing this file:
 *
 *  - Repository-backed entries were written against the actual repository
 *    contents (README, file tree, GitHub description). No description here is
 *    inferred from a repository name alone.
 *  - `github` is only set when the repository is public and resolves. Three
 *    repositories referenced during the brief — Progineer_Email_Alert, Spendly
 *    and Delivery-Optimizer — are NOT public under github.com/Bushmanovv, so
 *    those entries carry no GitHub link rather than a dead one.
 *  - Entries marked `draft: true` are real projects for which no verified
 *    content was available. They are filtered out of every page. Fill in the
 *    fields and flip the flag to publish — nothing is invented on their behalf.
 */

export const projects: Project[] = [
  // ───────────────────────────────────────────────────────────── FEATURED ──
  {
    slug: "eeg-prosthetic-hand",
    cover: { src: "/projects/eeg-prosthetic-hand/cover.webp", alt: "Cover artwork: a wireframe prosthetic hand between two EEG signal traces" },
    status: "completed",
    // The project's own name (repository and overview).
    name: "NeuroGrasp",
    title: "EEG-Based Artifact Recognition & Prosthetic Hand Control",
    shortTitle: "EEG → Prosthetic Hand",
    featured: true,
    category: ["ai", "embedded", "academic"],
    categoryLabel: "AI · SIGNAL PROCESSING · EMBEDDED",
    year: "Sep 2025 – Jul 2026",
    role: "Graduation project — end-to-end system design",
    description:
      "Real-time EEG artifact classification driving a 3D-printed robotic prosthetic hand, from headset to actuation.",
    technologies: [
      "Python",
      "DTW",
      "Signal Processing",
      "scikit-learn",
      "NumPy",
      "Raspberry Pi 5",
      "ESP32",
      "Embedded Linux",
      "C++",
      "TCP/IP",
      "UART",
      "Real-Time Systems",
      "Hardware Integration",
      "PlatformIO",
      "EDF",
    ],
    metrics: [
      // NOTE: the repository README reports 91.8% macro-F1 under
      // leave-one-session-out evaluation over 1,246 gated windows. The 91.3%
      // accuracy figure below is the one supplied for this portfolio. Both can
      // hold at once (accuracy vs. macro-F1) — reconcile before publishing.
      {
        value: "91.3%",
        label: "LOSO Accuracy",
        source: "Supplied for this portfolio",
        review:
          "the repository README reports 91.8% macro-F1 (leave-one-session-out, 1,246 gated windows). Accuracy and macro-F1 are different measures; confirm which figure and metric to publish.",
      },
      { value: "19", label: "EEG Channels" },
      { value: "200 Hz", label: "Sampling Rate" },
      { value: "REAL-TIME", label: "Inference" },
    ],
    overview: [
      "NeuroGrasp is a complete brain–computer interface: a clinical 19-channel EEG headset drives a 3D-printed InMoov prosthetic hand in real time, with every layer of the stack built from scratch.",
      "Rather than attempting motor-imagery decoding — which is unreliable at consumer electrode counts — the system deliberately classifies high-signal-to-noise EEG artifacts: eye blinks and jaw muscle activity. These are voluntary, repeatable and physically accessible to users with limb difference, which makes them a dependable control channel.",
    ],
    problem: [
      "Motor-imagery BCIs generalise poorly across sessions: electrode placement shifts, impedance changes and day-to-day neural variability all degrade a model trained on yesterday's cap placement.",
      "A prosthetic control scheme has to survive that drift. It must also run on hardware a person can actually wear — not a workstation — and respond fast enough to feel like intent rather than lag.",
    ],
    solution: [
      "The system recognises five deliberate facial gestures and maps each to a hand action: single blink opens the hand, double blink pinches, a two-sided jaw clench closes the fist, and left/right jaw grinding rotates the wrist.",
      "Classification is hierarchical. A first stage separates blink events from jaw muscle activity using 93 extracted features. Blinks then go to a Dynamic Time Warping k-NN over raw waveform shape, while jaw classes are separated using Riemannian covariance geometry projected into tangent space.",
      "Gesture-to-action mappings live in a JSON file on the ESP32 and are editable from a phone over the board's own WiFi access point — no reflashing to retune the control scheme.",
    ],
    architecture: {
      caption:
        "Signal path from scalp to servo. Each hop is a separate process on separate hardware.",
      nodes: [
        { label: "EEG HEADSET", detail: "19 channels @ 200 Hz", accent: "purple" },
        { label: "PREPROCESSING", detail: "notch · band-pass · CAR", accent: "purple" },
        { label: "FEATURE EXTRACTION", detail: "93 features · activity gating", accent: "purple" },
        { label: "CLASSIFICATION", detail: "DTW-kNN + Riemannian tangent space", accent: "purple" },
        { label: "RASPBERRY PI 5", detail: "inference host · Embedded Linux", accent: "green" },
        { label: "TCP → UART", detail: "115200 baud", accent: "cyan" },
        { label: "ESP32-WROOM", detail: "servo controller · WiFi AP", accent: "yellow" },
        { label: "PROSTHETIC HAND", detail: "InMoov · 6× MG996R servos", accent: "yellow" },
      ],
    },
    // Built only from what this entry states (sections below). The one
    // inferred link — headset to laptop — is flagged for review.
    diagram: {
      caption: "Signal path from scalp to servo. Select a component for details.",
      groups: [{ id: "pi", label: "Raspberry Pi 5" }],
      nodes: [
        { id: "headset", label: "EEG headset", detail: "19 ch @ 200 Hz", kind: "hardware", at: [0, 0],
          description: "Clinical 19-channel EEG headset sampled at 200 Hz. The system classifies deliberate artifacts — eye blinks and jaw muscle activity — rather than motor imagery.",
          config: [{ label: "Channels", value: "19" }, { label: "Sampling rate", value: "200 Hz" }] },
        { id: "laptop", label: "Laptop", detail: "EDF snippets", kind: "software", at: [1, 0],
          description: "Streams 5-second EDF snippets to the Raspberry Pi over TCP.",
          config: [{ label: "Transport", value: "TCP" }, { label: "Payload", value: "5-second EDF snippets" }] },
        { id: "pre", label: "Preprocessing", detail: "notch · band-pass · CAR", kind: "stage", group: "pi", at: [2, 0],
          description: "Fixed and deterministic, so training and live inference see identical inputs: 50 Hz notch, 1–45 Hz band-pass, common-average reference, 2-second windows at 50% overlap, per-recording z-score.",
          config: [
            { label: "Notch", value: "50 Hz" },
            { label: "Band-pass", value: "1–45 Hz" },
            { label: "Reference", value: "Common average (CAR)" },
            { label: "Windows", value: "2 s, 50% overlap" },
            { label: "Rejection", value: "Above 500 µV" },
            { label: "Normalisation", value: "Per-recording z-score" },
          ],
          details: ["Drops the first 40 s of each recording to discard settling artifacts"] },
        { id: "features", label: "Feature extraction", detail: "93 features · gating", kind: "stage", group: "pi", at: [3, 0],
          description: "93 engineered features separate blink events from jaw muscle activity. Activity gating on peak-to-peak amplitude lifted F1 by 3.1 points on its own.",
          config: [{ label: "Features", value: "93" }, { label: "Gating", value: "Peak-to-peak vs. the recording's 90th percentile" }] },
        { id: "classify", label: "Classification", detail: "DTW-kNN · Riemannian", kind: "stage", group: "pi", at: [4, 0],
          description: "Hierarchical: DTW k-NN over raw blink waveforms (single vs. double blink), Riemannian covariance geometry in tangent space for the three jaw classes. Runs on the Raspberry Pi 5.",
          tech: ["DTW k-NN", "Riemannian tangent space"],
          config: [
            { label: "Gestures", value: "5" },
            { label: "Command gate", value: "3 consecutive predictions above 0.60" },
            { label: "Evaluation", value: "Leave-one-session-out" },
          ],
          details: [
            "Stage 1 — 93 features separate blinks from jaw activity",
            "Stage 2a — DTW k-NN: single vs. double blink (F1 0.83–0.84)",
            "Stage 2b — Riemannian tangent space: three jaw classes (F1 0.95–0.99)",
            "Deployed as a systemd service under Embedded Linux",
          ] },
        { id: "esp32", label: "ESP32-WROOM", detail: "servo controller · AP", kind: "hardware", at: [4, 1],
          description: "C++ firmware under PlatformIO. Drives the servos, hosts a WiFi access point and serves an offline dashboard from its LittleFS partition. Gesture mappings live in mappings.json.",
          tech: ["C++", "PlatformIO", "LittleFS"],
          config: [{ label: "Link from Pi", value: "UART, 115200 baud" }, { label: "Mappings", value: "mappings.json" }] },
        { id: "hand", label: "Prosthetic hand", detail: "InMoov · 6× MG996R", kind: "hardware", at: [3, 1],
          description: "InMoov hand geometry, 24 print-ready parts, self-printed and assembled. Six MG996R servos: five digits plus wrist rotation.",
          config: [{ label: "Servos", value: "6× MG996R (5 digits + wrist)" }, { label: "Parts", value: "24, self-printed" }] },
        { id: "phone", label: "Phone", detail: "edits mappings", kind: "user", at: [5, 1],
          description: "Gesture-to-action mappings are editable from a phone over the ESP32's own WiFi access point — no reflashing." },
      ],
      edges: [
        { from: "headset", to: "laptop", label: "EEG · EDF",
          review: "the entry says the laptop streams EDF snippets but not how the headset's recording reaches the laptop." },
        { from: "laptop", to: "pre", label: "TCP · 5-s EDF" },
        { from: "pre", to: "features" },
        { from: "features", to: "classify" },
        { from: "classify", to: "esp32", label: "UART · 115200" },
        { from: "esp32", to: "hand", label: "6 servos" },
        { from: "phone", to: "esp32", label: "WiFi AP" },
      ],
    },
    specs: [
      { group: "Signal", label: "EEG channels", value: "19", key: true },
      { group: "Signal", label: "Sampling rate", value: "200 Hz", key: true },
      { group: "Signal", label: "Filtering", value: "50 Hz notch · 1–45 Hz band-pass · CAR" },
      { group: "Signal", label: "Windows", value: "2 s, 50% overlap; reject above 500 µV" },
      { group: "Model", label: "Gestures", value: "5 (single blink, double blink, jaw clench, left / right grind)", key: true },
      { group: "Model", label: "Command gate", value: "3 consecutive predictions above 0.60" },
      { group: "Model", label: "Evaluation", value: "Leave-one-session-out, 1,246 gated windows" },
      { group: "Hardware", label: "Inference host", value: "Raspberry Pi 5, Embedded Linux, systemd service" },
      { group: "Hardware", label: "Controller", value: "ESP32-WROOM, C++ / PlatformIO" },
      { group: "Hardware", label: "Pi → ESP32 link", value: "UART, 115200 baud" },
      { group: "Hardware", label: "Actuation", value: "6× MG996R servos (5 digits + wrist)" },
      { group: "Timing", label: "Classification latency", value: "≈ 0.75 s", key: true },
      { group: "Timing", label: "Stimulus to movement", value: "≈ 5.6 s", key: true },
    ],
    demos: [
      {
        id: "neurograsp-console",
        label: "Device console",
        kind: "terminal",
        command: "ssh neurograsp",
        simulated: true,
        description:
          "A browser simulation of the device console: run a gesture through the pipeline, list the gestures, the preprocessing chain and the channel montage. Simulated signals — it does not connect to the real Raspberry Pi or hand.",
      },
    ],
    sections: [
      {
        title: "SIGNAL PIPELINE",
        body: [
          "Preprocessing is fixed and deterministic so that training and live inference see identical inputs.",
        ],
        points: [
          "Drop the first 40 s of each recording to discard settling artifacts",
          "50 Hz notch filter for mains interference, then a 1–45 Hz band-pass",
          "Common-average reference across all 19 channels",
          "2-second windows at 50% overlap; reject any window exceeding 500 µV",
          "Per-recording z-score normalisation — discards absolute amplitude so the model learns gesture shape, not electrode gain",
          "Activity gating on peak-to-peak amplitude relative to each recording's 90th percentile, which lifted F1 by 3.1 points on its own",
        ],
      },
      {
        title: "CLASSIFICATION",
        body: [
          "A single flat classifier performed poorly because blinks and jaw activity have fundamentally different signal structure. Splitting the problem let each stage use the representation that actually suits it.",
        ],
        points: [
          "Stage 1 — 93 engineered features separate blink events from jaw muscle activity",
          "Stage 2a — Dynamic Time Warping k-NN over raw blink waveforms distinguishes single from double blinks (F1 0.83–0.84)",
          "Stage 2b — Riemannian covariance geometry in tangent space separates the three jaw classes (F1 0.95–0.99)",
          "Evaluation is leave-one-session-out, so no test window shares a recording session with training data",
        ],
      },
      {
        title: "EMBEDDED DEPLOYMENT",
        body: [
          "The classifier runs on a Raspberry Pi 5 under Embedded Linux. Deployment is a single install script that provisions the virtual environment, configures the UART peripheral and registers a systemd boot service, so the unit comes up ready after a power cycle with no keyboard attached.",
        ],
        points: [
          "Laptop → Pi transport streams 5-second EDF snippets over TCP",
          "Pi → ESP32 over UART at 115200 baud",
          "ESP32 firmware written in C++ under PlatformIO",
          "Offline web dashboard served from the ESP32's LittleFS partition",
        ],
      },
      {
        title: "PROSTHETIC CONTROL",
        points: [
          "InMoov hand geometry — 24 print-ready parts, self-printed and assembled",
          "Six MG996R servos: five digits plus wrist rotation",
          "A command only fires after three consecutive predictions above 0.60 confidence, which suppresses involuntary blinks",
          "Gesture mappings stored in `mappings.json` and editable over the ESP32's WiFi access point",
        ],
      },
    ],
    challenges: [
      "Session-to-session drift was the dominant failure mode. Per-recording z-scoring and leave-one-session-out evaluation were both adopted specifically to stop the model memorising a single cap placement.",
      "Involuntary blinks would otherwise fire commands constantly. The three-consecutive-prediction confidence gate trades a little latency for a control scheme that does not misfire while the user is simply looking around.",
      "Synthetic data augmentation was tried and measurably hurt performance — roughly 1.1 points — so it was cut rather than kept for appearances.",
      "Training data comes from a single subject across three sessions. This is the honest limit of the current result and the first thing further work should address.",
    ],
    results: [
      "Leave-one-session-out evaluation over 1,246 gated windows",
      "Classification latency around 0.75 s",
      "End-to-end stimulus-to-movement latency around 5.6 s",
      "Full system runs untethered on the Pi + ESP32 pair after boot",
    ],
    github: "https://github.com/Bushmanovv/neurograsp",
    // The repo's docs/ tree lists `ENCS5300-Final-Report.pdf`, but the blob and
    // raw URLs both return 404 in a real browser — possibly an LFS pointer
    // without LFS storage. Left empty so no broken link ships; restore the URL
    // here once the file resolves and the "FULL REPORT" button returns.
    report: "",
  },

  {
    slug: "ai-clinic-secretary",
    cover: { src: "/projects/ai-clinic-secretary/cover.webp", alt: "Cover artwork: clinic scheduling windows, a patient card and a database, drawn as line art" },
    status: "completed",
    title: "AI Clinic Secretary — Arabic Medical Assistant",
    shortTitle: "AI Clinic Secretary",
    featured: true,
    category: ["ai", "software"],
    categoryLabel: "GENERATIVE AI · BACKEND · RAG",
    year: "Aug – Nov 2025",
    role: "Backend & AI engineering",
    description:
      "Arabic-language clinic assistant using retrieval-augmented generation over clinic policies and operational information.",
    technologies: [
      "Python",
      "FastAPI",
      "LangChain",
      "OpenAI API",
      "PostgreSQL",
      "Docker",
      "RAG",
      "Vector Search",
    ],
    overview: [
      "A conversational assistant that handles the front-desk workload of a clinic in Arabic: answering questions about policies, services and operating information, and scheduling appointments against the clinic's own database.",
      "The retrieval layer grounds every answer in the clinic's actual documentation rather than the model's general knowledge, which is what makes the output safe to put in front of patients.",
    ],
    problem: [
      "Clinic reception time is dominated by repetitive questions — opening hours, what a service costs, whether a doctor is in, how to prepare for a procedure — all of which are already documented somewhere.",
      "A general-purpose model answering those questions unaided will confidently invent clinic policy. For a medical setting that is unacceptable, and the constraint drove the whole architecture.",
    ],
    solution: [
      "Clinic policies and operational documents are embedded into a vector store. At query time the assistant retrieves the relevant passages and conditions its answer on them, so responses trace back to real source material.",
      "Appointment handling is deliberately not left to the language model. Scheduling operations run against PostgreSQL through explicit backend endpoints — the model decides intent, the database remains the authority on state.",
      "Services are containerised with Docker so the API, database and retrieval layer come up as one reproducible stack.",
    ],
    architecture: {
      caption:
        "Retrieval grounds the conversation; the database, not the model, owns appointment state.",
      nodes: [
        { label: "PATIENT", detail: "Arabic conversation", accent: "neutral" },
        { label: "FastAPI BACKEND", detail: "request orchestration", accent: "cyan" },
        {
          label: "LLM + RAG",
          detail: "LangChain · OpenAI API",
          accent: "purple",
          branches: ["VECTOR KNOWLEDGE BASE — clinic policies & services"],
        },
        { label: "CLINIC SYSTEM", detail: "scheduling logic", accent: "cyan" },
        { label: "PostgreSQL", detail: "appointments · records", accent: "green" },
      ],
    },
    features: [
      "Arabic conversational interface",
      "Retrieval-augmented generation over clinic documentation",
      "Clinic information and policy retrieval",
      "Appointment scheduling backed by PostgreSQL",
      "FastAPI service layer",
      "Containerised multi-service deployment",
    ],
    challenges: [
      "Arabic retrieval quality is sensitive to how documents are chunked — dialectal phrasing in a patient question often shares few exact tokens with the formal Arabic of a policy document.",
      "Keeping the model out of the write path. Letting an LLM issue database mutations directly is a correctness and safety problem, so intent detection and state change were separated.",
    ],
    // No public repository exists for this project. Add the URL here when one does.
    github: "",
    demo: "",
  },

  {
    slug: "ai-code-review-assistant",
    cover: { src: "/projects/ai-code-review-assistant/cover.webp", alt: "Cover artwork: a code editor, a branch icon, an assistant and a review checklist, drawn as line art" },
    status: "completed",
    title: "AI Code Review Assistant",
    shortTitle: "AI Code Review",
    featured: true,
    category: ["ai", "software"],
    categoryLabel: "LLM · SOFTWARE ENGINEERING",
    role: "Design & implementation",
    description:
      "Developer tool pairing deterministic static analysis with LLM reasoning to produce actionable code review.",
    technologies: [
      "Python",
      "LLMs",
      "Static Analysis",
      "Prompt Engineering",
      "REST APIs",
    ],
    overview: [
      "A tool that reviews source code for bugs, quality problems and maintainability issues, and returns findings with severity and concrete recommendations rather than generic advice.",
      "The central engineering idea is that neither static analysis nor an LLM is sufficient alone. Static analysis is precise but cannot reason about intent; an LLM reasons about intent but hallucinates issues that do not exist. Running them in sequence lets each cover the other's failure mode.",
    ],
    problem: [
      "Linters produce high-volume, low-context output — hundreds of findings with no sense of which ones matter.",
      "An LLM handed a raw file, meanwhile, will happily report bugs in code it misread. Without grounding, review output cannot be trusted enough to act on.",
    ],
    solution: [
      "Static analysis runs first and produces a deterministic set of factual observations about the code — structure, symbols, and detectable defect patterns.",
      "A context extraction step then assembles only the relevant surrounding code for each observation, so the model reasons over a focused window instead of an entire repository.",
      "The LLM stage interprets those grounded observations, discards noise, and produces a prioritised review with severity levels and specific recommendations.",
    ],
    architecture: {
      caption:
        "Deterministic analysis constrains what the model is allowed to reason about.",
      nodes: [
        { label: "SOURCE CODE", accent: "neutral" },
        { label: "STATIC ANALYSIS", detail: "deterministic findings", accent: "cyan" },
        { label: "CONTEXT EXTRACTION", detail: "focused code windows", accent: "cyan" },
        { label: "LLM REASONING", detail: "interpret · rank · explain", accent: "purple" },
        { label: "ACTIONABLE REVIEW", detail: "severity · recommendations", accent: "green" },
      ],
    },
    features: [
      "Source code ingestion and parsing",
      "Deterministic static analysis pass",
      "Issue categorisation by type",
      "Severity ranking",
      "Contextual, code-specific feedback",
      "Concrete remediation recommendations",
      "REST API surface",
    ],
    challenges: [
      "Suppressing false positives without suppressing real findings — the ranking step matters more than raw detection volume.",
      "Context window budgeting: sending too little surrounding code produces misreadings, sending too much dilutes the model's attention and costs more per review.",
    ],
    // No public repository exists for this project. Add the URL here when one does.
    github: "",
  },

  {
    slug: "5-stage-pipelined-risc",
    cover: { src: "/projects/5-stage-pipelined-risc/cover.webp", alt: "Cover artwork: a processor die with the IF, ID, EX, MEM and WB pipeline stages and clock waveforms" },
    title: "5-Stage Pipelined RISC Processor",
    shortTitle: "5-Stage RISC CPU",
    featured: true,
    status: "completed",
    statusNote:
      "RTL datapath and control path complete. A SystemVerilog verification environment is a separate, in-development effort — see the last section.",
    category: ["digital-design"],
    categoryLabel: "DIGITAL DESIGN",
    role: "RTL design — datapath, control path and ISA",
    description:
      "16-bit 5-stage pipelined RISC processor implementing a custom 21-instruction ISA with separate instruction/data memories and a complete RTL datapath and control path.",
    technologies: [
      "Verilog",
      "RTL",
      "Computer Architecture",
      "Pipelining",
      "Digital Logic",
    ],
    metrics: [
      { value: "16-BIT", label: "Architecture" },
      { value: "21", label: "Instructions" },
      { value: "5-STAGE", label: "Pipeline" },
    ],
    overview: [
      "A 16-bit RISC processor designed from the instruction set upward: the ISA, the register file, the memory organisation, the five-stage pipeline and the control logic that drives it are all specified and implemented as RTL rather than adapted from an existing core.",
      "The design follows a classic Harvard split — separate instruction and data memories — so the fetch stage and the memory stage can both access memory in the same cycle without arbitration, which is what makes a five-stage pipeline worth building at this scale.",
    ],
    problem: [
      "A single-cycle processor is simple to reason about and wastes most of its hardware most of the time: the ALU idles during fetch, the memory ports idle during execute, and the clock period is set by the slowest complete instruction path.",
      "Pipelining recovers that throughput, but it introduces the problems the rest of the design exists to answer — an instruction now reads registers that the instruction ahead of it has not written yet, and a taken branch is only discovered after the instructions behind it have already been fetched.",
    ],
    solution: [
      "The datapath is split into five stages separated by pipeline registers, so five instructions are in flight at once and the clock period is set by the slowest single stage rather than the slowest whole instruction.",
      "The instruction set is deliberately small and regular — 21 instructions across four formats — because a regular encoding means the control path can decode fields positionally instead of special-casing each opcode.",
      "R0 is hardwired to zero, which is what lets a single ISA express register-to-register moves, comparisons against zero and no-ops without spending encoding space on dedicated instructions for them.",
    ],
    architecture: {
      caption:
        "The five-stage pipeline. Each boundary is a pipeline register carrying both data and the control bits the later stages still need.",
      nodes: [
        {
          label: "IF — INSTRUCTION FETCH",
          detail: "16-bit PC · instruction memory",
          accent: "yellow",
        },
        {
          label: "ID — INSTRUCTION DECODE",
          detail: "register file read · control generation",
          accent: "yellow",
          branches: ["8 × 16-bit general-purpose registers — R0 hardwired to zero"],
        },
        {
          label: "EX — EXECUTE",
          detail: "ALU · branch resolution · address calculation",
          accent: "yellow",
        },
        {
          label: "MEM — MEMORY ACCESS",
          detail: "data memory · byte-addressable · little-endian",
          accent: "yellow",
        },
        {
          label: "WB — WRITE BACK",
          detail: "register file write",
          accent: "green",
        },
      ],
    },
    sections: [
      {
        title: "INSTRUCTION SET",
        body: [
          "21 instructions across four formats. The formats exist to keep decoding positional: an opcode field always sits in the same place, and the fields after it are laid out so that register specifiers land in the same bit positions wherever they appear.",
        ],
        points: [
          "R-type — register-to-register arithmetic and logical operations",
          "I-type — immediate operands, loads and stores",
          "J-type — unconditional jumps, CALL and RET",
          "S-type — store-class encoding",
          "Arithmetic and logical operations across the register file",
          "Load and store against byte-addressable data memory",
          "Conditional branches resolved in the execute stage",
          "JMP for unconditional control transfer",
          "CALL and RET for subroutine linkage",
        ],
      },
      {
        title: "ARCHITECTURAL STATE",
        points: [
          "16-bit architecture — data path, registers and program counter",
          "8 × 16-bit general-purpose registers",
          "R0 hardwired to zero, so writes to it are discarded and reads always return 0",
          "16-bit program counter",
          "Separate instruction and data memories (Harvard organisation)",
          "Byte-addressable memory",
          "Little-endian byte ordering",
        ],
      },
      {
        title: "DATAPATH",
        body: [
          "The datapath is the set of components an instruction physically flows through, and the pipeline registers between stages are what make that flow concurrent rather than sequential.",
        ],
        points: [
          "Program counter with sequential increment and branch/jump override",
          "Instruction memory read in the fetch stage",
          "Register file with two read ports and one write port",
          "Sign/zero extension for immediate operands",
          "ALU performing the arithmetic, logical and comparison operations the ISA defines",
          "Data memory port in the memory stage",
          "Write-back multiplexer selecting between ALU result and loaded data",
          "IF/ID, ID/EX, EX/MEM and MEM/WB pipeline registers carrying data and control forward",
        ],
      },
      {
        title: "CONTROL PATH",
        body: [
          "Control is generated once, in decode, and then travels down the pipeline alongside the data it applies to. A stage never re-decodes an instruction — it consumes the control bits handed to it by the register behind it.",
        ],
        points: [
          "Opcode decoding into stage-by-stage control signals",
          "ALU operation selection per instruction format",
          "Register-write enable, gated so R0 is never written",
          "Memory read/write enables for the load and store paths",
          "Branch and jump control driving the PC source multiplexer",
          "CALL/RET link-register handling",
          "Control signals pipelined forward so each stage acts on its own instruction",
        ],
      },
      {
        title: "RTL IMPLEMENTATION",
        points: [
          "Written in Verilog as synthesisable RTL",
          "Modular hierarchy — each pipeline stage, the register file, the ALU and the memories are separate modules",
          "Structural top level wiring stages through explicit pipeline registers",
          "Synchronous design driven by a single clock with a defined reset",
        ],
      },
      {
        title: "SIMULATION",
        body: [
          "Verification at this stage is directed simulation: hand-written assembly programs are assembled into the instruction memory image, run, and the architectural state is checked against what the program should produce.",
        ],
        points: [
          "Directed test programs exercising each instruction format",
          "Waveform inspection of the pipeline registers stage by stage",
          "Register-file and data-memory state checked against expected results",
          "Control-transfer sequences — branch, JMP, CALL and RET — verified by execution trace",
        ],
      },
      {
        title: "TOOLS",
        points: [
          "Verilog RTL",
          "ModelSim / Questa for simulation and waveform analysis",
          "Assembly test programs authored by hand",
        ],
      },
      {
        title: "VERIFICATION UPGRADE",
        status: "in-development",
        body: [
          "The processor is verified today by directed simulation, which proves the design does what the test programs ask of it — but not that it holds up under stimulus nobody thought to write. Closing that gap is a separate piece of work, and none of it is implemented yet.",
        ],
        points: [
          "Planned — a SystemVerilog verification environment around the existing RTL",
          "Planned — constrained-random instruction sequence generation",
          "Planned — SystemVerilog Assertions on the pipeline control and hazard paths",
          "Planned — functional coverage over opcodes, formats and operand combinations",
          "Planned — a scoreboard comparing architectural state against a reference model",
          "Planned — an instruction-set reference model to check execution against",
          "Planned — automated regression running the full test suite",
          "Planned — directed hazard verification: RAW dependencies, load-use, and control hazards around taken branches",
        ],
      },
    ],
    // No public repository exists for this project under github.com/Bushmanovv.
    // Add the URL here when one does — an empty string ships no link at all,
    // which is the file's rule rather than a dead one.
    github: "",
  },

  {
    slug: "apb-uvm-verification",
    cover: { src: "/projects/apb-uvm-verification/cover.webp", alt: "Cover artwork: a chip with waveforms and a check mark, linked to source files, logic gates, an eye diagram and a block diagram" },
    title: "APB Peripheral Subsystem — UVM Verification",
    shortTitle: "APB UVM Verification",
    featured: true,
    status: "in-development",
    statusNote:
      "Environment under construction. Everything below describes the target architecture and test plan — no results are claimed yet.",
    category: ["verification", "digital-design"],
    categoryLabel: "DIGITAL VERIFICATION · DIGITAL DESIGN",
    role: "Verification engineer",
    description:
      "Reusable SystemVerilog/UVM verification environment for an APB-based peripheral subsystem, targeting protocol compliance, register behavior, corner cases and coverage closure.",
    technologies: [
      "SystemVerilog",
      "UVM",
      "APB",
      "SVA",
      "Constrained Random",
      "Functional Coverage",
      "Questa/ModelSim",
    ],
    overview: [
      "A verification environment for a peripheral subsystem sitting behind an AMBA APB bus — GPIO, timer and UART blocks addressed through a shared bus interface.",
      "The goal is a reusable UVM environment rather than a directed testbench: an agent that understands the APB protocol, sequences that describe intent instead of waveforms, and a scoreboard that decides pass or fail independently of the stimulus that produced it. The same agent should verify the next APB peripheral without being rewritten.",
      "This project is in development. The sections below are the target architecture and test plan, not a report of completed work — nothing here claims a result that has not been measured.",
    ],
    problem: [
      "A bus-connected peripheral fails in ways directed tests rarely reach: a transfer that arrives one cycle after reset deasserts, an access to an address no peripheral decodes, a wait state inserted at the moment the master expected completion.",
      "Writing a directed test per case does not scale, and it only ever proves the cases somebody imagined. Constrained-random stimulus with functional coverage inverts that — the environment generates the space, and coverage reports which parts of it were actually reached.",
    ],
    solution: [
      "Stimulus, checking and coverage are separated. Sequences decide what to drive, the driver turns transactions into APB pin activity, the monitor reconstructs transactions from the bus without cooperating with the driver, and the scoreboard compares what came back against a predictor.",
      "Protocol rules that must hold on every cycle — the setup-to-access phase transition, PSEL/PENABLE ordering, address and control stability — belong in assertions rather than in the scoreboard, so a violation is reported at the cycle it occurs.",
      "Coverage is defined as a cross rather than a list, so the environment reports which combinations of operation, peripheral, address validity, wait states and reset state have genuinely been exercised.",
    ],
    architecture: {
      caption:
        "Target UVM environment. The monitor observes the bus independently of the driver, so the scoreboard is never checking the stimulus against itself.",
      nodes: [
        { label: "TEST", detail: "test library · configuration", accent: "green" },
        { label: "SEQUENCES", detail: "read · write · back-to-back · randomised", accent: "green" },
        { label: "SEQUENCER", detail: "arbitrates sequence items", accent: "green" },
        { label: "DRIVER", detail: "transaction → APB pin activity", accent: "green" },
        { label: "APB INTERFACE", detail: "clocking block · modports", accent: "cyan" },
        {
          label: "DUT",
          detail: "APB peripheral subsystem",
          accent: "yellow",
          branches: ["GPIO", "TIMER", "UART"],
        },
        { label: "MONITOR", detail: "reconstructs transactions from the bus", accent: "green" },
        {
          label: "SCOREBOARD + COVERAGE",
          detail: "predictor comparison · functional coverage",
          accent: "green",
          branches: [
            "SCOREBOARD — compares observed against predicted",
            "COVERAGE — functional coverage collection",
          ],
        },
      ],
    },
    sections: [
      {
        title: "TARGET DUT",
        body: [
          "Three memory-mapped peripherals behind a single APB bus. Each occupies its own address range, and the subsystem decodes the incoming address to select one of them.",
        ],
        points: [
          "APB bus interface as the single access path to all three peripherals",
          "GPIO — memory-mapped pin direction, output and input registers",
          "TIMER — counter with configuration and status registers",
          "UART — configuration and data registers",
          "Address decoding routing each transfer to exactly one peripheral",
        ],
      },
      {
        title: "PLANNED VERIFICATION COMPONENTS",
        status: "in-development",
        points: [
          "Planned — transaction / sequence item describing one APB transfer",
          "Planned — sequence library built on that item",
          "Planned — sequencer arbitrating between sequences",
          "Planned — driver translating transactions into bus activity",
          "Planned — monitor reconstructing transactions from the interface",
          "Planned — agent packaging driver, sequencer and monitor",
          "Planned — environment instantiating the agent, scoreboard and coverage",
          "Planned — scoreboard comparing observed results against predictions",
          "Planned — predictor / reference model of the register map",
          "Planned — functional coverage model",
          "Planned — SystemVerilog Assertions on the protocol",
          "Planned — test library layered over the environment",
        ],
      },
      {
        title: "PLANNED TEST PLAN",
        status: "in-development",
        body: [
          "The test list below is the plan the environment is being built against. None of these are passing yet, because the environment that would run them is still being written.",
        ],
        points: [
          "APB read transfer",
          "APB write transfer",
          "Back-to-back transfers with no idle cycle between them",
          "Randomised addresses across the decoded map",
          "Randomised data patterns",
          "Valid and invalid address accesses",
          "Wait states inserted by the peripheral",
          "Reset behaviour from idle",
          "Reset asserted during an in-flight transfer",
          "Peripheral address decoding — each range selects the right block",
          "GPIO register accesses",
          "Timer configuration and count behaviour",
          "UART register behaviour",
          "Register reset values",
          "Protocol and address corner cases",
        ],
      },
      {
        title: "PLANNED ASSERTIONS",
        status: "in-development",
        points: [
          "Planned — setup phase and access phase occur in the correct order",
          "Planned — PSEL and PENABLE hold their required relationship across a transfer",
          "Planned — address and control signals stay stable for the duration of a transfer",
          "Planned — every transfer completes according to the protocol",
          "Planned — wait-state behaviour holds the transfer without corrupting it",
        ],
      },
      {
        title: "PLANNED FUNCTIONAL COVERAGE",
        status: "in-development",
        body: [
          "Coverage is specified as a cross, not a checklist — the question is which combinations were exercised, not which individual features were touched at least once.",
        ],
        points: [
          "Operation — READ / WRITE",
          "Peripheral — GPIO / TIMER / UART",
          "Address validity — VALID / INVALID",
          "Wait states — present / absent",
          "Reset state — in reset / out of reset",
          "Crossed together, so the report shows which combinations remain unhit",
        ],
      },
      {
        title: "PLANNED REGRESSION",
        status: "in-development",
        points: [
          "Planned — scripted regression running the full test list",
          "Planned — seed sweeping across constrained-random tests",
          "Planned — merged coverage reporting across the regression",
          "Planned — pass/fail summary per run",
        ],
      },
      {
        title: "BUGS FOUND",
        status: "in-development",
        body: [
          "Nothing to report yet. This section stays empty until the environment runs and finds something — a bug list is a result, and results are not written in advance.",
        ],
      },
      {
        title: "TOOLS",
        points: [
          "SystemVerilog / UVM",
          "Questa / ModelSim for simulation and coverage",
          "SystemVerilog Assertions for protocol checking",
        ],
      },
    ],
    // No public repository yet. Add the URL here when the environment is pushed.
    github: "",
  },

  {
    slug: "riscv-mini-soc",
    cover: { src: "/projects/riscv-mini-soc/cover.webp", alt: "Cover artwork: a system-on-chip with a core and an accelerator, linked to source, memory, storage, a display and peripherals" },
    title: "RISC-V Mini-SoC with Hardware Accelerator",
    shortTitle: "RISC-V Mini-SoC",
    featured: true,
    status: "in-development",
    statusNote:
      "In development. The CPU is an existing open RISC-V core — the work here is integration, the accelerator and system-level verification.",
    category: ["digital-design", "verification", "embedded"],
    categoryLabel: "DIGITAL DESIGN · VERIFICATION · EMBEDDED",
    role: "SoC integration, accelerator RTL and system verification",
    description:
      "RISC-V-based Mini-SoC integrating memory-mapped peripherals and a custom INT8 matrix-multiplication accelerator, with RTL design and system-level verification.",
    technologies: [
      "SystemVerilog",
      "RISC-V",
      "RTL",
      "AXI-Lite / Wishbone",
      "UVM",
      "SVA",
      "Python",
      "FPGA",
    ],
    overview: [
      "A small system-on-chip built around an existing open-source RISC-V core: a bus interconnect, memory-mapped peripherals, an interrupt path, and a custom hardware accelerator the CPU offloads work to.",
      "The processor itself is deliberately not the project. A CPU was already designed from scratch in the 5-stage pipelined RISC processor — repeating that would not teach anything new. What this project is about is everything around the core: how a bus decodes addresses, how software talks to hardware through registers, how an accelerator signals completion, and how you verify a system rather than a block.",
      "This project is in development. What follows is the target design and verification plan.",
    ],
    problem: [
      "A CPU on its own does nothing. The engineering in a SoC is in the seams — the interconnect that routes a transfer to the right peripheral, the register map that software programs against, the interrupt that tells the CPU an operation finished, and the reset behaviour that has to hold across all of it.",
      "Those seams are also where system-level bugs live, and they are invisible to block-level verification: each peripheral can pass its own testbench while the integrated system still deadlocks, mis-decodes an address or drops an interrupt.",
    ],
    solution: [
      "The CPU reaches every peripheral through a single memory-mapped bus, so adding a peripheral means adding an address range and a decode entry rather than touching the core.",
      "The accelerator is exposed the same way anything else is — as registers. Software writes operands, writes a start bit, and either polls a status register or takes an interrupt when the result is ready. That interface is what makes it a hardware accelerator rather than a fixed-function block bolted to the datapath.",
      "Verification is planned against a Python golden model: the same random matrices go through the RTL and through the model, and the two results are compared. A model that is written independently of the RTL is the only version of this check that means anything.",
    ],
    architecture: {
      caption:
        "Target SoC. One bus, one address map — every peripheral including the accelerator is reached the same way.",
      nodes: [
        { label: "RISC-V CPU", detail: "existing open core", accent: "yellow" },
        {
          label: "AXI-LITE / WISHBONE",
          detail: "interconnect · address decoding",
          accent: "cyan",
        },
        {
          label: "MEMORY-MAPPED PERIPHERALS",
          detail: "one address range each",
          accent: "yellow",
          branches: [
            "RAM — instruction and data memory",
            "UART — serial console",
            "GPIO — external pins",
            "TIMER — periodic interrupt source",
            "ACCELERATOR — 4×4 INT8 matrix multiply",
          ],
        },
        {
          label: "INTERRUPT CONTROLLER",
          detail: "timer · UART · accelerator → CPU",
          accent: "cyan",
        },
        { label: "SYSTEM VERIFICATION", detail: "UVM · SVA · Python model", accent: "green" },
      ],
    },
    sections: [
      {
        title: "SCOPE",
        body: [
          "The focus is system integration, not core design. An appropriate small RISC-V core is used as-is.",
        ],
        points: [
          "SoC integration around an existing RISC-V core",
          "Bus and interconnect design",
          "Memory-mapped peripherals",
          "Address decoding across the peripheral map",
          "Interrupt routing and handling",
          "Hardware acceleration behind a register interface",
          "System-level verification rather than block-level only",
        ],
      },
      {
        title: "PLANNED ACCELERATOR",
        status: "in-development",
        body: [
          "A 4×4 INT8 matrix multiplication unit — A × B → C — built on hardware multiply-accumulate operations. Small enough to verify exhaustively at the corners, large enough that the CPU offloading it is a real win.",
        ],
        points: [
          "Planned — 4×4 INT8 matrix multiply, A × B → C",
          "Planned — hardware multiply-accumulate datapath",
          "Planned — operand registers written by the CPU before a run",
          "Planned — configuration and START control register",
          "Planned — DONE status bit and completion interrupt",
          "Planned — result registers read back by the CPU",
        ],
      },
      {
        title: "PLANNED CPU ↔ ACCELERATOR FLOW",
        status: "in-development",
        points: [
          "CPU writes the input matrices into the accelerator's operand registers",
          "CPU writes the configuration for the operation",
          "CPU sets START",
          "Accelerator runs the multiply-accumulate sequence",
          "Accelerator asserts DONE and raises its completion interrupt",
          "CPU reads the result matrix back over the bus",
        ],
      },
      {
        title: "PLANNED ACCELERATOR VERIFICATION",
        status: "in-development",
        body: [
          "Random matrices are driven into both the RTL and an independently written Python golden model, and the outputs are compared. Agreement across a large random space is the pass criterion; a single mismatch is a bug in one of the two.",
        ],
        points: [
          "Planned — Python golden model of the matrix multiply",
          "Planned — random matrices driven into RTL and model in parallel, results compared",
          "Planned — zero-valued operands",
          "Planned — maximum and minimum INT8 values, including the asymmetric −128 bound",
          "Planned — arithmetic corner cases and accumulator saturation behaviour",
          "Planned — START / DONE handshake sequencing",
          "Planned — reset during and between operations",
          "Planned — repeated back-to-back operations without reconfiguration",
        ],
      },
      {
        title: "PLANNED PERIPHERALS",
        status: "in-development",
        points: [
          "RAM — instruction and data memory",
          "UART — serial console for software running on the core",
          "GPIO — memory-mapped external pins",
          "TIMER — counter and periodic interrupt source",
          "ACCELERATOR — the matrix multiply unit, addressed like any other peripheral",
        ],
      },
      {
        title: "PLANNED INTERRUPT ARCHITECTURE",
        status: "in-development",
        body: [
          "Three sources — the timer, the UART and the accelerator — funnel into an interrupt controller, which presents them to the CPU.",
        ],
        points: [
          "TIMER, UART and ACCELERATOR as interrupt sources",
          "Interrupt controller aggregating them toward the CPU",
          "Per-source masking",
          "Acknowledgement and clearing",
        ],
      },
      {
        title: "PLANNED SYSTEM VERIFICATION",
        status: "in-development",
        points: [
          "Planned — address decoding across the full peripheral map",
          "Planned — CPU-to-peripheral communication over the bus",
          "Planned — each interrupt source individually",
          "Planned — simultaneous interrupts from multiple sources",
          "Planned — interrupt masking",
          "Planned — interrupt acknowledgement and clearing",
          "Planned — timer interrupt timing",
          "Planned — accelerator completion interrupt",
          "Planned — system reset behaviour",
          "Planned — accesses to illegal and undecoded addresses",
          "Planned — simultaneous activity across multiple peripherals",
        ],
      },
      {
        title: "TOOLS",
        points: [
          "SystemVerilog RTL",
          "UVM and SystemVerilog Assertions for system-level verification",
          "Python for the golden model and result comparison",
          "FPGA target for hardware bring-up",
        ],
      },
    ],
    // No public repository yet. Add the URL here when the SoC is pushed.
    github: "",
  },

  // ───────────────────────────────────────────────────────────────── LABS ──
  {
    slug: "dv-project",
    status: "completed",
    title: "SystemVerilog / UVM Verification Environment",
    shortTitle: "DV Project",
    featured: false,
    category: ["verification", "academic"],
    categoryLabel: "DIGITAL VERIFICATION",
    year: "2026",
    role: "Verification engineer — 4-person team",
    description:
      "Class-based verification environment with a structured testplan, coverage collection and Synopsys VCS regression flow.",
    technologies: [
      "SystemVerilog",
      "UVM",
      "Synopsys VCS",
      "Functional Coverage",
      "Code Coverage",
      "Assertions",
    ],
    overview: [
      "A full verification project built as a four-person team, organised the way a real DV environment is: design and verification code separated, a written testplan, scripted regressions, and merged coverage reporting.",
      "The repository is structured around `design/`, `verif/`, `testplan/`, `scripts/`, `coverage/merged_report` and `logs/`, with VCS filelists driving both the smoke test and the full run.",
    ],
    features: [
      "Separated design and verification hierarchies",
      "Written testplan tracked in the repository",
      "Synopsys VCS filelists for smoke and full regression",
      "Merged coverage reporting",
      "Scripted regression automation",
      "Logged simulation runs",
    ],
    github: "https://github.com/Bushmanovv/DV_Project",
  },

  {
    slug: "micromouse",
    status: "completed",
    title: "MicroMouse Maze Solver",
    featured: false,
    category: ["software", "embedded", "academic"],
    categoryLabel: "ALGORITHMS · ROBOTICS",
    year: "2026",
    description:
      "Browser-based MicroMouse maze-solving project built with Vite, with algorithm implementations kept alongside the visualiser.",
    technologies: ["JavaScript", "Vite", "C++", "HTML", "CSS"],
    overview: [
      "A Vite application for the classic MicroMouse problem — an autonomous mouse mapping and solving an unknown maze. The repository pairs the browser front end with a `Codes/` directory holding the algorithm implementations.",
    ],
    github: "https://github.com/Bushmanovv/MicroMouse",
    demo: "https://micro-mouse-one.vercel.app",
  },

  {
    slug: "neural-vision",
    status: "completed",
    title: "Neural Vision — Classifier Comparison Platform",
    shortTitle: "Neural Vision",
    featured: false,
    category: ["ai", "computer-vision", "software"],
    categoryLabel: "MACHINE LEARNING · COMPUTER VISION",
    year: "2025",
    description:
      "Flask image-classification platform comparing Naive Bayes, Decision Tree and MLP classifiers on a custom dataset.",
    technologies: [
      "Python",
      "Flask",
      "Scikit-learn",
      "Naive Bayes",
      "Decision Tree",
      "MLP",
    ],
    overview: [
      "A web platform that trains and compares three classical classifiers — Naive Bayes, Decision Tree and a multilayer perceptron — on a custom dataset of cats, dogs and birds.",
      "Rather than shipping a single model, the interface exposes the comparison itself: real-time predictions alongside the performance metrics of each classifier on the same input.",
    ],
    features: [
      "Custom three-class image dataset",
      "Three classifiers trained and compared side by side",
      "Real-time prediction from the web interface",
      "Per-classifier performance metrics",
      "Animated web UI",
    ],
    github: "https://github.com/Bushmanovv/Neural-Vision",
  },

  {
    slug: "topcar",
    status: "completed",
    title: "TopCar — Vehicle Management System",
    shortTitle: "TopCar",
    featured: false,
    category: ["software"],
    categoryLabel: "FULL-STACK · DATABASES",
    year: "2025",
    description:
      "Streamlit and MySQL vehicle management system covering listings, clients, bookings and sales records.",
    technologies: ["Python", "Streamlit", "MySQL", "SQL"],
    overview: [
      "A web-based vehicle management system built on Streamlit with a MySQL backend. It handles car listings with model, year, price and availability, alongside client management, booking tracking and sales records.",
    ],
    features: [
      "Vehicle listings with model, year, price and availability",
      "Client management and sales records",
      "Booking tracking",
      "Search and filtering",
      "Optional admin authentication",
    ],
    github: "https://github.com/Bushmanovv/TopCar",
  },

  {
    slug: "rescue-robot-ga",
    status: "completed",
    title: "Rescue Robot — Genetic Algorithm Path Planning",
    shortTitle: "Rescue Robot GA",
    featured: false,
    category: ["embedded", "ai", "academic"],
    categoryLabel: "REAL-TIME SYSTEMS · OPTIMISATION",
    year: "2025",
    description:
      "Real-time systems project in C applying a genetic algorithm to rescue robot planning, with a config-driven Makefile build.",
    technologies: ["C", "Genetic Algorithms", "Real-Time Systems", "Make"],
    overview: [
      "A real-time systems course project written in C, structured with separate `src/` and `config/` trees and built through a Makefile. The planning approach is genetic-algorithm based, with behaviour driven by external configuration rather than recompilation.",
    ],
    github: "https://github.com/Bushmanovv/rescue-robot-ga",
  },

  {
    slug: "hand-battle-ai",
    status: "completed",
    title: "HandBattleAI — Gesture-Controlled Rock Paper Scissors",
    shortTitle: "HandBattleAI",
    featured: false,
    category: ["computer-vision", "ai"],
    categoryLabel: "COMPUTER VISION",
    year: "2025",
    description:
      "Real-time touchless Rock-Paper-Scissors against an AI opponent, using webcam hand-gesture detection.",
    technologies: ["Python", "OpenCV", "MediaPipe", "Computer Vision"],
    overview: [
      "A real-time Rock-Paper-Scissors game played against an AI using only a hand and a webcam. Hand gestures are detected with MediaPipe and the AI responds immediately — the interaction is fully touchless.",
    ],
    github: "https://github.com/Bushmanovv/HandBattleAI",
  },

  {
    slug: "blink-judge-ai",
    status: "completed",
    title: "BlinkJudgeAI — Multi-Player Blink Detection",
    shortTitle: "BlinkJudgeAI",
    featured: false,
    category: ["computer-vision", "ai"],
    categoryLabel: "COMPUTER VISION",
    year: "2025",
    description:
      "Staring-contest referee that tracks faces and eyes to detect blinks from up to four players simultaneously.",
    technologies: ["Python", "OpenCV", "MediaPipe", "Face Tracking"],
    overview: [
      "An AI-judged staring contest: the webcam becomes the arena and real-time face and eye tracking decides the outcome. The system detects blinks from up to four players at once — the last person to blink wins.",
    ],
    github: "https://github.com/Bushmanovv/BlinkJudgeAI",
  },

  {
    slug: "draw-with-vision",
    status: "completed",
    title: "DrawWithVision — Fingertip Air Drawing",
    shortTitle: "DrawWithVision",
    featured: false,
    category: ["computer-vision", "ai"],
    categoryLabel: "COMPUTER VISION",
    year: "2025",
    description:
      "Turns a fingertip into a brush using hand tracking — draw on screen without touching anything.",
    technologies: ["Python", "OpenCV", "MediaPipe", "Hand Tracking"],
    overview: [
      "A computer vision project that tracks a hand through the webcam and turns the index fingertip into a drawing brush, letting you draw on screen with a wave of the hand.",
    ],
    github: "https://github.com/Bushmanovv/DrawWithVision",
  },

  {
    slug: "progineer-email-alert",
    cover: { src: "/projects/progineer-email-alert/cover.webp", alt: "Cover artwork: a mail server feeding an alert inbox that routes to notifications, a team and a checklist" },
    status: "completed",
    title: "Email Alert Management System",
    featured: false,
    category: ["software"],
    categoryLabel: "FULL-STACK · AUTOMATION",
    year: "Oct 2025 – Feb 2026",
    role: "Software Engineering Intern — Progineer Technologies",
    description:
      "Full-stack real-time system that ingests, parses and delegates operational email alerts.",
    technologies: [
      "Python",
      "Flask",
      "React",
      "Vite",
      "SQLite",
      "REST API",
      "WebSockets",
      "IMAP",
    ],
    overview: [
      "Built during the Progineer Technologies internship: a system that takes an unmanaged stream of operational alert emails and turns it into a tracked, assignable workflow.",
      "Alerts are ingested automatically over IMAP, parsed, normalised and deduplicated, then surfaced in a dashboard where they can be assigned and actioned. WebSocket synchronisation keeps every connected client's view live.",
    ],
    features: [
      "Automated IMAP ingestion and parsing",
      "Alert normalisation and deduplication",
      "Flask REST API over SQLite",
      "React + Vite dashboard",
      "Role-based access control",
      "Bulk actions across alert sets",
      "WebSocket live synchronisation",
    ],
    // Repository is not public under github.com/Bushmanovv — no link rather than a dead one.
    github: "",
  },

  // ─────────────────────────────────────────────── UNVERIFIED — NOT SHOWN ──
  // Real projects with no verified content available. Fill these in and set
  // `draft: false` to publish. Nothing has been invented on their behalf.
  {
    slug: "spendly",
    title: "Spendly",
    featured: false,
    draft: true,
    category: ["software"],
    categoryLabel: "SOFTWARE",
    description: "",
    technologies: [],
    github: "",
  },
  {
    slug: "delivery-optimizer",
    title: "Delivery Optimizer",
    featured: false,
    draft: true,
    category: ["software", "ai"],
    categoryLabel: "SOFTWARE · OPTIMISATION",
    description: "",
    technologies: [],
    github: "",
  },
];

/** Every project that should appear anywhere on the site. */
export const publishedProjects = projects.filter((p) => !p.draft);

export const featuredProjects = publishedProjects.filter((p) => p.featured);

export const labProjects = publishedProjects.filter((p) => !p.featured);

export function getProject(slug: string): Project | undefined {
  return publishedProjects.find((p) => p.slug === slug);
}

/**
 * Filter ids are also URL values (`?filter=`) and terminal arguments, so they
 * are stable identifiers — the labels above them were broadened, the ids were
 * not renamed. `digital-design` is the one genuinely new category.
 */
export const projectFilters = [
  { id: "all", label: "ALL" },
  { id: "ai", label: "AI / ML" },
  { id: "software", label: "SOFTWARE" },
  { id: "verification", label: "DIGITAL VERIFICATION" },
  { id: "digital-design", label: "DIGITAL DESIGN" },
  { id: "embedded", label: "EMBEDDED" },
  { id: "computer-vision", label: "COMPUTER VISION" },
  { id: "academic", label: "ACADEMIC" },
] as const;
