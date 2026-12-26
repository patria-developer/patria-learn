/**
 * What the release command asks the new version to do. The image has this as `ops.mjs`.
 * Every command exits with 1 and says why when something is wrong.
 */
import { resolve } from "node:path";
import { cleanImages } from "../server/image-cleanup";
import { removeEndedSignIns } from "../server/ended-sign-ins";
import { settingsProblems } from "../server/settings";
import { ensureBucket } from "./bucket";
import { forgetMember } from "./forget-member";
import { applyMigrations, missingMigrations } from "./migrations";
import { addIntroToGit } from "./sample";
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
  storage: () => ensureBucket(),
  sample: () => addIntroToGit(),
  async "clean-up"() {
    const ended = await removeEndedSignIns();
    const { removed, bytes, filesLeft } = await cleanImages({ unusedSince: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) });
    const did = `Removed ${removed} unused ${removed === 1 ? "picture or file" : "pictures and files"}, ${(bytes / 1_000_000).toFixed(1)} MB, and ${ended} sign-in${ended === 1 ? "" : "s"} that ended.`;
    return filesLeft ? `${did} ${filesLeft} of their files couldn't be deleted and are still in the image storage.` : did;
  },
  "forget-member": (email, flag, ...rest) => forgetMember(email, rest.length ? "too many" : flag),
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
