/**
 * `bun run test:site`: starts the whole site in a stack of its own, clicks through it, and throws the stack away.
 * With a version it tests that image. Without one it builds the folder as it is now.
 */
import { spawnSync } from "node:child_process";
import { buildFromFolder, compose, ensureSettings, root, start, testStack } from "../lib/stack";

const version = process.argv[2] ?? "test";
let status = 1;
ensureSettings(testStack);
try {
  if (version === "test") buildFromFolder(version);
  compose(testStack, version, "down", "--volumes");
  start(testStack, version);
  const env = { ...process.env, SITE: `http://${testStack.address}`, SITE_VERSION: version };
  status = spawnSync("bun", ["x", "playwright", "test", "e2e/writing.spec.ts:1047", "--project=writing", "--no-deps", "--repeat-each=60", "--workers=2"], { cwd: root, stdio: "inherit", env }).status ?? 1;
  // Up to 24.15, Node on Windows sometimes dies when it opens a connection (libuv 1.51).
  if (status !== 0 && process.platform === "win32" && String(spawnSync("node", ["-p", "process.versions.uv"]).stdout).trim() === "1.51.0")
    console.error('\nIf it says "worker process exited unexpectedly", that is a fault in this version of Node, not in the site. Node 24.16 or newer fixes it.');
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
} finally {
  // The image storage takes 10 seconds to stop by itself, and nothing here is kept.
  compose(testStack, version, "down", "--volumes", "--timeout", "1");
}
process.exit(status);
