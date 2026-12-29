import { expect, test } from "vitest";
import { adminOnly, applicantOnly, isMentor, mayApply, mentorOnly, NotAllowed, type Member } from "./permissions";

const member = (role: "student" | "mentor", isAdmin: boolean): Member => ({ id: "ana", name: "Ana", image: null, role, isAdmin });
const may = (stop: (member: Member | undefined) => void, who: unknown) => {
  try {
    stop(who as Member);
    return true;
  } catch (error) {
    expect(error).toBeInstanceOf(NotAllowed);
    return false;
  }
};

test("writing goes by the role, and looking after the site by the settings. Neither gives the other, and only who has neither can ask", () => {
  const table = (["student", "mentor"] as const).flatMap((role) => [false, true].map((isAdmin) => [role, isAdmin, may(mentorOnly, member(role, isAdmin)), may(adminOnly, member(role, isAdmin)), may(applicantOnly, member(role, isAdmin))]));
  expect(table).toEqual([
    ["student", false, false, false, true],
    ["student", true, false, true, false],
    ["mentor", false, true, false, false],
    ["mentor", true, true, true, false],
  ]);
});

test.each([undefined, null, {}, { ...member("mentor", false), role: undefined }, { ...member("mentor", false), role: "Mentor" }, { ...member("mentor", false), role: "admin" }, { ...member("mentor", false), role: true }])("what isn't clearly a mentor is refused: %j", (who) => {
  expect(may(mentorOnly, who)).toBe(false);
  expect(isMentor(who as Member)).toBe(false);
  expect(mayApply(who as Member)).toBe(false);
});
