import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "./schema";

/**
 * What `work` asks the database inside its transaction, in order. This database has one connection, so two changes can't
 * overlap in a test, and a lock that is missing shows only here.
 */
export async function askedInside(database: Awaited<ReturnType<typeof useTestDatabase>>, work: () => Promise<unknown>) {
  const asked: string[] = [];
  const client = database.$client;
  const real = client.transaction;
  client.transaction = (inside) =>
    real.call(client, (tx) => {
      const query = tx.query.bind(tx);
      tx.query = ((text: string, ...rest: []) => (asked.push(text), query(text, ...rest))) as typeof tx.query;
      return inside(tx);
    }) as ReturnType<typeof inside>;
  try {
    await work();
  } finally {
    client.transaction = real;
  }
  return asked;
}

/** A real Postgres inside the test, with this version's migrations. `db()` uses it from then on. */
export async function useTestDatabase() {
  const database = drizzle(new PGlite(), { schema });
  await migrate(database, { migrationsFolder: join(import.meta.dirname, "../../../drizzle") });
  (globalThis as { patriaDb?: unknown }).patriaDb = database;
  return database;
}
