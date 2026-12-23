/** `bun run dev`: the site with instant reload, on the database and image storage from Docker. */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { compose, devStack, ensureSettings, root } from "./lib/stack";

ensureSettings(devStack);
compose(devStack, "dev", "up", "--detach", "--no-build", "--wait", "db", "storage");

const settings = parseEnv(readFileSync(join(root, "deploy", devStack.settings), "utf8"));
const env = {
  ...process.env,
  ...settings,
  // The same two services, seen from outside Docker. The ports are in deploy/compose.dev.yml.
  DATABASE_URL: `postgres://patria:${settings.POSTGRES_PASSWORD}@127.0.0.1:4110/patria`,
  S3_ENDPOINT: "http://127.0.0.1:4120",
};
const web = (...command: string[]) => {
  const { status } = spawnSync("bun", ["run", ...command], { cwd: join(root, "packages/web"), stdio: "inherit", env });
  if (status !== 0) process.exit(status ?? 1);
};
web("ops", "migrate");
web("ops", "confirm");
web("ops", "storage");
web("dev");
