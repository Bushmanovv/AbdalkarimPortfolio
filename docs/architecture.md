# KARIM.OS architecture

How the desktop works, for anyone reading or changing the code. Content
editing is covered in the [README](../README.md); the page-based classic site
is covered in [classic-site.md](classic-site.md).

## Principles

- **One source of content.** Everything visible comes from `src/data/`. The
  desktop apps, the classic pages, the terminal and the virtual file system
  all read the same objects.
- **The core has no React.** `src/os/` is plain TypeScript (reducers,
  parsers, validators), so it is unit-tested with `node --test` and has no DOM.
- **Static and offline.** The site is a static export. Nothing is fetched at
  runtime, and the terminal never executes code.
- **Links still work.** Every section has a real URL. A desktop icon is a link
  to its standalone page, which is what you get without JavaScript.

## Desktop shell

| Piece | File |
|---|---|
| App registry: ids, titles, sizes, desktop columns, search | `src/os/apps.ts` |
| Window manager (pure reducer): open, focus, move, resize, snap, minimise, workspaces | `src/os/window-manager.ts` |
| React binding, launching, saving | `src/components/os/DesktopProvider.tsx` |
| Window frame, drag/resize, links inside apps open apps | `src/components/os/Window.tsx` |
| Lazy app loading | `src/components/os/app-components.tsx` |

Apps are split into their own chunks and loaded on first open, or at idle
time. Welcome is the exception: it is in the first paint, and it is where the
boot animation lands (`data-boot-target` hooks).

On screens narrower than 768px, every window is shown full screen. Each window
keeps its floating size, so widening the screen brings the real layout back.

## Persistence

`src/os/persistence.ts` and `src/os/desktop-state.ts`.

| Key in localStorage | Holds |
|---|---|
| `karimos.desktop` | Windows (app, rect, mode, stacking, workspace, argument), focus, workspace, app layout revisions |
| `karimos.fs` | The visitor's own files and edits |
| `karimos.shell` | Terminal history (last 100 lines; lines that look like secrets are never stored) |
| `karimos.prefs` | Small preferences |

How records are handled:
- Every record is a versioned envelope, and records are migrated forward step by step.
- Anything corrupt, from a newer version or unusable is dropped, never shown broken.
- Restoring re-validates every window against the app registry and the current viewport.

Apps can carry a layout revision (`layout` in `apps.ts`): windows saved under
an older revision reopen at the new default size.

Reset with `?reset` on any URL, or `reset files|desktop|history|all` in the
terminal. If storage is blocked, everything still works for the visit.

## Virtual file system and terminal

- `src/os/vfs.ts` builds `/home/karim` from the portfolio data, plus the
  visitor's files on top. Portfolio files can be edited, but can't be removed
  or moved. Visitor files never hide portfolio updates, and a clash renames
  the visitor's file to `name.local.ext`.
- `src/os/shell.ts` tokenises and parses input into data. The syntax:
  - chaining: `;` `&&` `||`;
  - pipes, and redirects with `>` and `>>`;
  - exit statuses and `$?`.
- Only commands in the built-in table can run. There is no `eval`, no
  `Function`, no network and no host access. Limits:
  - 32 commands per line;
  - 256 KB through a pipe;
  - a size cap on the file system.

## Content apps

`src/components/os/ui.ts` holds the shared content patterns: the type scale
(eyebrow, display, title, heading, lead, body, muted), primary, secondary and
quiet links, and the staggered entrance (`.os-rise` in `globals.css`, switched
off under reduced motion). New app designs should use these rather than add
new ones.

- **Welcome:** `apps/Welcome.tsx`, a centred identity screen in the
  Terminal's monospace: the crane logo, `~ $ whoami`, name, title, two
  actions, footer. Words in `profile.welcome`. The logo is `CraneLogo.tsx`
  over one file, `public/brand/orizuru-crane.svg` (used as a mask, so it
  takes the theme green); replacing that file replaces the logo. The opening
  sequence (`os/welcome-intro.ts`) plays once per browser session
  (`sessionStorage` `karimos.welcome-intro`); under the boot cinematic only
  the crane materialises, since the boot reassembles the text itself.
