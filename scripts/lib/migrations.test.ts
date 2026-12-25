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
    'ALTER TABLE "topics" ADD COLUMN "n" integer GENERATED ALWAYS AS (1) STORED NOT NULL;',
    'ALTER TABLE "topics" ADD COLUMN "n" serial NOT NULL;',
    'INSERT INTO topics VALUES (1) ON CONFLICT DO UPDATE SET name = 1;',
    'WITH x AS (SELECT 1) INSERT INTO topics SELECT * FROM x ON CONFLICT (id) DO UPDATE SET name = 1;',
    `ALTER TABLE "topics" ADD COLUMN "price" numeric(10, 2) DEFAULT 0 NOT NULL;`,
    'CREATE INDEX "by_name" ON "topics" ("name");',
    'ALTER TABLE "topics" ALTER COLUMN "name" DROP NOT NULL;',
    "INSERT INTO topics VALUES (1, 'DROP TABLE topics; RENAME'); -- DROP TABLE topics",
    "/* DROP TABLE topics; */ UPDATE topics SET name = 'x';",
  ]) {
    expect(problems(withNew(sql)), sql).toBe("");
  }
});

const BREAK = "\n--> statement-breakpoint\n";

test("what isn't released yet is new, also in another file", () => {
  const made = 'CREATE TABLE "courses" ("id" integer);\nCREATE TYPE "public"."level" AS ENUM(\'a\');';
  for (const sql of [
    'ALTER TABLE "courses" ADD COLUMN "title" text NOT NULL;',
    'ALTER TABLE "courses" ADD COLUMN "code" text UNIQUE;',
    'ALTER TABLE "courses" ADD CONSTRAINT "u" UNIQUE("id");',
    'CREATE UNIQUE INDEX "u" ON "courses" ("id");',
    'ALTER TABLE "courses" DROP COLUMN "id";',
    'ALTER TABLE "public"."courses" RENAME TO "lessons";',
    'DROP TABLE "courses" CASCADE;\nDROP TYPE "public"."level";',
    "DELETE FROM courses;\nTRUNCATE TABLE courses;",
  ]) {
    const now = make(["0000_topics", 100, topics], ["0001_made", 200, made], ["0002_new", 300, sql]);
    expect(problems(now), sql).toBe("");
  }
  // Creating a released table again doesn't make it new.
  expect(problems(withNew('DROP TABLE "topics";\nCREATE TABLE "topics" ("id" integer);'))).toContain("removes something");
});

test("before the first version only the order and transaction rules hold", () => {
  const first = (sql: string) => migrationProblems(make(["0000_a", 1, topics], ["0001_b", 2, sql])).join("\n");
  expect(first('DROP TABLE "topics";\nALTER TABLE "old" ADD COLUMN "a" int NOT NULL;')).toBe("");
  expect(first("COMMIT;")).toContain("its own transaction");
});

test("indexes and rules that aren't released yet can go again", () => {
  const made = `CREATE INDEX "i" ON "topics" ("name");${BREAK}ALTER TABLE "topics" ADD CONSTRAINT "c" CHECK (true);`;
  const sql = `DROP INDEX "i";${BREAK}ALTER TABLE "topics" DROP CONSTRAINT "c";`;
  const found = problems(make(["0000_topics", 100, topics], ["0001_made", 200, `-- safe because: tried it\n${made.replace(BREAK, `${BREAK}-- safe because: tried it\n`)}`], ["0002_new", 300, sql]));
  expect(found).toBe("");
});

test("a key on a column that the previous version leaves empty is fine", () => {
  const add = (type: string, rule: string) => problems(withNew(`ALTER TABLE "topics" ADD COLUMN "parent" ${type};${BREAK}ALTER TABLE "topics" ADD CONSTRAINT "c" ${rule};`));
  const key = 'FOREIGN KEY ("parent") REFERENCES "public"."other"("id") ON DELETE no action ON UPDATE no action';
  expect(add("integer", key)).toBe("");
  for (const [type, rule] of [
    ["integer DEFAULT 1", key],
    ["integer", 'FOREIGN KEY ("name") REFERENCES "public"."other"("id")'],
    ["integer", 'FOREIGN KEY ("parent", "name") REFERENCES "public"."other"("id", "name")'],
    ["integer PRIMARY KEY", key],
    // An empty value can break a check, so each one needs a look.
    ["integer", 'CHECK ("parent" IS NOT NULL)'],
    ["integer", 'UNIQUE("parent")'],
  ] as const) {
    expect(add(type, rule), `${type} ${rule}`).toContain("adds a rule");
  }
  // Filled in later, so no longer empty.
  const filled = `ALTER TABLE "topics" ADD COLUMN "parent" integer;\nALTER TABLE "topics" ALTER COLUMN "parent" SET DEFAULT 1;\nALTER TABLE "topics" ADD CONSTRAINT "c" ${key};`;
  expect(problems(withNew(filled))).toContain("adds a rule");
});

