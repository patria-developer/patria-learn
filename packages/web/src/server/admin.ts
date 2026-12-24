/** Everything an admin reads or changes. Every function takes the member first and refuses anyone who isn't an admin. */
import { and, asc, count, desc, eq, isNotNull, max, ne, or, sql, type SQL } from "drizzle-orm";
import { limits } from "../limits";
import { cleanLine } from "../text";
import { has, searchable, wordsOf } from "./courses";
import { db } from "./db";
import { courses, topics } from "./db/schema";
import { adminOnly, type Member } from "./permissions";

export const coursesPerAdminPage = 20;

/** Published courses with these words in the title or the author's name, the newest first. A page past the end shows the last one. */
export async function newestCourses(member: Member | undefined, page = 1, search = "") {
  adminOnly(member);
  const words = wordsOf(search).map((word) => or(has(searchable(sql`${courses.title}`), word), has(searchable(sql`${courses.authorName}`), word)));
  const published = and(eq(courses.status, "published"), ...words)!;
  const at = await pageOf(published, page);
  const list = await db()
    .select({ id: courses.id, title: courses.title, author: courses.authorName, publishedAt: courses.publishedAt })
    .from(courses)
    .where(published)
    .orderBy(desc(courses.publishedAt), desc(courses.id))
    .limit(coursesPerAdminPage)
    .offset((at.page - 1) * coursesPerAdminPage);
  return { courses: list, ...at };
}

/** The courses an admin took off, the last one first. */
export async function takenOffCourses(member: Member | undefined, page = 1) {
  adminOnly(member);
  const takenOff = isNotNull(courses.takenOffAt);
  const at = await pageOf(takenOff, page);
  const list = await db()
    .select({ id: courses.id, title: courses.title, author: courses.authorName, takenOffAt: courses.takenOffAt })
    .from(courses)
    .where(takenOff)
    .orderBy(desc(courses.takenOffAt), desc(courses.id))
    .limit(coursesPerAdminPage)
    .offset((at.page - 1) * coursesPerAdminPage);
  return { courses: list, ...at };
}

/** Which page of these courses to show, and how many there are. For a page that isn't there: the closest one. */
async function pageOf(which: SQL, asked: number) {
  const [found] = await db().select({ total: count() }).from(courses).where(which);
  const pageCount = Math.max(1, Math.ceil(found!.total / coursesPerAdminPage));
  return { page: Math.min(Math.max(1, Number.isInteger(asked) ? asked : 1), pageCount), pageCount };
}

/** Takes a published course off the catalog. Its author can't publish it again until an admin allows it. False when it isn't published any more. */
export async function takeOff(member: Member | undefined, courseId: number) {
  adminOnly(member);
  const changed = await db().update(courses).set({ status: "unpublished", takenOffAt: sql`now()` }).where(and(eq(courses.id, courseId), eq(courses.status, "published"))).returning({ id: courses.id });
  return changed.length > 0;
}

/**
 * Lets the author of a course that was taken off publish it again. It isn't published by this: the author may have changed
 * it since, saved by itself and half written, and an admin can't read it. False when it isn't taken off any more.
 */
export async function allowAgain(member: Member | undefined, courseId: number) {
  adminOnly(member);
  const changed = await db().update(courses).set({ takenOffAt: null }).where(and(eq(courses.id, courseId), isNotNull(courses.takenOffAt))).returning({ id: courses.id });
  return changed.length > 0;
}

/** Every topic, the hidden ones too. */
export async function allTopics(member: Member | undefined) {
  adminOnly(member);
  return db()
    .select({ id: topics.id, name: topics.name, hidden: topics.hidden, courses: count(courses.id) })
    .from(topics)
    .leftJoin(courses, and(eq(courses.topicId, topics.id), eq(courses.status, "published")))
    .groupBy(topics.id)
    .orderBy(asc(topics.position), asc(topics.name));
}

export type TopicAnswer = "done" | "gone" | "no-name" | "too-long" | "taken" | "last-one";

/** The cleaned name, or what is wrong with it. Two topics whose names differ only in capitals would look like a mistake. */
async function nameFor(wanted: unknown, except = 0): Promise<{ name: string } | { problem: TopicAnswer }> {
  const name = typeof wanted === "string" ? cleanLine(wanted) : "";
  if (!name) return { problem: "no-name" };
  if (name.length > limits.topic) return { problem: "too-long" };
  const [same] = await db().select({ id: topics.id }).from(topics).where(and(sql`lower(${topics.name}) = lower(${name})`, ne(topics.id, except)));
  return same ? { problem: "taken" } : { name };
}

/** Adds a topic at the end of the list. */
export async function addTopic(member: Member | undefined, wanted: unknown): Promise<TopicAnswer> {
  adminOnly(member);
  const checked = await nameFor(wanted);
  if ("problem" in checked) return checked.problem;
  const [last] = await db().select({ position: max(topics.position) }).from(topics);
  const added = await db().insert(topics).values({ name: checked.name, position: (last?.position ?? 0) + 10 }).onConflictDoNothing().returning({ id: topics.id });
  return added.length ? "done" : "taken";
}

export async function renameTopic(member: Member | undefined, topicId: number, wanted: unknown): Promise<TopicAnswer> {
  adminOnly(member);
  const checked = await nameFor(wanted, topicId);
  if ("problem" in checked) return checked.problem;
  const changed = await db().update(topics).set({ name: checked.name }).where(eq(topics.id, topicId)).returning({ id: topics.id });
  return changed.length ? "done" : "gone";
}

/** A hidden topic can't be picked and isn't in the filter. Its courses stay. One topic always stays, or nobody could write a course. */
export async function hideTopic(member: Member | undefined, topicId: number, hidden: boolean): Promise<TopicAnswer> {
  adminOnly(member);
  return db().transaction(async (tx) => {
    const all = await tx.select({ id: topics.id, hidden: topics.hidden }).from(topics).for("update");
    if (!all.some((topic) => topic.id === topicId)) return "gone";
    if (hidden && !all.some((topic) => !topic.hidden && topic.id !== topicId)) return "last-one";
    await tx.update(topics).set({ hidden }).where(eq(topics.id, topicId));
    return "done";
  });
}
