/** `bun run dev`: the site with instant reload, on the database, image storage and practice sign-in from Docker. */
import { spawn, spawnSync } from "node:child_process";
import { join } from "node:path";
import { compose, devSettings, devStack, ensureSettings, root, sleepyLinux } from "./lib/stack";

ensureSettings(devStack);
compose(devStack, "dev", "up", "--detach", "--no-build", "--wait", "db", "storage", "practice");
// Something has to run in WSL, or it takes the database down with it. This waits for as long as the database runs.
const awake = sleepyLinux ? spawn("wsl", ["-e", "docker", "wait", `${devStack.project}-db-1`], { stdio: "ignore" }) : undefined;
process.on("exit", () => awake?.kill());

const env = { ...process.env, ...devSettings() };
const web = (...command: string[]) => {
  const { status } = spawnSync("bun", ["run", ...command], { cwd: join(root, "packages/web"), stdio: "inherit", env });
  if (status !== 0) process.exit(status ?? 1);
};
web("ops", "migrate");
web("ops", "confirm");
web("ops", "storage");
web("dev");
