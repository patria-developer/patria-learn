import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "./schema";

/** A real Postgres inside the test, with this version's migrations. `db()` uses it from then on. */
export async function useTestDatabase() {
  const database = drizzle(new PGlite(), { schema });
  await migrate(database, { migrationsFolder: join(import.meta.dirname, "../../../drizzle") });
  (globalThis as { patriaDb?: unknown }).patriaDb = database;
  return database;
}
