/** `bun run sample`: puts a few courses into the database of the site you build. It only adds to an empty one. */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compose, devSettings, devStack, ensureSettings, root, sql } from "./lib/stack";

const where = "To look at them, run `bun run dev` if it isn't running, and open http://127.0.0.1:4000.";
ensureSettings(devStack);
compose(devStack, "dev", "up", "--detach", "--no-build", "--wait", "db");
const env = { ...process.env, ...devSettings() };
const ops = (step: string) => {
  const { status } = spawnSync("bun", ["run", "ops", step], { cwd: join(root, "packages/web"), stdio: "inherit", env });
  if (status !== 0) process.exit(status ?? 1);
};
ops("migrate");
ops("confirm");

const titles = sql(devStack, "dev", "SELECT title FROM courses").split("\n").filter(Boolean);
if (titles.length && !titles.includes("Responsive layouts with CSS Grid")) {
  console.log(`The database already has other courses, so nothing was added. ${where}`);
} else {
  // All of the made-up courses or none. They go first, so Intro to Git is the newest.
  if (!titles.length) sql(devStack, "dev", readFileSync(join(root, "packages/web/sample-data.sql"), "utf8"));
  // Also when an earlier run stopped before this step. It adds Intro to Git once.
  ops("sample");
  console.log(`${titles.length ? "The made-up courses were already there." : "Added the made-up courses. Some are odd or never published, on purpose."} ${where}`);
}
