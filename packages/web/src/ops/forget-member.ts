/**
 * `ops forget-member <email> [--yes]`: deletes a member with their courses, pictures, files, applications to become a
 * mentor, page as a mentor, saved courses, finished lessons, notes, bookmarks, sessions and sign-in accounts. Without
 * `--yes` it only shows what would go. On a server: `bun run server forget-member …`.
 *
 * The rows go first, in one transaction, and the files after them. Which files are still to go is written down in that
 * same transaction, so running it again after a crash finishes it, also when the member's row is already gone. The
 * note is a row of `verifications`: the one table for short-lived things, which backups leave empty.
 */
import { and, eq, isNotNull, ne, sql } from "drizzle-orm";
import { db } from "../server/db";
import { courses, finishedLessons, images, lessonNotes, members, mentorApplications, mentorProfiles, savedCourses, verifications } from "../server/db/schema";
import { deleteFiles } from "../server/image-cleanup";

const megabytes = (bytes: number) => `${(bytes / 1_000_000).toFixed(1)} MB`;
const many = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
const noteOf = (email: string) => `forget-member:${email}`;
const backups = "Backups keep what was deleted for up to 30 days, and restoring one of them brings it back.";

/** Deletes the files of rows that are gone, and then the note about them. */
async function finishFiles(email: string) {
  const notes = await db().select().from(verifications).where(eq(verifications.identifier, noteOf(email)));
  let gone = 0;
  for (const note of notes) {
    const ids = JSON.parse(note.value) as string[];
    const left = await deleteFiles(ids);
    if (left) throw new Error(`The member's data is deleted, but ${many(left, "stored file")} couldn't be deleted from the image storage. Run the same command again.`);
    await db().delete(verifications).where(eq(verifications.id, note.id));
    gone += ids.length;
  }
  return gone;
}

export async function forgetMember(address = "", flag?: string): Promise<string> {
  const email = address.trim().toLowerCase();
  if (!email.includes("@") || (flag !== undefined && flag !== "--yes")) throw new Error("Run it as: forget-member someone@example.org [--yes]");
  const yes = flag === "--yes";

  const [member] = await db().select().from(members).where(sql`lower(${members.email}) = ${email}`);
  const unfinished = await db().select({ value: verifications.value }).from(verifications).where(eq(verifications.identifier, noteOf(email)));
  if (!member) {
    if (!unfinished.length) throw new Error(`No member has the address ${email}. Nothing was deleted.`);
    const files = unfinished.reduce((sum, note) => sum + (JSON.parse(note.value) as string[]).length, 0);
    if (!yes) return `This member was deleted, but up to ${many(files, "stored file")} of theirs may still be there. Add --yes to delete them.`;
    await finishFiles(email);
    return `Finished: the stored files of ${email} are deleted.\n${backups}`;
  }

  const theirs = await db().select({ title: courses.title, status: courses.status, takenOffAt: courses.takenOffAt }).from(courses).where(eq(courses.authorId, member.id)).orderBy(courses.id);
  const uploads = await db().select({ bytes: images.bytes, kind: images.kind }).from(images).where(eq(images.memberId, member.id));
  const applications = await db().$count(mentorApplications, eq(mentorApplications.memberId, member.id));
  const page = await db().$count(mentorProfiles, eq(mentorProfiles.memberId, member.id));
  const saved = await db().$count(savedCourses, eq(savedCourses.memberId, member.id));
  const finished = await db().$count(finishedLessons, eq(finishedLessons.memberId, member.id));
  // An emptied note is no note any more, though its row is still there.
  const notes = await db().$count(lessonNotes, and(eq(lessonNotes.memberId, member.id), ne(lessonNotes.text, "")));
  const bookmarks = await db().$count(lessonNotes, and(eq(lessonNotes.memberId, member.id), isNotNull(lessonNotes.bookmarkedAt)));
  const line = (name: string, those: typeof uploads) => `${name}: ${those.length}, ${megabytes(those.reduce((sum, one) => sum + one.bytes, 0))}`;
  const list = [
    `Member: ${member.name} <${member.email}>`,
    `Courses: ${theirs.length}`,
    ...theirs.map((course) => `  - ${course.title} (${course.takenOffAt ? "taken off by an admin" : course.status})`),
    line("Pictures", uploads.filter((one) => one.kind === null)),
    line("Files", uploads.filter((one) => one.kind !== null)),
    `Applications to become a mentor: ${applications}`,
    `Page as a mentor: ${page ? "yes" : "no"}`,
    `Saved courses: ${saved}`,
    `Finished lessons: ${finished}`,
    `Notes under lessons: ${notes}`,
    `Bookmarks: ${bookmarks}`,
  ].join("\n");
  if (!yes) return `${list}\n\nNothing was deleted. Add --yes to delete all of this, with their sign-ins.\n${backups}`;

  await finishFiles(email);
  await db().transaction(async (tx) => {
    // Holds off an upload or a new course of this member until the member is gone, and then it is refused.
    await tx.select({ id: members.id }).from(members).where(eq(members.id, member.id)).for("update");
    // Chapters and lessons go with their course. Sessions, accounts, applications, their page, and what they saved, finished and noted go with the member,
    // and an application that they answered as an admin stays, without their name.
    await tx.delete(courses).where(eq(courses.authorId, member.id));
    const gone = await tx.delete(images).where(eq(images.memberId, member.id)).returning({ id: images.id });
    if (gone.length) {
      await tx.insert(verifications).values({ id: `forget:${member.id}`, identifier: noteOf(email), value: JSON.stringify(gone.map((one) => one.id)), expiresAt: new Date("9999-01-01") });
    }
    await tx.delete(members).where(eq(members.id, member.id));
  });
  await finishFiles(email);
  return `${list}\n\nDeleted.\n${backups}`;
}
