/** Puts the made-up courses into the test stack, after the tests that need it empty. */
import { test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compose, root, sql, testStack } from "../scripts/lib/stack";
import { inTestStack, version } from "./helpers";

test.skip(!inTestStack, "another site has its own courses");

test("the courses go in", () => {
  sql(testStack, version, readFileSync(join(root, "packages/web/sample-data.sql"), "utf8"));
  compose(testStack, version, "run", "--rm", "--no-deps", "-T", "ops", "sample");
});