- **Projects Explorer:** `apps/projects/ProjectsApp.tsx`, with the model in
  `src/os/project-explorer.ts`.
  - The sidebar lists collections, discipline and status filters and
    `projects --stats`. Every count is computed from `data/projects.ts`.
  - Collections: *Selected Work* = `featured`. *Labs* = coursework (an
    `academic` domain) or work with a stated `role`. *Experiments* = the
    rest. A project's `collection` field overrides the rule.
  - Disciplines group the data's domains. The first domain is the primary
    discipline and sets the card colour: software and networking cyan,
    systems green, hardware and embedded yellow, AI purple. Networking and
    Systems count 0 until a project uses the `networking` / `systems` domain.
  - Search and filters combine: collection, then any discipline, then any
    status, then every search word. Sort by recent, name or status; grid or
    list view.
  - The query, sort and view are kept for the session
    (`explorer-store.ts`). The visible order is published there too, for
    Previous / Next.
  - Layout follows the window's width: below 42rem the sidebar folds into a
    Filters panel, and the grid uses 1 to 4 columns.
  - Covers (`ProjectCover.tsx`) use `cover` when the project has one.
    Otherwise they draw the project's own main chain (from its diagram) or a
    terminal listing of its stack. Adding a real cover is a data change only.
- **Project windows:** `apps/projects/ProjectWindow.tsx`. Each is a `project`
  app window, one per project (`perArg` in the registry), opened above the
  explorer.
  - `launch("projects", { arg: slug })` opens the explorer if needed and then
    the project window. That covers search, the terminal, project files and
    saved desktops.
  - The header has three areas: identity, description and metadata.
  - The tabs come from `sectionsOf` (`src/os/project-model.ts`). Overview is
    always present; every other tab only when it has data. The Problem text
    lives in Overview and Approach.
  - Sections are rendered in `project-sections.tsx`. The last tab shown is
    remembered per project.
  - Diagrams (`ArchitectureDiagram.tsx`) are SVG drawn from `diagram` or
    `architecture`.
    - Selection is controlled by the parent: the selected node glows, its
      connections light up and the component inspector shows its role, tech,
      inputs and outputs, configuration (`config`) and details.
    - The overview's compact view collapses each group into one node
      (`collapseGroups`).
    - A connection marked `review` is left out of the public view
      (`publicDiagram`).
  - Unconfirmed metrics (`review`) are shown only in review mode
    (`metricsFor`). The classic pages and the terminal's project files follow
    the same rule.
  - Media opens in `MediaViewer.tsx`, a modal that owns the keyboard while it
    is open. Its state is in `src/os/media-viewer.ts`. Videos never autoplay.
  - Demonstrations (`Demos.tsx`, plus a row under Resources): a terminal demo
    types its command into a new Terminal window through `src/os/demo-bus.ts`.
    Simulations are labelled.
  - Review mode (`review.ts`) is on in `next dev` or with `?review`. It shows
    flagged content, placeholders and a per-project content audit; visitors
    never see it.

### Adding a project

1. Add an entry to `src/data/projects.ts`. Only `slug`, `title`, `category`,
   `categoryLabel`, `description`, `technologies` and `featured` are required.
   Use `name` for a product name; `shortTitle` then becomes its subtitle.
2. Put files under `public/projects/<slug>/`: `cover.webp`, plus `images/`,
   `videos/`, `diagrams/`, `documents/` and `results/`. Reference them with
   `cover: { src, alt }` and `media: [{ kind, src, alt, caption, poster }]`.
   Create folders only when real files go in them.
3. Optionally add `diagram` (with `config`, `tech` and `details` per node for
   the inspector), `specs` (`key: true` lists a spec under Key Details),
   `charts`, `demos` and `resources`. Leave out anything you cannot source;
   empty sections are hidden.
