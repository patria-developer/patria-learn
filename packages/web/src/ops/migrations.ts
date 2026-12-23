import { sql } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { readFileSync } from "node:fs";
import { Client } from "pg";
import { settings } from "../server/settings";

/** One connection that gives up on a busy table after 10 seconds, so a release can't make the live site wait for long. */
async function connected<T>(work: (db: NodePgDatabase) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: settings().DATABASE_URL, connectionTimeoutMillis: 10_000, options: "-c lock_timeout=10s" });
  try {
    await client.connect();
  } catch (error) {
    throw new Error(`The database can't be reached: ${reason(error)}`);
  }
  try {
    return await work(drizzle(client));
  } finally {
    await client.end();
  }
}

/**
 * Applies what isn't in the database yet, all of it or nothing.
 * Drizzle skips a migration dated before the last applied one, so this says which ones it left out.
 */
export function applyMigrations(folder: string): Promise<{ applied: string[]; skipped: string[] }> {
  return connected(async (db) => {
    const before = await missing(db, folder);
    try {
      await migrate(db, { migrationsFolder: folder });
    } catch (error) {
      const statement = (error as { query?: string }).query?.trim();
      const culprit = before.find(({ statements }) => statements.some((s) => s.trim() === statement))?.tag;
      throw new Error(`${culprit ?? "A migration"} failed: ${reason(error)}\n${statement ? `${statement}\n` : ""}Every migration of this release was undone.`);
    }
    const left = new Set((await missing(db, folder)).map(({ tag }) => tag));
    return { applied: before.map(({ tag }) => tag).filter((tag) => !left.has(tag)), skipped: [...left] };
  });
}

/**
 * The migrations of this version that the database doesn't have, however quiet Drizzle was about it.
 * `edited` ones did run here, but with other text.
 */
export function missingMigrations(folder: string) {
  return connected(async (db) => {
    const all = await missing(db, folder);
    const tags = (edited: boolean) => all.filter((migration) => migration.edited === edited).map(({ tag }) => tag);
    return { skipped: tags(false), edited: tags(true), total: named(folder).length };
  });
}

async function missing(db: NodePgDatabase, folder: string) {
  const { rows: tables } = await db.execute(sql`select to_regclass('drizzle.__drizzle_migrations') as name`);
  const { rows } = tables[0]?.name ? await db.execute(sql`select hash, created_at from drizzle.__drizzle_migrations`) : { rows: [] };
  const applied = new Set(rows.map((row) => row.hash));
  const dates = new Set(rows.map((row) => Number(row.created_at)));
  return named(folder)
    .filter(({ hash }) => !applied.has(hash))
    .map((migration) => ({ ...migration, edited: dates.has(migration.when) }));
}

function named(folder: string) {
  const { entries } = JSON.parse(readFileSync(`${folder}/meta/_journal.json`, "utf8")) as { entries: { tag: string }[] };
  return readMigrationFiles({ migrationsFolder: folder }).map((file, index) => ({ tag: entries[index]!.tag, when: file.folderMillis, hash: file.hash, statements: file.sql }));
}

function reason(error: unknown): string {
  const { cause, message, code } = error as { cause?: unknown; message?: string; code?: string };
  return cause ? reason(cause) : message || code || String(error);
}
