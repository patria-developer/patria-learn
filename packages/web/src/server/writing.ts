/**
 * Everything an author reads or changes. Every function takes the member first and starts from `isMine`, so a course of
 * someone else is the same as one that isn't there. Writing is only for a mentor. Someone who no longer is one keeps the
 * list of their courses, and can unpublish and delete them. Who may do what: `permissions.ts`.
 */
import { coverKinds } from "@patria/platform-kit/parts/course-cover";
import { and, asc, count, desc, eq, getTableColumns, inArray, isNull, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { emptyLesson, isImageId, storable } from "../lesson-json";
import { limits } from "../limits";
import { cleanLine } from "../text";
import { coverPicture, placing } from "./cover";
import { db } from "./db";
import { chapters, courses, images, lessons, members, topics } from "./db/schema";
import { isMine, mayPublish, mentorOnly, type Member } from "./permissions";
import { missing } from "./readable";

/** Why nothing was changed. The pages turn these into words. */
export type Refusal =
  /** Not there, or not theirs. */
  | "gone"
  /** Not what the form can send: empty, too long, or something that isn't in this course. */
  | "invalid"
  /** The lesson's text is over `limits.lessonBytes`. */
  | "too-long"
  /** Saved from somewhere else since this page was opened. */
  | "changed"
  /** A published course is only saved by hand. */
  | "published"
  /** Readers would be left without a lesson to read, or without a description. */
  | "nothing-to-read"
  | "taken-off"
  | "too-many";
export type Answer<Result = object> = ({ ok: true } & Result) | { ok: false; why: Refusal };

/** Undoes everything a transaction did, and tells the page why. */
class Refused extends Error {
  constructor(readonly why: Refusal) {
    super(why);
  }
}
type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];

async function change<Result extends object>(work: (tx: Tx) => Promise<Result>): Promise<Answer<Result>> {
  try {
    return { ok: true, ...(await db().transaction(work)) };
  } catch (error) {
    if (error instanceof Refused) return { ok: false, why: error.why };
    throw error;
  }
}
/** A change that only a mentor may make. */
async function write<Result extends object>(member: Member, work: (tx: Tx) => Promise<Result>) {
  mentorOnly(member);
  return change(work);
}
function valid<Shape extends z.ZodType>(shape: Shape, value: unknown): z.output<Shape> {
  const { success, data } = shape.safeParse(value);
  if (!success) throw new Refused("invalid");
  return data;
}

const id = z.int().positive().max(2_147_483_647);
const title = z.string().transform(cleanLine).pipe(z.string().min(1).max(limits.title));
/** No topic is `null` or nothing. Only a course that has none yet can be saved without one. */
const topic = id.nullish().transform((number) => number ?? null);
const details = z.object({
  title,
  description: z.string().transform(cleanLine).pipe(z.string().max(limits.description)),
  level: z.enum(courses.level.enumValues),
  topicId: topic,
  cover: z.enum(coverKinds),
});
/** A new course needs only its title. The rest is picked on the course's own page. */
const started = details.extend({ description: details.shape.description.default(""), level: details.shape.level.default("Beginner"), cover: details.shape.cover.default("indigo") });
const outline = z
  .array(z.object({ id: id.optional(), title, lessons: z.array(z.object({ id: id.optional(), title })) }))
  .max(limits.chaptersPerCourse)
  .refine((all) => all.reduce((sum, chapter) => sum + chapter.lessons.length, 0) <= limits.lessonsPerCourse);
/** How a page saves. `revision` is the one it started from, and `save` is a new id for each try to save something new. */
export const saving = z.object({ revision: z.int().nonnegative(), save: z.string().regex(/^[\w-]{8,64}$/), by: z.enum(["itself", "hand"]) });

/** Any finite number, brought inside the limits. */
const within = ([least, most]: readonly [number, number]) => z.number().transform((number) => Math.min(most, Math.max(least, number)));
const coverChoice = z.object({
  cover: details.shape.cover,
  picture: z.object({ id: z.string().refine(isImageId), across: within(placing.across), down: within(placing.down), zoom: within(placing.zoom) }).nullable(),
});

export type CoverChoice = z.input<typeof coverChoice>;
export type CourseDetails = z.input<typeof details>;
export type NewCourse = z.input<typeof started>;
export type Outline = z.input<typeof outline>;
export type Saving = z.input<typeof saving>;

/** Takes the course for this change alone. Two saves at the same moment go one after the other. */
async function take(tx: Tx, member: Member, courseId: unknown) {
  const { data: number } = id.safeParse(courseId);
  if (number === undefined) throw new Refused("gone");
  const [course] = await tx.select().from(courses).where(and(isMine(member), eq(courses.id, number))).for("update");
  if (!course) throw new Refused("gone");
  return course;
}

