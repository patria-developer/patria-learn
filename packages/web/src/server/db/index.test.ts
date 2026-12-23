import { afterEach, beforeEach, expect, test, vi } from "vitest";

/** A connection that answers everything, except what a test says it doesn't. */
const line = vi.hoisted(() => ({ silentOn: undefined as RegExp | undefined, asked: [] as string[], released: [] as unknown[] }));
vi.mock("pg", () => {
  class Client {
    query = async (asked: string | { text: string }) => {
      const text = typeof asked === "string" ? asked : asked.text;
      line.asked.push(text);
      if (line.silentOn?.test(text)) throw new Error("Query read timeout");
      return { rows: [], rowCount: 0 };
    };
    release = (broken?: unknown) => void line.released.push(broken);
  }
  class Pool {
    on() {}
    connect = async () => new Client();
  }
  return { default: { Pool, types: { getTypeParser: () => String, builtins: {} } }, Pool, types: { getTypeParser: () => String, builtins: {} } };
});
vi.mock("../settings", () => ({ settings: () => ({ DATABASE_URL: "postgres://nobody@nowhere/none" }) }));
import { sql } from "drizzle-orm";
import { db } from ".";

const site = globalThis as { patriaDb?: unknown };
beforeEach(() => {
  Object.assign(line, { silentOn: undefined, asked: [], released: [] });
  delete site.patriaDb;
});
afterEach(() => void delete site.patriaDb);

test("a change that worked gives its connection back", async () => {
  expect(await db().transaction(async (tx) => (await tx.execute(sql`select 1`), "done"))).toBe("done");
  expect(line.asked).toEqual(["begin", "select 1", "commit"]);
  expect(line.released).toEqual([false]);
});

// Any of these, and the connection may still be in the middle of a change. Ten of them, and the site is down.
test.each(["begin", "select 1", "commit", "rollback"])("without an answer to %s in time, the connection is closed", async (silent) => {
  line.silentOn = silent === "rollback" ? /rollback|select 1/ : new RegExp(silent);
  await expect(db().transaction((tx) => tx.execute(sql`select 1`))).rejects.toThrow();
  expect(line.released).toEqual([true]);
});

test("a change that says no is undone", async () => {
  await expect(db().transaction(async () => Promise.reject(new Error("no")))).rejects.toThrow("no");
  expect(line.asked).toEqual(["begin", "rollback"]);
  expect(line.released).toEqual([true]);
});
