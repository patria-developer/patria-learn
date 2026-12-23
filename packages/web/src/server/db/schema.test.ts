import { readFileSync } from "node:fs";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import { expect, test } from "vitest";
import * as schema from "./schema";

const meta = (file: string) => JSON.parse(readFileSync(new URL(`../../../drizzle/meta/${file}`, import.meta.url), "utf8"));

test("every change to schema.ts has its migration", async () => {
  const { idx } = meta("_journal.json").entries.at(-1);
  const last = meta(`${String(idx).padStart(4, "0")}_snapshot.json`);
  const fix = "schema.ts was changed without a new migration. Run: bun run --cwd packages/web db:generate --name <what>";
  // drizzle-kit asks a question when something may have been renamed, and that fails without a terminal.
  const missing = await generateMigration(last, generateDrizzleJson(schema)).catch((error: Error) => [error.message]);
  expect(missing, fix).toEqual([]);
});
