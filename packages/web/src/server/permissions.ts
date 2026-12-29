/** Who may do what. The one place that decides. If it isn't sure, it refuses. docs/architecture.md has the table. */
import { eq } from "drizzle-orm";
import { courses, type members } from "./db/schema";

/** Someone who signed in, as the rest of the site knows them. The email stays in `member.ts`. */
export type Member = { id: string; name: string; image: string | null; role: (typeof members.$inferSelect)["role"]; isAdmin: boolean };

/** The courses this member wrote. An admin has no more rights here than anyone else. */
export const isMine = (member: Member) => eq(courses.authorId, member.id);

/** After an admin took a course off, its author can't publish it until an admin allows it. */
export const mayPublish = (course: { takenOffAt: Date | null }) => course.takenOffAt === null;

export class NotAllowed extends Error {
  constructor() {
    super("This member may not do this");
  }
}

/** Whether this member may write courses and open for sessions. Being an admin doesn't make someone a mentor. */
export const isMentor = (member: Member | undefined) => member?.role === "mentor";

/** Stops anyone who isn't a mentor. */
export function mentorOnly(member: Member | undefined): asserts member is Member {
  if (!isMentor(member)) throw new NotAllowed();
}

/** Whether this member may ask to become a mentor. A mentor is one already, and an admin gives the role. */
export const mayApply = (member: Member | undefined) => member?.role === "student" && !member.isAdmin;

/** Stops anyone who can't ask to become a mentor. */
export function applicantOnly(member: Member | undefined): asserts member is Member {
  if (!mayApply(member)) throw new NotAllowed();
}

/** Stops anyone who isn't an admin. */
export function adminOnly(member: Member | undefined): asserts member is Member {
  if (member?.isAdmin !== true) throw new NotAllowed();
}