4. Open the project with `?review` to see what is still missing.
- **Experience:** `apps/experience/ExperienceApp.tsx`, a two-panel Career
  Explorer. The ordering, record count, logo placeholders, related projects
  and saved selection are in `os/experience-model.ts`; the content is in
  `data/experience.ts`. The left panel lists career history, most recent
  start first (`start` is `YYYY-MM` or `YYYY`; ties keep the data's order).
  It is a vertical tablist: ↑ ↓ Home End move through it, and the selection
  is kept in `localStorage` (`karimos.experience-selected`). The right panel
  shows the profile: identity, discipline tags, overview, responsibilities,
  technologies (`technologies`) and competencies (`competencies`), related
  projects (`projects`, slugs of published projects that open project
  windows) and verified `resources`. Empty sections are hidden. Below 46rem
  of window width it becomes master–detail with a Back button.
  - Logos: official files go in `public/experience/` (for example
    `bank-of-palestine-logo.webp`), referenced with `logo`. They are shown
    with `object-fit: contain`, in their own colours. Without a file, or if
    it fails to load, the logo shows the company's initials (a code glyph
    for freelance work).
  - `logoBackground` fills the tile with the logo's own field colour, so a
    logo made for a light page keeps its colours on the dark desktop.
  - `review` holds a note for review mode only.
