export type SaveStateKind = "saved" | "saving" | "unsaved" | "problem";

export const SAVED_QUIET_MS = 10_000;

/**
 * How long to wait before reading a state out, or null to stay quiet. "Saved" is read at most once
 * in ten seconds: a later one waits, and is dropped if the state changes first. "Unsaved" is only read when
 * only a button saves: elsewhere it saves by itself in a moment.
 */
export function announceDelay(state: SaveStateKind, now: number, lastSaved: number | null, byButton = false): number | null {
  if (state === "problem" || (state === "unsaved" && byButton)) return 0;
  if (state !== "saved") return null;
  return lastSaved === null ? 0 : Math.max(0, lastSaved + SAVED_QUIET_MS - now);
}
