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

- **Welcome:** `apps/Welcome.tsx`. The portrait is its own component
  (`WelcomePortrait.tsx`), so the planned interactive ASCII face can replace it
  in one place.
- **Projects:** `apps/projects/`, with the model in `src/os/project-gallery.ts`.
  - *Selected work* = projects with `featured: true`; *Labs and experiments* =
    the rest.
  - The filters (Software, Hardware, AI & ML) map onto the data's domains. An
    empty filter is not shown.
  - The open project is the window's launch argument, so `/projects/<slug>`,
    the terminal and saved desktops all lead to it.
  - Covers use a project's own image when one exists. Otherwise they draw the
    project's system path from `architecture.nodes`.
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
