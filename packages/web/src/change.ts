/**
 * Asks the server to change something, from a page. Never throws. `offline`: no answer came back. `blocked`: something in
 * front of the site refused it, so asking the same again won't help.
 */
import type { Reason } from "./server/api";

export type Changed<Result> = ({ ok: true } & Result) | { ok: false; why: Reason | "offline" | "blocked" };

/** In bytes. A browser refuses to send more than 64 kB for a page that may close meanwhile. */
const small = 60_000;

export async function change<Result = object>(method: "POST" | "PUT" | "DELETE", path: string, input?: unknown): Promise<Changed<Result>> {
  const body = input === undefined ? undefined : JSON.stringify(input);
  try {
    const response = await fetch(path, {
      method,
      body,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      keepalive: !body || new Blob([body]).size < small,
      signal: AbortSignal.timeout(30_000),
    });
    const answer = (await response.json().catch(() => undefined)) as Changed<Result> | undefined;
    if (typeof answer?.ok === "boolean") return answer;
    // nginx and Cloudflare answer with a page of their own, when the site is down or when they don't let this through.
    if (response.status === 413) return { ok: false, why: "too-long" };
    const refused = response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429;
    return { ok: false, why: refused ? "blocked" : "offline" };
  } catch {
    return { ok: false, why: "offline" };
  }
}