/** These pictures leave their lesson: cut, and maybe pasted somewhere else tomorrow. The nightly cleanup counts from now. */
async function leaving(tx: Tx, member: Member, pictures: string[] | SQL) {
  if (!Array.isArray(pictures)) pictures = (await tx.select({ image: sql<string>`unnest(${lessons.images})` }).from(lessons).where(pictures)).map(({ image }) => image);
  if (pictures.length) await tx.update(images).set({ lastUsedAt: new Date() }).where(and(inArray(images.id, pictures), eq(images.memberId, member.id)));
}

async function outlineOf(tx: Pick<Tx, "select">, courseId: number) {
  const rows = await tx
    .select({ id: chapters.id, title: chapters.title, position: chapters.position, lesson: { id: lessons.id, title: lessons.title, empty: lessons.empty, position: lessons.position } })
    .from(chapters)
    .leftJoin(lessons, eq(lessons.chapterId, chapters.id))
    .where(eq(chapters.courseId, courseId))
    .orderBy(asc(chapters.position), asc(chapters.id), asc(lessons.position), asc(lessons.id));
  const found = new Map<number, { id: number; title: string; position: number; lessons: NonNullable<(typeof rows)[number]["lesson"]>[] }>();
  for (const { lesson, ...chapter } of rows) {
    if (!found.has(chapter.id)) found.set(chapter.id, { ...chapter, lessons: [] });
    if (lesson) found.get(chapter.id)!.lessons.push(lesson);
  }
  return [...found.values()];
}
const withoutPositions = (all: Awaited<ReturnType<typeof outlineOf>>) =>
  all.map((chapter) => ({ id: chapter.id, title: chapter.title, lessons: chapter.lessons.map(({ id, title, empty }) => ({ id, title, empty })) }));

/** A published course always has something to read. Checked after a change, so the change is undone when it isn't so. */
async function staysReadable(tx: Tx, course: { id: number; status: string; description: string }) {
  if (course.status !== "published") return;
  const { description, lesson } = await missing(tx, course);
  if (description || lesson) throw new Refused("nothing-to-read");
}

/** A topic they can pick has to be there, and shown. A course keeps one that was hidden later. */
async function pickable(tx: Tx, topicId: number) {
  const [topic] = await tx.select({ hidden: topics.hidden }).from(topics).where(eq(topics.id, topicId));
  if (!topic || topic.hidden) throw new Refused("invalid");
}

/** Makes a draft. */
export const createCourse = (member: Member, input: NewCourse) =>
  write(member, async (tx) => {
    const about = valid(started, input);
    if (about.topicId !== null) await pickable(tx, about.topicId);
    // One after the other, or two at the same moment would both count the same courses.
    await tx.select({ id: members.id }).from(members).where(eq(members.id, member.id)).for("update");
    const [mine] = await tx.select({ total: count() }).from(courses).where(isMine(member));
    if (mine!.total >= limits.coursesPerMember) throw new Refused("too-many");
    const [made] = await tx.insert(courses).values({ ...about, authorId: member.id, authorName: member.name }).returning({ id: courses.id, title: courses.title });
    return { course: made! };
  });

const stateOf = (course: { status: (typeof courses.$inferSelect)["status"]; takenOffAt: Date | null }) => ({ status: course.status, takenOff: course.takenOffAt !== null });

/** The member's courses, the last changed first. */
export async function myCourses(member: Member) {
  const all = await db()
    .select({ id: courses.id, title: courses.title, status: courses.status, takenOffAt: courses.takenOffAt, updatedAt: courses.updatedAt, cover: courses.cover, picture: coverPicture })
    .from(courses)
    .where(isMine(member))
    .orderBy(desc(courses.updatedAt), desc(courses.id));
  return all.map(({ takenOffAt, ...course }) => ({ ...course, ...stateOf({ ...course, takenOffAt }) }));
}

/** Whether there is anything on their "My courses". */
export const hasCourses = async (member: Member) => (await db().select({ id: courses.id }).from(courses).where(isMine(member)).limit(1)).length > 0;

/** One of the member's courses with all its chapters and lessons, or undefined. */
export async function myCourse(member: Member, courseId: number) {
  mentorOnly(member);
  if (!id.safeParse(courseId).success) return undefined;
  const [course] = await db().select({ ...getTableColumns(courses), picture: coverPicture }).from(courses).where(and(isMine(member), eq(courses.id, courseId)));
  if (!course) return undefined;
  const { title, description, level, topicId, cover, revision } = course;
  return { id: course.id, details: { title, description, level, topicId, cover }, picture: course.picture, outline: withoutPositions(await outlineOf(db(), course.id)), revision, missing: await missing(db(), course), ...stateOf(course) };
}

