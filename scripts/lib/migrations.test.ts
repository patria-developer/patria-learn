import { expect, test } from "vitest";
import { migrationProblems, type Migrations } from "./migrations";

const topics = 'CREATE TABLE "topics" ("id" integer PRIMARY KEY, "name" text NOT NULL);';
const make = (...list: [tag: string, when: number, sql: string][]): Migrations => ({
  entries: list.map(([tag, when]) => ({ tag, when })),
  sql: Object.fromEntries(list.map(([tag, , sql]) => [tag, sql])),
});
const released = make(["0000_topics", 100, topics]);
const withNew = (sql: string, when = 200) => make(["0000_topics", 100, topics], ["0001_new", when, sql]);
const problems = (now: Migrations, before: Migrations | undefined = released) => migrationProblems(now, before).join("\n");

test("adding is fine", () => {
  for (const sql of [
    'CREATE TABLE "courses" ("id" integer PRIMARY KEY, "topic" integer NOT NULL);\nALTER TABLE "courses" ADD CONSTRAINT "fk" FOREIGN KEY ("topic") REFERENCES "public"."topics"("id");\nCREATE UNIQUE INDEX "one" ON "courses" USING btree ("topic");',
    'ALTER TABLE "topics" ADD COLUMN "color" text;',
    `ALTER TABLE "topics" ADD COLUMN "hidden" boolean DEFAULT false NOT NULL;`,
    `ALTER TABLE "topics" ADD COLUMN "price" numeric(10, 2) DEFAULT 0 NOT NULL;`,
    'CREATE INDEX "by_name" ON "topics" ("name");',
    'ALTER TABLE "topics" ALTER COLUMN "name" DROP NOT NULL;',
    'ALTER TABLE "topics" DROP CONSTRAINT "old_rule";',
    "INSERT INTO topics VALUES (1, 'DROP TABLE topics; RENAME'); -- DROP TABLE topics",
    "/* DROP TABLE topics; */ UPDATE topics SET name = 'x';",
  ]) {
    expect(problems(withNew(sql)), sql).toBe("");
  }
});

test.each([
  ['DROP TABLE "topics";', "removes something"],
  ['drop table if exists "topics";', "removes something"],
  ['ALTER TABLE "topics" DROP COLUMN "name";', "removes a column"],
  ['ALTER TABLE "topics" DROP "name";', "removes a column"],
  ['ALTER TABLE "public"."topics" ADD COLUMN "a" text, DROP COLUMN "name";', "removes a column"],
  ['ALTER TABLE "topics" RENAME COLUMN "name" TO "title";', "renames something"],
  ['ALTER TABLE "topics" RENAME TO "subjects";', "renames something"],
  ['ALTER TABLE "topics" ALTER COLUMN "name" SET DATA TYPE integer;', "changes the type"],
  ['ALTER TABLE "topics" ALTER COLUMN "name" TYPE integer;', "changes the type"],
  ['ALTER TABLE "topics" ALTER COLUMN "name" SET NOT NULL;', "makes a column required"],
  ['ALTER TABLE "topics" ADD COLUMN "slug" text NOT NULL;', "required column without a default"],
  ['ALTER TABLE "topics" ADD "slug" text NOT NULL;', "required column without a default"],
  ['ALTER TABLE "topics" ADD COLUMN "a" int DEFAULT 1, ADD COLUMN "slug" text NOT NULL;', "required column without a default"],
  ['ALTER TABLE "topics" ADD CONSTRAINT "u" UNIQUE("name");', "adds a rule"],
  ['CREATE UNIQUE INDEX "u" ON "topics" USING btree ("name");', "adds a unique rule"],
  ["TRUNCATE topics;", "deletes rows"],
  ["DELETE FROM topics;", "deletes rows"],
  ["CREATE TABLE a (id int);\nCOMMIT;", "its own transaction"],
  ["-- safe because: nothing uses it\nCOMMIT;", "its own transaction"],
  ['-- safe because:\nDROP TABLE "topics";', "but not why"],
])("refuses %s", (sql, words) => {
  expect(problems(withNew(sql))).toContain(words);
});

test("a removal with a reason is allowed", () => {
  expect(problems(withNew('-- safe because: nothing has used it since 0.2.0\nDROP TABLE "topics";'))).toBe("");
});

test("refuses a migration that Drizzle would skip", () => {
  const add = 'ALTER TABLE "topics" ADD COLUMN "a" text;';
  expect(problems(withNew(add, 50))).toContain("dated before 0000_topics");
  expect(problems(withNew(add, 100))).toContain("dated before 0000_topics");
  // Listed first to look in order, but still older than what is released.
  expect(problems(make(["0001_new", 50, add], ["0000_topics", 100, topics]))).toContain("dated before the last released");
  // Two unreleased ones in the wrong order.
  expect(problems(make(["a", 200, add], ["b", 150, add]), undefined)).toContain("b is dated before a");
});

test("a released migration can't change", () => {
  expect(problems(make(["0000_topics", 100, `${topics}\nSELECT 1;`]))).toContain("can't be edited");
  expect(problems(make(["0000_topics", 101, topics]))).toContain("can't be edited");
  expect(problems(make())).toContain("can't be removed");
  expect(problems(make(["0000_topics", 100, topics.replaceAll("\n", "\r\n")]))).toBe("");
});

test("the list and the files must match", () => {
  expect(problems({ entries: [], sql: { "0000_a": topics } }, undefined)).toContain("would never run");
  expect(problems({ entries: [{ tag: "0000_a", when: 1 }], sql: {} }, undefined)).toContain("is missing");
});
