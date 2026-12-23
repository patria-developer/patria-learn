import { inspect } from "node:util";
import { DrizzleQueryError } from "drizzle-orm/errors";
import { afterEach, expect, test, vi } from "vitest";
import { register } from "./instrumentation";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

/** What Better Auth throws at a page when the database fails. */
const failed = () => new Error("Failed to get session", { cause: new DrizzleQueryError("select 1", ["a-secret"], Object.assign(new Error("not now"), { code: "57014", detail: "Key (token)=(a-secret)" })) });

test("an error that Next writes to the log itself has no values in it", () => {
  const written = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("NODE_ENV", "production");
  register();
  console.error("⨯", failed(), { digest: "1" });
  expect(inspect(failed(), { depth: 9 })).toContain("a-secret");
  const log = inspect(written.mock.calls, { depth: 9 });
  expect(log).toContain("not now");
  expect(log).toContain("digest");
  expect(log).not.toContain("a-secret");
});
