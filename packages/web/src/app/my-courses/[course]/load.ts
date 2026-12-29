/** The course at an address, for its author. Another mentor gets the same page as for a course that never existed, and a member who isn't a mentor is refused. */
import { notFound } from "next/navigation";
import { cache } from "react";
import { idFrom } from "@/address";
import { mentorOrRefused } from "@/server/member";
import { myCourse } from "@/server/writing";

/** The number a part of an address is, without words after it, or undefined. */
export function numberFrom(part: string) {
  const id = idFrom(part);
  return String(id) === part ? id : undefined;
}

export const authorOf = cache(async (part: string, next: string) => {
  const member = await mentorOrRefused(next);
  const id = numberFrom(part);
  const course = id === undefined ? undefined : await myCourse(member, id);
  if (!course) notFound();
  return { member, course };
});
