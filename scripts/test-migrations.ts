/**
 * `bun run test:migrations`: runs the migrations for real, twice.
 * Once on an empty database, and once on a copy of the last release's database with sample data in it.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { linux, root } from "./lib/stack";

const container = `patria-learn-migrations-${process.pid}`;
const web = join(root, "packages/web");
const git = (...args: string[]) => spawnSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1e9 });
const quiet = (command: string[], input?: string) => String(linux(command, { stdio: ["pipe", "pipe", "pipe"], input }).stdout).trim();
const sql = (database: string, text: string) => quiet(["docker", "exec", "-i", container, "psql", "-U", "postgres", "-d", database, "-v", "ON_ERROR_STOP=1", "-At"], text);

const temporary = mkdtempSync(join(tmpdir(), "patria-migrations-"));
let port = "";

function ops(database: string, folder: string, ...commands: string[]) {
  for (const command of commands) {
    const { status } = spawnSync("bun", ["src/ops/index.ts", command], {
      cwd: web,
      stdio: "inherit",
      env: { ...process.env, DATABASE_URL: `postgres://postgres:test@127.0.0.1:${port}/${database}`, MIGRATIONS_DIR: folder, S3_ENDPOINT: "http://unused", S3_REGION: "unused", S3_BUCKET: "unused", S3_ACCESS_KEY_ID: "unused", S3_SECRET_ACCESS_KEY: "unused" },
    });
    if (status !== 0) throw new Error(`"${command}" failed on the ${database} database`);
  }
}

/** How many rows each table has. */
function rows(database: string): Record<string, number> {
  const tables = sql(database, "select tablename from pg_tables where schemaname = 'public' order by 1").split("\n").filter(Boolean);
  return Object.fromEntries(tables.map((table) => [table, Number(sql(database, `select count(*) from "${table}"`))]));
}

/** Copies a file or folder out of a release. */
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
    console.log("\nNothing was released yet, so there is no older database to try them on.");
  } else {
    console.log(`\nOn the database of ${tag}, with sample data:`);
    fromRelease(tag, "packages/web/drizzle");
    fromRelease(tag, "packages/web/sample-data.sql");
    sql("postgres", "create database released");
    ops("released", join(temporary, "packages/web/drizzle"), "migrate", "confirm");
    sql("released", await Bun.file(join(temporary, "packages/web/sample-data.sql")).text());
    const before = rows("released");
    ops("released", join(web, "drizzle"), "migrate", "confirm");
    const after = rows("released");
    const lost = Object.entries(before).filter(([table, count]) => (after[table] ?? 0) < count);
    if (lost.length) throw new Error(`Rows were lost: ${lost.map(([table, count]) => `${table} had ${count}, now ${after[table] ?? "the table is gone"}`).join("; ")}`);
    console.log(`Every row is still there: ${Object.entries(before).map(([table, count]) => `${table} ${count}`).join(", ")}.`);
  }
} catch (error) {
  failed = true;
  console.error(error instanceof Error ? error.message : error);
} finally {
  linux(["docker", "rm", "--force", container], { mayFail: true, stdio: "ignore" });
  rmSync(temporary, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
