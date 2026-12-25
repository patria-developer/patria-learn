/**
 * `bun run test:migrations`: runs the migrations for real, twice.
 * Once on an empty database, and once on a copy of the last version's database with sample data in it.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { parseEnv } from "node:util";
import { ensureSettings, linux, root, testStack } from "../lib/stack";

const container = `patria-learn-migrations-${process.pid}`;
const web = join(root, "packages/web");
const git = (...args: string[]) => spawnSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1e9 });
const quiet = (command: string[], input?: string) => String(linux(command, { stdio: ["pipe", "pipe", "pipe"], input }).stdout).trim();
const sql = (database: string, text: string, ...more: string[]) => quiet(["docker", "exec", "-i", container, "psql", "-U", "postgres", "-d", database, "-v", "ON_ERROR_STOP=1", "-At", ...more], text);

const temporary = mkdtempSync(join(tmpdir(), "patria-migrations-"));
let port = "";
// Made from deploy/settings.example.env, like those of every server, so a new setting is in here too.
ensureSettings(testStack, temporary);
const settings = parseEnv(readFileSync(join(temporary, testStack.settings), "utf8"));

function ops(database: string, folder: string, ...commands: string[]) {
  for (const command of commands) {
    const { status } = spawnSync("bun", ["src/ops/index.ts", command], {
      cwd: web,
      stdio: "inherit",
      env: { ...process.env, ...settings, DATABASE_URL: `postgres://postgres:test@127.0.0.1:${port}/${database}`, MIGRATIONS_DIR: folder },
    });
    if (status !== 0) throw new Error(`"${command}" failed on the ${database} database`);
  }
}

/** The rows of each table as text, with only these columns. */
const rows = (database: string, columns: Record<string, string[]>): Record<string, string[]> =>
  Object.fromEntries(
    Object.entries(columns).map(([table, names]) => [table, sql(database, `select row_to_json(r)::text from (select ${names.map((name) => `"${name}"`)} from "${table}") r`).split("\n").filter(Boolean)]),
  );
/** What both have. A new column has nothing to compare with, and one that a release takes away was checked by `bun run check`. */
function sharedColumns(one: string, other: string) {
  const columnsOf = (database: string): Record<string, string[]> =>
    JSON.parse(sql(database, "select json_object_agg(table_name, names) from (select table_name, json_agg(column_name order by ordinal_position) names from information_schema.columns where table_schema = 'public' group by table_name) t"));
  const now = columnsOf(other);
  return Object.fromEntries(Object.entries(columnsOf(one)).flatMap(([table, names]) => (now[table] ? [[table, names.filter((name) => now[table]!.includes(name))]] : [])));
}

/** Copies a file or folder out of a version. */
function fromRelease(tag: string, path: string) {
  for (const file of git("ls-tree", "-r", "--name-only", tag, path).stdout.trim().split("\n").filter(Boolean)) {
    const target = join(temporary, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, git("show", `${tag}:${file}`).stdout);
  }
}

let failed = false;
try {
  quiet(["docker", "run", "--detach", "--rm", "--name", container, "--env", "POSTGRES_PASSWORD=test", "--publish", "127.0.0.1::5432", "postgres:18.7-alpine"]);
  for (let tries = 0; linux(["docker", "exec", container, "pg_isready", "--host=127.0.0.1", "--quiet"], { mayFail: true, stdio: "ignore" }).status !== 0; tries++) {
    if (tries > 60) throw new Error("The test database didn't start within a minute");
    await Bun.sleep(1_000);
  }
  port = quiet(["docker", "port", container, "5432"]).split(":").at(-1)!;

  console.log("On an empty database:");
  sql("postgres", "create database empty");
  ops("empty", join(web, "drizzle"), "migrate", "confirm");

  const tag = git("describe", "--tags", "--match", "v*", "--abbrev=0").stdout.trim();
  if (!tag) {
    console.log("\nThere is no version yet, so there is no older database to try them on.");
  } else {
    console.log(`\nOn the database of ${tag}, with sample data:`);
    fromRelease(tag, "packages/web/drizzle");
    fromRelease(tag, "packages/web/sample-data.sql");
    sql("postgres", "create database released");
    ops("released", join(temporary, "packages/web/drizzle"), "migrate", "confirm");
    // All at once or not at all, as `bun run sample` does it: the file keeps tables that only live that long.
    sql("released", await Bun.file(join(temporary, "packages/web/sample-data.sql")).text(), "--single-transaction");
    sql("postgres", "create database before template released");
    ops("released", join(web, "drizzle"), "migrate", "confirm");
    const columns = sharedColumns("before", "released");
    const before = rows("before", columns);
    const after = rows("released", columns);
    const lost = Object.entries(before).flatMap(([table, old]) => {
      const now = new Set(after[table]);
      const gone = old.filter((row) => !now.has(row)).length;
      return gone ? `${gone} of ${old.length} in ${table}` : [];
    });
    if (lost.length) throw new Error(`Rows are gone or hold something else: ${lost.join(", ")}. If a migration has to change them, compare that table by hand and leave it out of scripts/test-migrations.ts for this release`);
    console.log(`Every row still holds what it did: ${Object.entries(before).map(([table, old]) => `${table} ${old.length}`).join(", ")}.`);
  }
} catch (error) {
  failed = true;
  console.error(error instanceof Error ? error.message : error);
} finally {
  linux(["docker", "rm", "--force", "--volumes", container], { mayFail: true, stdio: "ignore" });
  rmSync(temporary, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