test("a reason covers only the statement right below it", () => {
  const reason = "-- safe because: nothing has used it since 0.2.0\n";
  expect(problems(withNew(`${reason}DROP TABLE "a";${BREAK}DROP INDEX "b";`))).toContain("removes something");
  expect(problems(withNew(`DROP TABLE "a";${BREAK}${reason}DROP INDEX "b";`))).toContain("removes something");
  expect(problems(withNew(`${reason}DROP TABLE "a";${BREAK}${reason}DROP INDEX "b";`))).toBe("");
  expect(problems(withNew(`${reason}${BREAK}DROP TABLE "a";`))).toContain("removes something");
  expect(problems(withNew(`SELECT 1; ${reason}DROP TABLE "a";`))).toContain("removes something");
  expect(problems(withNew(`SELECT '\n${reason}';\nDROP TABLE "a";`))).toContain("removes something");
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
  ['ALTER TABLE "topics" ALTER COLUMN "hidden" DROP DEFAULT;', "filling a column in"],
  ['ALTER TABLE "topics" ALTER COLUMN "id" DROP IDENTITY;', "filling a column in"],
  ['ALTER TABLE "topics" ALTER COLUMN "n" DROP EXPRESSION;', "filling a column in"],
  ['ALTER TABLE "topics" DROP CONSTRAINT "topics_name_unique";', "removes a rule"],
  ['ALTER TABLE "topics" SET SCHEMA "old";', "another schema"],
  ['ALTER TYPE "public"."level" SET SCHEMA "old";', "another schema"],
  ['ALTER TABLE "topics" ADD COLUMN "slug" text UNIQUE;', "adds a unique rule"],
  ['ALTER TABLE "topics" ADD COLUMN "slug" integer PRIMARY KEY;', "adds a unique rule"],
  ['DROP INDEX "by_name";', "removes something"],
  ['DROP SCHEMA "old";', "removes something"],
  ['DROP VIEW "v";', "removes something"],
  ["DROP FUNCTION f;", "removes something"],
  ['DROP SEQUENCE "s";', "removes something"],
  ['ALTER TYPE "public"."level" RENAME TO "grade";', "renames something"],
  ['ALTER TYPE "public"."level" RENAME VALUE \'a\' TO \'b\';', "renames something"],
  ['ALTER VIEW "v" RENAME TO "w";', "renames something"],
  ['ALTER INDEX "i" RENAME TO "j";', "renames something"],
  ['ALTER SEQUENCE "s" SET SCHEMA "old";', "another schema"],
  ["START TRANSACTION;", "its own transaction"],
  ["END;", "its own transaction"],
  ["ROLLBACK;", "its own transaction"],
  ["ABORT;", "its own transaction"],
  ["SAVEPOINT a;", "its own transaction"],
  ["DROP EXTENSION pg_trgm;", "removes something"],
  ["CREATE RULE r AS ON INSERT TO topics DO INSTEAD NOTHING;", "changes what the previous version's queries do"],
  ["WITH gone AS (DELETE FROM topics RETURNING *) SELECT * FROM gone;", "inside a WITH or MERGE"],
  ["WITH x AS (SELECT 1) UPDATE topics SET name = 'x';", "inside a WITH or MERGE"],
  ["MERGE INTO topics USING other ON true WHEN MATCHED THEN DELETE;", "inside a WITH or MERGE"],
  ["DO $$ BEGIN DROP TABLE topics; END $$;", "can't read"],
  ["INSERT INTO topics VALUES ('a -- b'); DROP TABLE topics;", "removes something"],
  ["INSERT INTO topics VALUES ('a /* b'); DROP TABLE topics; SELECT '*/';", "removes something"],
  ["SELECT E'it\\'s -- '; DROP TABLE topics;", "removes something"],
  ['SELECT 1 AS "a--b"; DROP TABLE topics;', "removes something"],
  ["/* it's old */ DROP TABLE topics; SELECT ' ';", "removes something"],
  ["SELECT $q$ ' $q$; DROP TABLE topics; SELECT ' ';", "removes something"],
  ['ALTER TABLE "topics" ADD COLUMN "default" text NOT NULL;', "required column without a default"],
  ['ALTER TABLE "topics" ADD COLUMN "a" integer NOT NULL REFERENCES "b"("id") ON DELETE SET DEFAULT;', "required column without a default"],
  ["CREATE TABLE a (id int);\nCOMMIT;", "its own transaction"],
  ["-- safe because: nothing uses it\nCOMMIT;", "its own transaction"],
  ['-- safe because:\nDROP TABLE "topics";', "but not why"],
])("refuses %s", (sql, words) => {
  expect(problems(withNew(sql))).toContain(words);
});

test("says where to put the reason", () => {
  expect(problems(withNew('DROP TABLE "topics";'))).toContain('put "-- safe because: <reason>" right above that statement');
});

test("a removal with a reason is allowed", () => {
  expect(problems(withNew('-- safe because: nothing has used it since 0.2.0\nDROP TABLE "topics";'))).toBe("");
});

test("refuses a migration that Drizzle would skip", () => {
  const add = 'ALTER TABLE "topics" ADD COLUMN "a" text;';
  expect(problems(withNew(add, 50))).toContain("dated before 0000_topics");
  expect(problems(withNew(add, 100))).toContain("dated before 0000_topics");
  // Listed first to look in order, but still older than what is released.
  expect(problems(make(["0001_new", 50, add], ["0000_topics", 100, topics]))).toContain("dated before the newest migration of the last version");
  // Two unreleased ones in the wrong order.
  expect(problems(make(["a", 200, add], ["b", 150, add]), undefined)).toContain("b is dated before a");
});

test("a migration that is in a version can't change", () => {
  expect(problems(make(["0000_topics", 100, `${topics}\nSELECT 1;`]))).toContain("can't be edited");
  expect(problems(make(["0000_topics", 101, topics]))).toContain("can't be edited");
  expect(problems(make())).toContain("can't be removed");
  expect(problems(make(["0000_topics", 100, topics.replaceAll("\n", "\r\n")]))).toBe("");
});

test("the list and the files must match", () => {
  expect(problems({ entries: [], sql: { "0000_a": topics } }, undefined)).toContain("would never run");
  expect(problems({ entries: [{ tag: "0000_a", when: 1 }], sql: {} }, undefined)).toContain("is missing");
});
