import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { settings } from "../settings";
import * as schema from "./schema";

const shared = globalThis as { patriaDb?: NodePgDatabase<typeof schema> };

/** One set of connections for the whole server. Kept on globalThis so a reload in development doesn't open more. */
export function db() {
  if (shared.patriaDb) return shared.patriaDb;
  // A database that stops answering without closing the line would otherwise keep visitors, and the health page, waiting forever.
  const pool = new Pool({ connectionString: settings().DATABASE_URL, max: 10, connectionTimeoutMillis: 5_000, query_timeout: 5_000 });
  // An idle connection that drops would otherwise stop the whole server. The next query opens a new one.
  pool.on("error", (error) => console.error("Database connection dropped:", error.message));
  const database = drizzle(pool, { schema });
  // Drizzle's own keeps a connection forever when `begin` gets no answer in time, and gives one back with its changes
  // still open when `rollback` doesn't. After ten of those nothing gets through. So a connection whose change went
  // wrong is closed.
  database.transaction = async (work, config) => {
    const client = await pool.connect();
    let broken = true;
    try {
      const result = await drizzle(client, { schema }).transaction(work, config);
      broken = false;
      return result;
    } finally {
      client.release(broken);
    }
  };
  return (shared.patriaDb = database);
}
