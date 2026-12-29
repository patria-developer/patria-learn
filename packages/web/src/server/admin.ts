/** Everything an admin reads or changes. Every function takes the member first and refuses anyone who isn't an admin. */
import { and, asc, count, desc, eq, isNotNull, max, ne, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { limits } from "../limits";
import { cleanLine } from "../text";
import { byName, has, searchable, wordsOf } from "./courses";
import { coverPicture, type CoverPicture } from "./cover";
import { db } from "./db";
import { courses, members, mentorApplications, topics } from "./db/schema";
import { adminOnly, type Member } from "./permissions";

/** How many more a list shows with each step. */
export const perAdminPage = 20;

/**
 * The two lists an admin has. A draft, or a course that its author unpublished, is in neither: an admin may not read it.
 * `when` is what "newest" goes by.
 */
const lists = {
  published: { which: eq(courses.status, "published"), when: courses.publishedAt },
  "taken-off": { which: isNotNull(courses.takenOffAt), when: courses.takenOffAt },
};
export type AdminList = keyof typeof lists;
export const adminOrders = ["newest", "title", "author"] as const;
export type AdminOrder = (typeof adminOrders)[number];

/** The courses of a list with every word in the title or the author's name. */
const matching = (list: AdminList, search: string) =>
  and(lists[list].which, ...wordsOf(search).map((word) => or(has(searchable(sql`${courses.title}`), word), has(searchable(sql`${courses.authorName}`), word))))!;

/** Some rows of a list. Courses with the same title or author are the newest first. */
function rows(list: AdminList, search: string, order: AdminOrder, limit: number) {
  const title = byName(searchable(sql`${courses.title}`));
  const first = order === "title" ? [title] : order === "author" ? [byName(searchable(sql`${courses.authorName}`)), title] : [];
  return db()
    .select({
      id: courses.id,
      title: courses.title,
      author: courses.authorName,
      topic: { id: topics.id, name: topics.name },
      cover: courses.cover,
      // Only a published course's own picture can be loaded by someone who is not its author, so only that list names it.
      picture: sql<CoverPicture | null>`case when ${courses.status} = 'published' then ${coverPicture} end`,
      publishedAt: courses.publishedAt,
      takenOffAt: courses.takenOffAt,
    })
    .from(courses)
    .innerJoin(topics, eq(topics.id, courses.topicId))
    .where(matching(list, search))
    .orderBy(...first, desc(lists[list].when), desc(courses.id))
    .limit(limit);
}

/**
 * The first courses of a list, for "Show more": `steps` times 20 of them. `found` is how many the search has, `total` how
 * many the list has without it, and `steps` how many steps are shown, never more than there are. An order it doesn't know
 * is "newest".
 */
export async function adminCourses(member: Member | undefined, list: AdminList, { search = "", order = "newest", steps = 1 }: { search?: string; order?: AdminOrder; steps?: number } = {}) {
  adminOnly(member);
  const [found, total] = await Promise.all([howMany(matching(list, search)), howMany(lists[list].which)]);
  const shown = within(steps, found);
  return { courses: await rows(list, search, order, shown * perAdminPage), found, total, steps: shown };
}

const howMany = async (which: SQL) => (await db().select({ total: count() }).from(courses).where(which))[0]!.total;
const pagesFor = (total: number) => Math.max(1, Math.ceil(total / perAdminPage));
/** The closest page there is to the one asked for. */
const within = (asked: number, total: number) => Math.min(Math.max(1, Number.isInteger(asked) ? asked : 1), pagesFor(total));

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

const waiting = eq(mentorApplications.status, "pending");

/** How many people wait for an answer. */
export async function howManyWait(member: Member | undefined) {
  adminOnly(member);
  return db().$count(mentorApplications, waiting);
}

/** The first applications that wait, whoever asked first on top. */
export async function waitingApplications(member: Member | undefined, steps = 1) {
  const found = await howManyWait(member);
  const shown = within(steps, found);
  const applications = await db()
    .select({
      id: mentorApplications.id,
      name: members.name,
      headline: mentorApplications.headline,
      bio: mentorApplications.bio,
      expertise: mentorApplications.expertise,
      portfolioUrl: mentorApplications.portfolioUrl,
      sentAt: mentorApplications.createdAt,
    })
    .from(mentorApplications)
    .innerJoin(members, eq(members.id, mentorApplications.memberId))
    .where(waiting)
    .orderBy(asc(mentorApplications.createdAt), asc(mentorApplications.id))
    .limit(shown * perAdminPage);
  return { applications, found, steps: shown };
}

const applicationAnswer = z.object({ answer: z.enum(["approved", "declined"]), note: z.string().default("").transform(cleanLine).pipe(z.string().max(limits.adminNote)) });
export type ApplicationAnswer = z.input<typeof applicationAnswer>;

/**
 * Answers an application. A yes makes its member a mentor in the same transaction, so there is never one without the
 * other. The same answer again by the same admin is fine: the first one got lost on its way back.
 */
export async function answerApplication(member: Member | undefined, applicationId: number, input: unknown): Promise<{ ok: true } | { ok: false; why: "gone" | "changed" | "invalid" }> {
  adminOnly(member);
  const { success, data } = applicationAnswer.safeParse(input);
  if (!success) return { ok: false, why: "invalid" };
  return db().transaction(async (tx) => {
    const [asked] = await tx.select({ memberId: mentorApplications.memberId }).from(mentorApplications).where(eq(mentorApplications.id, applicationId));
    // The member first, as everything that changes a role does, so no two of them can wait for each other.
    if (!asked || !(await holdMember(tx, asked.memberId))) return { ok: false, why: "gone" };
    const [answered] = await tx
      .update(mentorApplications)
      .set({ status: data.answer, reviewNote: data.note, reviewedBy: member.id, reviewedAt: sql`now()` })
      .where(and(eq(mentorApplications.id, applicationId), waiting))
      .returning({ id: mentorApplications.id });
    if (!answered) {
      const same = and(eq(mentorApplications.id, applicationId), eq(mentorApplications.status, data.answer), eq(mentorApplications.reviewNote, data.note), eq(mentorApplications.reviewedBy, member.id));
      return (await tx.$count(mentorApplications, same)) ? { ok: true } : { ok: false, why: "changed" };
    }
    if (data.answer === "approved") await tx.update(members).set({ role: "mentor" }).where(eq(members.id, asked.memberId));
    return { ok: true };
  });
}

type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];
/** Keeps a member as they are until this change is done. False when they aren't there. */
const holdMember = async (tx: Tx, memberId: string) => (await tx.select({ id: members.id }).from(members).where(eq(members.id, memberId)).for("update")).length > 0;

