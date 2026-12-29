import { expect, test } from "vitest";
import { adminPages, mentorsPath } from "./address";

test("the address of the mentors holds only what isn't the usual", () => {
  expect(mentorsPath()).toBe("/admin/mentors");
  expect(mentorsPath({ q: "", more: 1, waiting: 1 })).toBe("/admin/mentors");
  expect(mentorsPath({ q: "O'Brien & co", more: 2, waiting: 3 })).toBe("/admin/mentors?q=O%27Brien+%26+co&more=2&waiting=3");
});

test("the links between the admin pages say where you are and whether somebody waits", () => {
  expect(adminPages("courses", 0)).toEqual([
    { label: "Courses and topics", href: "/admin", current: true },
    { label: "Mentors", href: "/admin/mentors", current: false },
  ]);
  expect(adminPages("mentors", 2).map(({ label, current }) => [label, current])).toEqual([["Courses and topics", false], ["Mentors, 2 waiting", true]]);
});
