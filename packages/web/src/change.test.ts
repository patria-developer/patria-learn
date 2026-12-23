import { afterEach, expect, test, vi } from "vitest";
import { change } from "./change";
import { Saver, type SaveState } from "./saving";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const page = (status: number) => new Response("<html><h1>Not from the site</h1></html>", { status, headers: { "content-type": "text/html" } });
const answering = (answer: (body: string) => Response) => vi.stubGlobal("fetch", async (_: string, init: RequestInit) => answer(String(init.body)));

// nginx and Cloudflare answer with a page of their own.
test.each([
  [413, "too-long"],
  [403, "blocked"],
  [400, "blocked"],
  [429, "offline"],
  [502, "offline"],
  [503, "offline"],
  [200, "offline"],
])("status %i without the site's answer is %s", async (status, why) => {
  answering(() => page(status));
  expect(await change("PUT", "/x", {})).toEqual({ ok: false, why });
});

test("the site's own answer is passed on, and no answer at all is offline", async () => {
  answering(() => Response.json({ ok: false, why: "changed" }, { status: 409 }));
  expect(await change("PUT", "/x", {})).toEqual({ ok: false, why: "changed" });
  vi.stubGlobal("fetch", async () => Promise.reject(new TypeError("Failed to fetch")));
  expect(await change("PUT", "/x", {})).toEqual({ ok: false, why: "offline" });
});

test("a lesson nginx finds too long is saved once it's shorter", async () => {
  vi.useFakeTimers();
  const kept: string[] = [];
  answering((body) => (body.length > 1_000_000 ? page(413) : (kept.push(JSON.parse(body).text), Response.json({ ok: true, revision: 1 }))));
  let state: SaveState = { kind: "saved" };
  const saver = new Saver<{ text: string }>({ revision: 0, itself: true, send: (value, sending) => change("PUT", "/x", { ...value, ...sending }), onState: (now) => (state = now) });
  saver.change({ text: "a".repeat(1_200_000) });
  await vi.advanceTimersByTimeAsync(1_100);
  expect(state).toEqual({ kind: "problem", why: "too-long", final: false });
  saver.change({ text: "short again" });
  await vi.advanceTimersByTimeAsync(1_100);
  expect(state).toEqual({ kind: "saved" });
  expect(kept).toEqual(["short again"]);
});
