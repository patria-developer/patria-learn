import { expect, test } from "vitest";
import { publishNo, stillNeeds } from "./words";

test("a refused publish names what the page sees missing, and otherwise says what every course needs", () => {
  const no = (description: boolean, lesson: boolean) => publishNo("nothing-to-read", stillNeeds({ description, lesson }));
  expect(no(true, false)).toBe("Not published. The course still needs a short description.");
  expect(no(false, true)).toBe("Not published. The course still needs at least one lesson with something in it.");
  expect(no(true, true)).toBe("Not published. The course still needs a short description, and at least one lesson with something in it.");
  expect(no(false, false)).toBe("Not published. A course needs a description and at least one lesson with something in it.");
  expect(publishNo("signed-out", "a short description")).not.toContain("needs");
});
