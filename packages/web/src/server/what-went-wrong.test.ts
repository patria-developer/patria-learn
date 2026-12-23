import { DrizzleQueryError } from "drizzle-orm/errors";
import { expect, test } from "vitest";
import { whatWentWrong } from "./what-went-wrong";

const secret = "a-session-token";

test("an error of the database is told without what was asked", () => {
  const cause = Object.assign(new Error('duplicate key value violates unique constraint "members_email"'), { code: "23505", detail: `Key (email)=(${secret}) already exists.` });
  const said = whatWentWrong(new DrizzleQueryError("select * from sessions where token = $1", [secret], cause));
  expect(said).toBe('duplicate key value violates unique constraint "members_email" (23505)');
});

test("a query without a cause keeps the query and where it was asked, not the values", () => {
  const error = new DrizzleQueryError("select 1 where token = $1", [secret, "two\nlines"]);
  const said = whatWentWrong(error);
  expect(said).toContain("select 1 where token = $1");
  expect(said).toContain("what-went-wrong.test.ts");
  expect(said).not.toContain(secret);
  expect(said).not.toContain("lines");
});

test("an error of ours says where it happened, and anything else is said as it is", () => {
  expect(whatWentWrong(new TypeError("x is not a function"))).toMatch(/^TypeError: x is not a function\n +at /);
  expect(whatWentWrong("nothing special")).toBe("nothing special");
  expect(whatWentWrong(undefined)).toBe("undefined");
});
