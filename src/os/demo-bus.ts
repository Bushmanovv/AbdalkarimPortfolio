/**
 * KARIM.OS — DEMONSTRATION HAND-OFF
 * =================================
 *
 * A terminal demonstration opens a new Terminal window and types one
 * command into it (e.g. `ssh neurograsp`, the simulated device console).
 * The command is handed over here rather than through the window's launch
 * argument, so it runs once and is never saved with the desktop: a reload
 * restores the Terminal, not the demonstration.
 */

let pending: { command: string; at: number } | null = null;

/** How long a queued command waits for its Terminal window to mount. */
export const PENDING_MS = 5000;

export function queueTerminalCommand(command: string, now = Date.now()): void {
  pending = { command: command.slice(0, 200), at: now };
}

/** The queued command, once; null if none or if it went stale. */
export function takeTerminalCommand(now = Date.now()): string | null {
  const p = pending;
  pending = null;
  return p && now - p.at <= PENDING_MS ? p.command : null;
}
