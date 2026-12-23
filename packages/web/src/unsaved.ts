/**
 * Keeps what isn't saved yet in this browser tab as well. For a phone that drops the page, the Back button, and a session
 * that ended. A page that is saved never puts it back by itself: it asks, because the server has a version of its own.
 * The form for a new course has none, so it does. Signing out clears it.
 */
const key = (memberId: string, path: string) => `patria:${memberId}:${path}`;

type Kept<Value> = { value: Value; revision: number };

export function keepUnsaved<Value>(memberId: string, path: string, kept: Kept<Value>) {
  try {
    sessionStorage.setItem(key(memberId, path), JSON.stringify(kept));
  } catch {
    // Full, or switched off in this browser. Saving to the server goes on as always.
  }
}

export function forgetUnsaved(memberId: string, path: string) {
  try {
    sessionStorage.removeItem(key(memberId, path));
  } catch {}
}

export function findUnsaved<Value>(memberId: string, path: string): Kept<Value> | undefined {
  try {
    const kept = JSON.parse(sessionStorage.getItem(key(memberId, path)) ?? "null") as Kept<Value> | null;
    return kept && typeof kept.revision === "number" && kept.value ? kept : undefined;
  } catch {
    return undefined;
  }
}