/**
 * Members by name. Without a search only the mentors. `published` is how many courses of theirs anyone can read: what
 * else they have is theirs to know.
 */
export async function adminMembers(member: Member | undefined, { search = "", steps = 1 }: { search?: string; steps?: number } = {}) {
  adminOnly(member);
  const name = searchable(sql`${members.name}`);
  const words = wordsOf(search);
  const which = words.length ? and(...words.map((word) => has(name, word)))! : eq(members.role, "mentor");
  const found = await db().$count(members, which);
  const shown = within(steps, found);
  const people = await db()
    .select({ id: members.id, name: members.name, role: members.role, joinedAt: members.createdAt, published: count(courses.id) })
    .from(members)
    .leftJoin(courses, and(eq(courses.authorId, members.id), eq(courses.status, "published")))
    .where(which)
    .groupBy(members.id)
    .orderBy(byName(name), asc(members.createdAt), asc(members.id))
    .limit(shown * perAdminPage);
  return { members: people, found, steps: shown };
}

/**
 * Makes a member a mentor, or a student again. It counts from their next request on. An application of theirs that waits
 * is answered by the first. False when they aren't there any more.
 */
export async function giveRole(member: Member | undefined, memberId: string, role: Member["role"]) {
  adminOnly(member);
  return db().transaction(async (tx) => {
    if (!(await holdMember(tx, memberId))) return false;
    await tx.update(members).set({ role }).where(eq(members.id, memberId));
    if (role === "mentor") await tx.update(mentorApplications).set({ status: "approved", reviewedBy: member.id, reviewedAt: sql`now()` }).where(and(eq(mentorApplications.memberId, memberId), waiting));
    return true;
  });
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
