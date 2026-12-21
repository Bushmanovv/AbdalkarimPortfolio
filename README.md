# KARIM.OS — Abdalkarim Dwikat's portfolio

A personal portfolio built as a small desktop operating system that runs in the
browser. It boots, opens windows, and has a working terminal, a file system,
workspaces and two small games. Underneath it all is the same content as an
ordinary portfolio site: projects, experience, education and skills.

The OS is the frame. The apps inside it stay simple, readable and quick to
scan, and every page also exists as a plain URL that works without JavaScript.

**Stack:** Next.js 16 (App Router, static export) · React 19 · TypeScript ·
Tailwind CSS 4 · three.js · [ascii.rest](https://www.npmjs.com/package/ascii.rest)
(wallpaper scenes)

---

## What's inside

| | |
|---|---|
| **Desktop shell** | Boot sequence, top bar, taskbar, four workspaces (Alt+1–4), launcher (⌘K), context menus. Desktop icons sit in two fixed columns. |
| **Windows** | Drag, resize, snap, maximise and minimise. On phones every window opens full screen, with a back button. |
| **Welcome** | An identity screen: the crane logo, `whoami`, name, title and two ways in. |
| **Projects** | A Projects Explorer: collections, combinable discipline and status filters, live stats, search, sorting and grid or list view. Each project opens its own case-study window (overview dashboard, interactive architecture with a component inspector, approach, specifications, results, media, challenges, resources), built only from the data that exists. |
| **Experience** | A Career Explorer: career history on the left (keyboard-navigable, selection remembered) and the selected position's profile on the right, with related projects opening their case studies. On narrow windows it becomes master–detail. |
| **Education** | An academic motherboard: Birzeit University as the CPU powering four discipline modules (a subtle electrical pulse along the traces), a `~/education` file navigator, certifications, current training and the graduation project. |
| **Skills** | An engineering knowledge matrix: periodic-table tiles by discipline, a searchable package manager, a skill map of projects, roles and coursework, and a conceptual stack view, all from one skills record per technology. |
| **Contact** | A connection interface: a decorative radar around the crane logo and four channels (Email, LinkedIn, GitHub, Contact Card), each opening its own small window: an email draft for the visitor's mail app, profile links, and a downloadable vCard. |
| **ASGARD** | An infrastructure engineering laboratory (replaces Home Lab): ten Norse-named modules, each with a local, synthetic simulation (telemetry and alerting, a compute rack, logs with root-cause analysis, RAID, a VLAN/ACL network with packet tracing and a subnet calculator, an RBAC matrix, a CI/CD pipeline, backup recovery with RPO/RTO), the YGGDRASIL architecture tree and the MIMIR journal. Entries are marked verified, simulation or planned. `asgard --help` in the terminal. |
| **About · Resume** | The portfolio sections, rendered from `src/data/`. |
| **Files · Text Editor · Terminal** | One virtual file system shared by all three. The terminal supports pipes, `;` `&&` `\|\|`, `>` `>>`, and `grep` `wc` `head` `tail` `sort`. It never evaluates code and never touches the real machine. |
| **Games** | Snake and Mines. |
| **Wallpaper** | A different animated ASCII landscape on each workspace. It pauses behind maximised windows and in hidden tabs, and honours reduced motion. |
| **Workshop** | A 3D room that loads on demand (see below). |
| **Persistence** | Windows, workspaces, the visitor's files and terminal history survive a reload. They're stored in the visitor's own browser only. `?reset` clears everything. |

## Getting started

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # static export into out/
npm test           # node --test, no extra test runner
npm run lint
npm run typecheck
```

Node 22 or newer. The build is fully offline: fonts are self-hosted
(`src/app/fonts/`), and nothing is fetched at build time or at runtime.

## Repository layout

```
src/
  app/                  routes: / (desktop), /classic, /about, /projects/<slug>, …
  os/                   the OS core, pure TypeScript with no React: window manager,
                        virtual file system, shell, persistence, app registry,
                        projects gallery model, games
  components/
    os/                 desktop, windows, taskbar, launcher, icons, wallpaper
    os/apps/            one component per app (Welcome, Projects, Terminal, …)
    os/ui.ts            shared content patterns: type scale, links, motion
    sections/ …         components shared with the classic site
  data/                 all content: profile, projects, experience, skills, education
tests/                  unit tests for everything in src/os/
scripts/
  workshop/             sync-assets.sh: installs a local Workshop build
  avatar-personalize/   tooling for the planned interactive portrait
docs/
  architecture.md       how KARIM.OS works
  classic-site.md       the classic page-based site and its terminal panel
public/                 static files; public/workshop/ is git-ignored (see below)
assets/                 original source files (résumé, portrait); not served
```

## Editing content

All copy lives in `src/data/`. Components hold no text of their own.

| File | Contents |
|---|---|
| `profile.ts` | Name, title, Welcome text, contact details, links |
| `projects.ts` | Every project. `featured: true` puts it in *Selected work*; `draft: true` hides it everywhere; `heroImage` / `gallery` add images |
| `experience.ts` | Work history |
| `education.ts` | Degree, coursework, certifications |
| `skills.ts` | Skill groups |

The desktop, the classic site, the terminal and the virtual file system all
read these files, so a change appears everywhere at once.

## The 3D Workshop lives in a separate repository

The Workshop app shows a 3D room. Its Blender scenes, build scripts, renders
and web export are developed in their own **private** repository,
`Office_Portfolio_interactive`. They are not part of this repository.

This repository only contains the viewer (`src/components/os/apps/WorkshopApp.tsx`
and `src/components/workshop/`). To run the room locally, build it in the
Workshop repository, then copy the web build in:

```bash
scripts/workshop/sync-assets.sh /path/to/Office_Portfolio_interactive/web/build
```

That fills `public/workshop/`, which is git-ignored. Some of the room's
licensed models don't allow public redistribution, so:

- the assets are never committed here;
- the deploy workflow **fails** if `out/` contains a Workshop build or any
  `.glb`, `.gltf`, `.ktx2`, `.hdr` or `.blend` file;
- without the assets, the app shows a short "not installed" note instead of
  the room.

**Never upload a local `out/` folder by hand** after a local build: it can
contain the room's assets.

## Deployment

Pushing to `main` builds the static export and publishes it to GitHub Pages
(`.github/workflows/deploy.yml`). The base path comes from the Pages
configuration, so a custom domain needs no code change. Work in progress goes
on feature branches, which don't deploy.

## Licences

Code © Abdalkarim Dwikat. The third-party notices shipped with the site are in
[`public/THIRD_PARTY_NOTICES.txt`](public/THIRD_PARTY_NOTICES.txt) (ascii.rest,
MIT). The fonts (Geist, JetBrains Mono) are OFL 1.1; their licences are in
`src/app/fonts/`.
