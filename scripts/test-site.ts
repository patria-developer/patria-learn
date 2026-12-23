/**
 * `bun run test:site`: starts the whole site in a stack of its own, clicks through it, and throws the stack away.
 * With a version it tests that image. Without one it builds the folder as it is now.
 */
import { spawnSync } from "node:child_process";
import { buildFromFolder, compose, ensureSettings, root, start, testStack } from "./lib/stack";

const version = process.argv[2] ?? "test";
let status = 1;
ensureSettings(testStack);
try {
  if (version === "test") buildFromFolder(version);
  compose(testStack, version, "down", "--volumes");
  start(testStack, version);
  const env = { ...process.env, SITE: `http://${testStack.address}`, SITE_VERSION: version };
  status = spawnSync("bun", ["x", "playwright", "test"], { cwd: root, stdio: "inherit", env }).status ?? 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
} finally {
  compose(testStack, version, "down", "--volumes");
}
process.exit(status);