/** A lesson of one of the member's courses, or undefined. */
export async function myLesson(member: Member, courseId: number, lessonId: number) {
  mentorOnly(member);
  if (!id.safeParse(courseId).success || !id.safeParse(lessonId).success) return undefined;
  const [found] = await db()
    .select({ course: { id: courses.id, title: courses.title, status: courses.status, takenOffAt: courses.takenOffAt }, lesson: { id: lessons.id, title: lessons.title, body: lessons.body, revision: lessons.revision } })
    .from(lessons)
    .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
    .innerJoin(courses, eq(courses.id, chapters.courseId))
    .where(and(isMine(member), eq(courses.id, courseId), eq(lessons.id, lessonId)));
  return found && { course: { id: found.course.id, title: found.course.title, ...stateOf(found.course) }, lesson: found.lesson };
}

/**
 * Saves the details and the whole outline. Chapters and lessons with an id keep it, ones without get one, and ones that
 * are left out are deleted. The answer has the outline in the same order, so the page can take over the new ids.
 */
export const saveCourse = (member: Member, courseId: number, input: Saving & { details: CourseDetails; outline: Outline }) =>
  write(member, async (tx) => {
    const { revision, save, by } = valid(saving, input);
    const course = await take(tx, member, courseId);
    // Saved before, and only the answer got lost. When a lesson page has renamed something since, the outline isn't the one that was sent.
    if (course.lastSave === save && course.revision === revision + 1) return { revision: course.revision, outline: withoutPositions(await outlineOf(tx, course.id)) };
    if (course.status === "published" && by !== "hand") throw new Refused("published");
    if (course.revision !== revision) throw new Refused("changed");
    const about = valid(details, input.details);
    const wanted = valid(outline, input.outline);
    if (about.topicId !== course.topicId) {
      // A topic that was picked can be changed, not taken away.
      if (about.topicId === null) throw new Refused("invalid");
      await pickable(tx, about.topicId);
    }

    const now = await outlineOf(tx, course.id);
    const oldChapters = new Map(now.map((chapter) => [chapter.id, chapter]));
    const oldLessons = new Map(now.flatMap((chapter) => chapter.lessons.map((lesson) => [lesson.id, { ...lesson, chapterId: chapter.id }])));
    // An id has to be in this course, and only once. `delete` says whether it was still there.
    const keptChapters = wanted.flatMap((chapter) => (chapter.id === undefined ? [] : [chapter.id]));
    const keptLessons = wanted.flatMap((chapter) => chapter.lessons.flatMap((lesson) => (lesson.id === undefined ? [] : [lesson.id])));
    const goneChapters = new Set(oldChapters.keys());
    const goneLessons = new Set(oldLessons.keys());
    if (!keptChapters.every((one) => goneChapters.delete(one)) || !keptLessons.every((one) => goneLessons.delete(one))) throw new Refused("invalid");

    for (const [position, chapter] of wanted.entries()) {
      let chapterId = chapter.id;
      if (chapterId === undefined) {
        const [made] = await tx.insert(chapters).values({ courseId: course.id, title: chapter.title, position }).returning({ id: chapters.id });
        chapterId = made!.id;
      } else {
        const old = oldChapters.get(chapterId)!;
        if (old.title !== chapter.title || old.position !== position) await tx.update(chapters).set({ title: chapter.title, position }).where(eq(chapters.id, chapterId));
      }
      for (const [place, lesson] of chapter.lessons.entries()) {
        if (lesson.id === undefined) {
          await tx.insert(lessons).values({ chapterId, title: lesson.title, position: place, body: emptyLesson, empty: true });
          continue;
        }
        const old = oldLessons.get(lesson.id)!;
        if (old.title === lesson.title && old.position === place && old.chapterId === chapterId) continue;
        // A page that has this lesson open shows its title, so it has to notice.
        const renamed = old.title === lesson.title ? {} : { revision: sql`${lessons.revision} + 1` };
        await tx.update(lessons).set({ chapterId, title: lesson.title, position: place, ...renamed }).where(eq(lessons.id, lesson.id));
      }
    }
    if (goneLessons.size) {
      await leaving(tx, member, inArray(lessons.id, [...goneLessons]));
      await tx.delete(lessons).where(inArray(lessons.id, [...goneLessons]));
    }
    // Lessons that moved have left their old chapter by now. Deleting a chapter deletes what is still in it.
    if (goneChapters.size) await tx.delete(chapters).where(inArray(chapters.id, [...goneChapters]));

    const [saved] = await tx
      .update(courses)
      .set({ ...about, revision: course.revision + 1, lastSave: save, updatedAt: new Date() })
      .where(eq(courses.id, course.id))
      .returning();
    await staysReadable(tx, saved!);
    return { revision: saved!.revision, outline: withoutPositions(await outlineOf(tx, course.id)) };
  });

