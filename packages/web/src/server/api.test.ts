import { expect, test, vi } from "vitest";
import { limits } from "../limits";
import { answer } from "./api";

vi.mock("./settings", () => ({ settings: () => ({ SITE_ADDRESS: "http://site.test" }) }));
vi.mock("./member", () => ({ currentMember: async () => ({ id: "ana", name: "Ana", image: null, role: "mentor", isAdmin: false }) }));

test("what no form can send is too long, and is never worked on", async () => {
  const work = vi.fn(async () => ({ ok: true }) as const);
  const send = async (letters: number) => {
    const body = JSON.stringify("a".repeat(letters - 2));
    const response = await answer(new Request("http://site.test/api/x", { method: "PUT", body, headers: { origin: "http://site.test" } }), work);
    return [response.status, await response.json()];
  };
  expect(await send(600_001)).toEqual([422, { ok: false, why: "too-long" }]);
  expect(work).not.toHaveBeenCalled();
  // The longest lesson, with room for its title and the rest around it.
  expect(await send(limits.lessonBytes + 2_000)).toEqual([200, { ok: true }]);
});
