/** The migration that gives every member a role, on a database that already has members. */
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, expect, test } from "vitest";

const file = (path: string) => readFileSync(new URL(`../../../drizzle/${path}`, import.meta.url), "utf8");
const tags = (JSON.parse(file("meta/_journal.json")).entries as { tag: string }[]).map(({ tag }) => tag);
const at = tags.findIndex((tag) => tag.endsWith("_member_roles"));

const db = new PGlite();
const roles = async () => Object.fromEntries((await db.query<{ id: string; role: string }>("select id, role from members order by id")).rows.map(({ id, role }) => [id, role]));

beforeAll(async () => {
  for (const tag of tags.slice(0, at)) await db.exec(file(`${tag}.sql`));
  await db.exec(`
    insert into members (id, name, email) values ('published', 'A', 'a@example.com'), ('draft', 'B', 'b@example.com'), ('reader', 'C', 'c@example.com');
    insert into courses (title, description, level, topic_id, author_id, author_name, status, published_at) values
      ('One', 'x', 'Beginner', (select min(id) from topics), 'published', 'A', 'published', now()),
      ('Two', '', 'Beginner', null, 'draft', 'B', 'draft', null),
      ('Nobody''s', 'x', 'Beginner', (select min(id) from topics), null, 'Z', 'published', now());`);
  await db.exec(file(`${tags[at]}.sql`));
}, 30_000);

test("whoever has a course goes on as a mentor, also with only a draft, and everyone else is a student", async () => {
  expect(await roles()).toEqual({ published: "mentor", draft: "mentor", reader: "student" });
});

test("the previous version still signs people in: it says nothing about a role, and they are students", async () => {
  await db.query("insert into members (id, name, email) values ('later', 'D', 'd@example.com')");
  expect((await roles()).later).toBe("student");
});

test.each(["admin", "Mentor", ""])("the database refuses the role %j", async (role) => {
  await expect(db.query("update members set role = $1 where id = 'reader'", [role])).rejects.toThrow("members_role");
});
