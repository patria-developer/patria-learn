/**
 * What the release command asks the new version to do. The image has this as `ops.mjs`.
 * Every command exits with 1 and says why when something is wrong.
 */
import { resolve } from "node:path";
import { settingsProblems } from "../server/settings";
import { bucketExists, storage } from "../server/storage";
import { applyMigrations, missingMigrations } from "./migrations";
import { smoke } from "./smoke";

const migrations = resolve(process.env.MIGRATIONS_DIR ?? "drizzle");

const commands: Record<string, (...args: string[]) => Promise<string>> = {
  async settings() {
    const problems = settingsProblems();
    if (problems.length) throw new Error(problems.join("\n"));
    return "Every setting this version needs is there.";
  },
  async migrate() {
    const { applied, skipped } = await applyMigrations(migrations);
    const did = applied.length ? `Applied ${applied.join(", ")}.` : "Nothing was applied.";
    return skipped.length ? `${did} Skipped ${skipped.join(", ")}.` : did;
  },
  async confirm() {
    const { skipped, edited, total } = await missingMigrations(migrations);
    const problems = [
      skipped.length && `Not in the database: ${skipped.join(", ")}. Drizzle skips a migration dated before the last applied one. Generate it again so it gets a new date.`,
      edited.length && `Changed after it ran on this database: ${edited.join(", ")}. Put the file back as it was, and write a new migration for the change.`,
    ].filter(Boolean);
    if (problems.length) throw new Error(problems.join("\n"));
    return `Every migration of this version is in the database (${total}).`;
  },
  async storage() {
    if (await bucketExists()) return "The bucket for images is there.";
    const { ok, status } = await storage("PUT");
    // 409: something else made it in the meantime.
    if (!ok && status !== 409) throw new Error(`The image storage answered ${status} when asked to make the bucket.`);
    return "Made the bucket for images.";
  },
  async smoke(address) {
    if (!address) throw new Error("Say which address to open: smoke http://nginx");
    return smoke(address);
  },
};

const [name = "", ...args] = process.argv.slice(2);
try {
  const command = Object.hasOwn(commands, name) ? commands[name] : undefined;
  if (!command) throw new Error(`Unknown command "${name}". Use one of: ${Object.keys(commands).join(", ")}`);
  console.log(await command(...args));
  process.exit(0);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