/** Saves a lesson's title and text. */
export const saveLesson = (member: Member, courseId: number, lessonId: number, input: Saving & { title: string; body: unknown }) =>
  write(member, async (tx) => {
    const { revision, save, by } = valid(saving, input);
    const course = await take(tx, member, courseId);
    const { data: number } = id.safeParse(lessonId);
    if (number === undefined) throw new Refused("gone");
    const [lesson] = await tx
      .select({ title: lessons.title, revision: lessons.revision, lastSave: lessons.lastSave, images: lessons.images })
      .from(lessons)
      .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
      .where(and(eq(chapters.courseId, course.id), eq(lessons.id, number)));
    if (!lesson) throw new Refused("gone");
    // Saved before, and only the answer got lost. The page gets the revision of that save, so it still notices a later one.
    if (lesson.lastSave === save) return { revision: revision + 1 };
    if (course.status === "published" && by !== "hand") throw new Refused("published");
    if (lesson.revision !== revision) throw new Refused("changed");
    const name = valid(title, input.title);
    const text = storable(input.body);
    if (text === "too-long") throw new Refused("too-long");
    if (text === "not-a-lesson") throw new Refused("invalid");

    await leaving(tx, member, lesson.images.filter((image) => !text.images.includes(image)));
    await tx.update(lessons).set({ title: name, ...text, revision: revision + 1, lastSave: save }).where(eq(lessons.id, number));
    // The course page shows the title too. Without this, one that is still open would put the old one back.
    const renamed = name === lesson.title ? {} : { revision: course.revision + 1 };
    await tx.update(courses).set({ ...renamed, updatedAt: new Date() }).where(eq(courses.id, course.id));
    await staysReadable(tx, course);
    return { revision: revision + 1 };
  });

/**
 * Saves the cover: which default one, and the author's own picture with where it sits, or `null` for none. The picture was
 * uploaded before, like one for a lesson. Readers of a published course see nothing of it until this, and it saves such a
 * course only by hand.
 */
export const saveCover = (member: Member, courseId: number, input: Saving & CoverChoice) =>
  write(member, async (tx) => {
    const { revision, save, by } = valid(saving, input);
    const course = await take(tx, member, courseId);
    const now = async () => (await tx.select({ picture: coverPicture }).from(courses).where(eq(courses.id, course.id)))[0]!.picture;
    // Saved before, and only the answer got lost.
    if (course.lastSave === save && course.revision === revision + 1) return { revision: course.revision, picture: await now() };
    if (course.status === "published" && by !== "hand") throw new Refused("published");
    if (course.revision !== revision) throw new Refused("changed");
    const { cover, picture } = valid(coverChoice, input);
    if (picture) {
      // Their own, a picture and not a file, and held so the clean-up can't remove it before the course says that it shows it.
      const [own] = await tx.select({ id: images.id }).from(images).where(and(eq(images.id, picture.id), eq(images.memberId, member.id), isNull(images.kind))).for("update");
      if (!own) throw new Refused("invalid");
    }
    if (course.coverImage && course.coverImage !== picture?.id) await leaving(tx, member, [course.coverImage]);
    await tx
      .update(courses)
      .set({ cover, coverImage: picture?.id ?? null, coverAcross: picture?.across ?? 50, coverDown: picture?.down ?? 50, coverZoom: picture?.zoom ?? 1, revision: course.revision + 1, lastSave: save, updatedAt: new Date() })
      .where(eq(courses.id, course.id));
    return { revision: course.revision + 1, picture: await now() };
  });

/** Puts a course in the catalog. The date is that of the first time, so nobody can bring an old course back to the top. */
export const publish = (member: Member, courseId: number) =>
  write(member, async (tx) => {
    const course = await take(tx, member, courseId);
    if (!mayPublish(course)) throw new Refused("taken-off");
    if (course.topicId === null) throw new Refused("nothing-to-read");
    await staysReadable(tx, { ...course, status: "published" });
    await tx.update(courses).set({ status: "published", publishedAt: course.publishedAt ?? new Date() }).where(eq(courses.id, course.id));
    return {};
  });

/** Takes a course off the catalog. Its author can publish it again. */
export const unpublish = (member: Member, courseId: number) =>
  change(async (tx) => {
    const course = await take(tx, member, courseId);
    if (course.status === "published") await tx.update(courses).set({ status: "unpublished" }).where(eq(courses.id, course.id));
    return {};
  });

/** Deletes a course with its chapters and lessons, for good. */
export const deleteCourse = (member: Member, courseId: number) =>
  change(async (tx) => {
    const course = await take(tx, member, courseId);
    await leaving(tx, member, inArray(lessons.chapterId, tx.select({ id: chapters.id }).from(chapters).where(eq(chapters.courseId, course.id))));
    if (course.coverImage) await leaving(tx, member, [course.coverImage]);
    await tx.delete(courses).where(eq(courses.id, course.id));
    return {};
  });