- **Education:** `apps/education/EducationApp.tsx`, the academic
  motherboard. The data is in `data/education.ts`: the university,
  `academicDisciplines` (four modules with their courses, context and
  related projects; groupings, not official specialisations),
  `certifications`, `training` (ongoing training, never shown as earned)
  and `academicDocuments`. The pure model (`os/education-model.ts`) builds
  the `~/education` navigator tree (WAI-ARIA tree: ↑ ↓ ← → Home End
  Enter), parses the popup argument and holds the board geometry: a wide
  and a portrait layout with CPU, pins, modules and traces.
  - `Motherboard.tsx` draws the board in SVG. Every element is a keyboard
    button.
  - Pulse: each module has one `pulse` trace from a CPU pin to its edge. A
    22-unit light segment travels it in 1.5 s (`stroke-dashoffset` over the
    trace's own length, `--len`). The four start 2 s apart in an 8 s cycle;
    the pin lights as the pulse leaves and the module frame brightens as it
    arrives. The CPU frame breathes.
  - CSS only (`.edu-*` in `globals.css`). Paused through `data-paused` when
    the window is minimised, on another workspace or the page is hidden;
    off under reduced motion.
  - Popups: `AcademicDetail.tsx` is the hidden `academic` app, which uses
    the About Me placement and fit-to-content.
  - Assets: university and issuer logos and certificate previews go under
    `public/education/`, referenced from the data. Unset values show
    initials and "not supplied" states.
- **Skills:** `apps/skills/SkillsApp.tsx`, the engineering knowledge
  matrix. `data/skills.ts` holds one record per technology, concept, tool
  or competency (symbol, discipline and secondary disciplines, type,
  applications, related skills, courses, certifications, training, stack
  layer, featured position). The classic `skillGroups` (the /skills page
  and the terminal's `skills.md`) are derived from it by id.
  - Links to projects and roles are matched by name or alias against their
    own technology lists, plus explicit links with a reason. Evidence
    (professional, project, academic, learning) is derived from links,
    never typed in (`os/skills-model.ts`, pure).
  - Views: Knowledge Matrix (featured 6 × 4, or all; hover highlights
    related records), Package Manager (search by name, symbol, alias; filter
    by discipline, type, evidence; sortable), Skill Map (SVG focus graph,
    wide and portrait) and Stack View (six conceptual layers). All share the
    selection and filters, persisted in localStorage (`karimos.skills`,
    validated on load).
  - The Technology Inspector opens projects (`project` window), roles (the
    Experience app listens for `karimos:experience-select`) and courses,
    certifications or training (the Education popup).
  - `reviewOnly` records (unconfirmed brief items) appear only in review
    mode, dashed and flagged.
  - CSS: `.sk-*` in `globals.css`, transitions only, none under reduced
    motion.
- **Contact:** `apps/contact/ContactApp.tsx`, the connection interface:
  header, identity row around a decorative radar (`Radar.tsx`, SVG + CSS,
  the official crane stationary at its centre), four channel tiles (Email,
  LinkedIn, GitHub, Contact Card) and a footer with the location and the
  Asia/Hebron local time.
  - Pure helpers in `os/contact-model.ts`: channels and colours, the
    `mailto:` draft, the vCard 3.0 text (profile fields only, no phone),
    the clock, radar geometry and the radar-to-tile connector paths.
  - Each channel opens the hidden `channel` popup (`ChannelDetail.tsx`,
    the About Me pattern: placed beside the tile, fitted to its content,
    ephemeral, Escape closes it). Email builds a draft for the visitor's own
    mail app; nothing is sent by KARIM.OS.
  - The radar is decorative: no scanning, connectivity or presence checks.
    Animations pause when the window is minimised or the tab hidden, and
    stop under reduced motion (`.ct-*` in `globals.css`).
  - The classic `/contact` page still uses `sections/ContactSection.tsx`.
- **Planned apps** (`apps/PendingApp.tsx`): an app whose `status` is
  `planned` shows its summary, an IN PREPARATION label, `plannedNote`, and
  optional `plannedArt`. No app is planned at present; the old Home Lab cover
  (`public/apps/homelab/cover.webp`) is kept but unused.
- **ASGARD** (`apps/asgard/`, replaces Home Lab): an infrastructure
  engineering laboratory. The layers stay separate:
  - modules: `src/data/asgard-modules.ts` (ten modules: name, subtitle,
    discipline colour, topics, related portfolio projects);
  - entries: `src/data/asgard-experiments.ts`. Each entry is one of three
    classes (`entryClass` in `src/os/asgard-model.ts`): **verified** (backed
    by a portfolio project or this repository), **simulation** (the module's
    own in-browser demo) or **planned** (no date, no results). Tests enforce
    that nothing planned carries results;
  - model: `src/os/asgard-model.ts` (pure): views (`parseView`, `viewArg`;
    the window argument is `""`, `module` or `module/slug`, with the aliases
    `topology` and `journal`), counts, journal filters, the YGGDRASIL tree
    layout and orthogonal edge routing, and the `~/asgard` file tree;
  - simulations: `src/os/asgard-sim.ts` (pure, seeded, synthetic). Network
    demos use only documentation ranges (192.0.2.0/24, 198.51.100.0/24,
    203.0.113.0/24); `isDocumentationIp` is checked by the tests;
  - views: `AsgardApp.tsx` (overview, header, footer), `ModuleView.tsx`
    (rail, module page, lazy visualisations), `ExperimentViewer.tsx`,
    `Yggdrasil.tsx`, and one lazy chunk per module under `viz/`.
  - Animations run only inside the open module, pause when the window is
    minimised or the tab hidden (`.asg-paused`, `useTicker`), and stop under
    reduced motion. Nothing connects to a network or a real host.
  - Terminal: `asgard`, `asgard --help`, `asgard --modules`,
    `asgard open <module>`, `asgard topology`, `asgard journal`. The old
    `homelab` name still opens ASGARD, and saved desktops with a Home Lab
    window are migrated (`RENAMED_APPS` in `desktop-state.ts`).
- **Games:** `apps/GamesApp.tsx` launches `SnakeApp` and `MinesApp`. The game
  logic is in `src/os/games.ts`.

## Wallpaper

`src/components/os/wallpaper/AsciiScene.tsx` draws ascii.rest scenes, one per
workspace, as a grid of real ASCII characters on a canvas. It:
- renders at 12 fps;
- re-draws only the characters that changed;
- rests during boot, behind maximised windows and in hidden tabs, and under
  reduced motion.

The earlier Digital Horizon engine (`DigitalHorizon.tsx`, `src/os/horizon*.ts`)
is kept as an alternative behind the `ENGINE` switch in `Wallpaper.tsx`.

## 3D Workshop

The room is developed in a separate private repository
(`Office_Portfolio_interactive`). This repository holds only the viewer:
`src/components/workshop/engine.ts` (three.js) and `WorkshopPage.tsx`.

- `scripts/workshop/sync-assets.sh <web/build>` installs a build into the
  git-ignored `public/workshop/`, together with the three.js decoders.
- Without it, the app reports that the assets aren't installed.
- The deploy workflow refuses to publish any Workshop build, 3D model,
  compressed texture or HDR, because some of the room's models are licensed
  for private use only.

## Tests

`npm test` runs `tests/*.test.ts` with Node's built-in runner. The tests cover:
- the window manager;
- persistence and migrations;
- the shell parser and its commands;
- the file system;
- the projects gallery model and the desktop layout;
- the games.
