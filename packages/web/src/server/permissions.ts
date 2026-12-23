/** Who may do what. The one place that decides. If it isn't sure, it refuses. docs/architecture.md has the table. */
import { eq } from "drizzle-orm";
import { courses } from "./db/schema";

/** Someone who signed in, as the rest of the site knows them. The email stays in `member.ts`. */
export type Member = { id: string; name: string; image: string | null; isAdmin: boolean };

/** The courses this member wrote. An admin has no more rights here than anyone else. */
export const isMine = (member: Member) => eq(courses.authorId, member.id);

/** After an admin took a course off, its author can't publish it until an admin allows it. */
export const mayPublish = (course: { takenOffAt: Date | null }) => course.takenOffAt === null;

export class NotAllowed extends Error {
  constructor() {
    super("Only admins may do this");
  }
}

/** Stops anyone who isn't an admin. */
export function adminOnly(member: Member | undefined): asserts member is Member {
  if (member?.isAdmin !== true) throw new NotAllowed();
}
