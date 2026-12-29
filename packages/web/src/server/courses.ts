/**
 * Everything a public page may read. Every function here starts from `isPublished`, so none of them can return a draft
 * or an unpublished course. Pages read courses from this file and nowhere else.
 */
import { and, asc, count, desc, eq, inArray, isNotNull, ne, or, sql, type SQL } from "drizzle-orm";
import { cache } from "react";
import { authorFrom, lessonPath, type Sort } from "../address";
import { cleanSearch } from "../text";
import { coverPicture, type CoverPicture } from "./cover";
import { db } from "./db";
import { chapters, courses, finishedLessons, lessonNotes, lessons, savedCourses, topics } from "./db/schema";

const isPublished = eq(courses.status, "published");
/** Its author has started a lesson and not written anything yet. Readers don't see it. */
const hasWords = eq(lessons.empty, false);

export { cleanSearch };
export const coursesPerPage = 12;
export const levels = courses.level.enumValues;
export type Level = (typeof levels)[number];

/** An author's courses, or every course without one. What can't name a member names nobody, so it finds nothing. */
const writtenBy = (author: string | undefined) => (author === undefined ? undefined : eq(courses.authorId, authorFrom(author) ?? ""));

const summary = {
  id: courses.id,
  title: courses.title,
  description: courses.description,
  level: courses.level,
  topic: { id: topics.id, name: topics.name },
  cover: courses.cover,
  picture: coverPicture,
  author: courses.authorName,
  /** Names the author in an address: `catalogPath({ author: authorId })`. Null for a course that no member wrote. */
  authorId: courses.authorId,
};

/** Counted only for the courses on the page, except to sort by it. Joining every lesson of every course took 7 times as long. */
const lessonCount = sql<number>`(select count(*)::int from ${chapters} join ${lessons} on ${lessons.chapterId} = ${chapters.id} where ${chapters.courseId} = ${courses.id} and not ${lessons.empty})`;

/** Curved quotes are straight ones here: a phone types them by itself, and so may the author have. */
const curved = "‘’“”";
const plain = `''""`;
const straight = (words: string) => words.replace(/[‘’“”]/g, (sign) => plain[curved.indexOf(sign)]!);
export const searchable = (text: SQL) => sql`lower(translate(${text}, ${curved}, ${plain}))`;
export const has = (text: SQL, word: string) => sql`${text} like lower(${`%${word.replace(/[\\%_]/g, "\\$&")}%`})`;

/** As a dictionary does: É next to E. By itself the database puts it after Z. */
export const byName = (text: SQL) => sql`${text} collate "und-x-icu"`;

/** The words of a search. "&" between two words says nothing, but by itself it's what is looked for. */
export function wordsOf(search: string) {
  const all = [...new Set(straight(cleanSearch(search)).split(" ").filter(Boolean))];
  const some = all.filter((word) => !/^[\p{P}\p{Sm}\p{Sk}]+$/u.test(word));
  return some.length ? some : all;
}

/**
 * "css-grid?" is "css" and "grid", and "#git" is "git". Signs that a name can start or end with stay: ".NET", "C#", "C++",
 * "100%". A single letter next to something else is left out, because nearly every course has an "a": "A/B" is only itself.
 */
function partsOf(word: string) {
  const parts = word
    .split(/[\p{Pd}/,;:]/u)
    .map((part) => part.replace(/^(?:(?![.\\])[\p{P}\p{Sm}\p{Sk}]|\.{2,})+|(?:(?![#%+])[\p{P}\p{Sm}\p{Sk}])+$/gu, ""))
    .filter(Boolean);
  return parts.length > 1 ? parts.filter((part) => !/^[\p{Script=Latin}\d]$/u.test(part)) : parts;
}

/** At the start of a word, also behind a sign: “Git”, CSS/Git, Mini-Git. */
const starts = (text: SQL, word: string) => sql`${text} ~ lower(${`(^|[^[:alnum:]])${word.replace(/[!-/:-@[-`{-~]/g, "\\$&")}`})`;

/** Every word has to be somewhere, as it was typed or in its parts. */
const everyWord = (words: string[], somewhere: (word: string) => SQL) =>
  and(
    ...words.map((word) => {
      const parts = partsOf(word);
      return !parts.length || (parts.length === 1 && parts[0] === word) ? somewhere(word) : or(somewhere(word), and(...parts.map(somewhere)));
    }),
  );

/**
 * One page of the courses that have every word on their card or in the title of a lesson that readers see. The closest
 * first: words of its title start like these, then anything on its card, then only a lesson.
 *
 * The words of each course are gathered once, and then each word that is looked for is compared with them. Asking the
 * tables again for each word took 10 seconds for a search of 50 words among 5,000 courses.
 *
 * Each course of the page comes with the lesson its card can name, when a word is in the title of one that readers see:
 * the first with a word that the card doesn't have, and otherwise the first with any word.
 */
async function closest(words: string[], where: SQL | undefined, page: number, sort?: Sort) {
  const near = sql`case when ${everyWord(words, (word) => starts(sql`title`, word))} then 0 when ${everyWord(words, (word) => has(sql`card`, word))} then 1 else 2 end`;
  const order = { newest: sql`published desc`, title: byName(sql`title`), short: sql`amount = 0, amount` };
  const ordered = sql`${sort ? order[sort] : near}, published desc, id desc`;
  const terms = [...new Set(words.flatMap((word) => [word, ...partsOf(word)]))];
  const lessonHas = (term: string) => has(searchable(sql`numbered.title`), term);
  const { rows } = await db().execute<{ id: number; total: number; lesson: { id: number; title: string; number: number } | null }>(sql`
    ${gathered(where)}, found as (
      select id, card, count(*) over ()::int as total, row_number() over (order by ${ordered}) as place from texts where ${matches(words)}
      order by ${ordered}
      limit ${coursesPerPage} offset ${(page - 1) * coursesPerPage}
    )
    select found.id, found.total, to_json(named) as lesson from found left join lateral (
      select id, title, number from (
        select ${lessons.id} as id, ${lessons.title} as title,
          (row_number() over (order by ${chapters.position}, ${chapters.id}, ${lessons.position}, ${lessons.id}))::int as number
        from ${chapters} join ${lessons} on ${lessons.chapterId} = ${chapters.id}
        where ${chapters.courseId} = found.id and ${hasWords}
      ) as numbered
      where ${or(...terms.map(lessonHas))}
      order by ${or(...terms.map((term) => sql`(${lessonHas(term)} and not ${has(sql`found.card`, term)})`))} desc, number
      limit 1
    ) as named on true
    order by found.place`);
  return { ids: rows.map(({ id }) => id), lessons: new Map(rows.map(({ id, lesson }) => [id, lesson])), total: rows[0]?.total ?? 0 };
}

const matches = (words: string[]) => everyWord(words, (word) => sql`(${has(sql`card`, word)} or ${has(sql`titles`, word)})`);
/** `with texts as (…)`: the words of each course, and what courses are sorted and counted by. */
const gathered = (where: SQL | undefined) => sql`
    with outline as (
      select ${chapters.courseId} as course, string_agg(${lessons.title}, chr(10)) as titles, count(*)::int as amount
      from ${chapters} join ${lessons} on ${lessons.chapterId} = ${chapters.id} where not ${lessons.empty} group by 1
    ), texts as materialized (
      select ${courses.id} as id, ${courses.publishedAt} as published, ${courses.topicId} as topic, ${courses.level} as level, coalesce(outline.amount, 0) as amount,
        ${searchable(sql`${courses.title}`)} as title,
        ${searchable(sql`concat_ws(chr(10), ${courses.title}, ${courses.description}, ${courses.level}, ${courses.authorName}, ${topics.name})`)} as card,
        ${searchable(sql`coalesce(outline.titles, '')`)} as titles
      from ${courses} join ${topics} on ${topics.id} = ${courses.topicId} left join outline on outline.course = ${courses.id}
      where ${where}
    )`;

/** How many published courses with these words there are of each topic and level. Without words: how many at all. */
export async function countPublished(search = "", author?: string) {
  const words = wordsOf(search);
  const where = and(isPublished, writtenBy(author));
  if (!words.length) return db().select({ topicId: courses.topicId, level: courses.level, courses: count() }).from(courses).where(where).groupBy(courses.topicId, courses.level);
  const { rows } = await db().execute<{ topicId: number; level: Level; courses: number }>(
    sql`${gathered(where)} select topic as "topicId", level, count(*)::int as courses from texts where ${matches(words)} group by 1, 2`,
  );
  return rows;
}

/**
 * Whose courses these are, for the top of their list, or undefined when nothing of theirs is published. The name is the
 * one on their published courses.
 */
export async function publishedAuthor(author: string) {
  const [found] = await db()
    .select({ name: courses.authorName })
    .from(courses)
    .where(and(isPublished, writtenBy(author)))
    .orderBy(desc(courses.publishedAt), desc(courses.id))
    .limit(1);
  return found && { id: author, name: found.name };
}

/** The lesson a search matched in a course: its number among the lessons readers see, as on its own page. */
export type MatchedLesson = { id: number; title: string; number: number; href: string };

/** A card of the list. Only a search names a lesson. */
type Listed<Card> = Card & { lesson?: MatchedLesson };

type Asked = { author?: string; topicId?: number; level?: Level; search?: string; sort?: Sort; page?: number };

/** One page of the catalog, the newest first, or for a search the closest. A page past the end shows the last one. */
export async function listPublished({ author, topicId, level, search = "", sort, page = 1 }: Asked = {}) {
  const where = and(isPublished, writtenBy(author), topicId === undefined ? undefined : eq(courses.topicId, topicId), level && eq(courses.level, level));
  // Postgres refuses an offset with more digits than this gives.
  const asked = Math.min(Math.max(1, Number.isInteger(page) ? page : 1), Number.MAX_SAFE_INTEGER);
  const pages = (total: number) => Math.max(1, Math.ceil(total / coursesPerPage));
  const cards = () => db().select({ ...summary, lessonCount }).from(courses).innerJoin(topics, eq(topics.id, courses.topicId));

  const words = wordsOf(search);
  if (words.length) {
    let shown = asked;
    let found = await closest(words, where, shown, sort);
    if (!found.total && shown > 1) {
      // Past the end, or nothing at all. Only a page that has courses says how many there are.
      shown = pages((await closest(words, where, 1, sort)).total);
      found = await closest(words, where, shown, sort);
    }
    const { ids, total, lessons: named } = found;
    const list = ids.length ? await cards().where(and(isPublished, inArray(courses.id, ids))) : [];
    const withLesson = list
      .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
      .map((course): Listed<typeof course> => {
        const lesson = named.get(course.id);
        return lesson ? { ...course, lesson: { ...lesson, href: lessonPath(course, lesson) } } : course;
      });
    return { courses: withLesson, total, page: shown, pageCount: pages(total) };
  }

  const [found] = await db().select({ total: count() }).from(courses).innerJoin(topics, eq(topics.id, courses.topicId)).where(where);
  const total = found?.total ?? 0;
  const shown = Math.min(asked, pages(total));
  const list = await cards()
    .where(where)
    .orderBy(...(sort === "title" ? [byName(searchable(sql`${courses.title}`))] : sort === "short" ? [sql`nullif(${lessonCount}, 0) nulls last`] : []), desc(courses.publishedAt), desc(courses.id))
    .limit(coursesPerPage)
    .offset((shown - 1) * coursesPerPage);
  return { courses: list as Listed<(typeof list)[number]>[], total, page: shown, pageCount: pages(total) };
}

/** A published course with its chapters and lessons in order, or undefined. Chapters without lessons are left out. */
export const publishedCourse = cache(async (id: number) => {
  const [course] = await db().select(summary).from(courses).innerJoin(topics, eq(topics.id, courses.topicId)).where(and(isPublished, eq(courses.id, id)));
  if (!course) return undefined;
  const rows = await db()
    .select({ chapter: { id: chapters.id, title: chapters.title }, lesson: { id: lessons.id, title: lessons.title } })
    .from(chapters)
    .innerJoin(lessons, eq(lessons.chapterId, chapters.id))
    .where(and(eq(chapters.courseId, course.id), hasWords))
    .orderBy(asc(chapters.position), asc(chapters.id), asc(lessons.position), asc(lessons.id));
  return { ...course, chapters: outlined(rows), lessonCount: rows.length };
});

/** A lesson of a published course, with its place in it, or undefined when the course doesn't have it. */
export const publishedLesson = cache(async (courseId: number, lessonId: number) => {
  const course = await publishedCourse(courseId);
  const all = course?.chapters.flatMap((chapter) => chapter.lessons.map((lesson) => ({ ...lesson, chapter: chapter.title }))) ?? [];
  const index = all.findIndex((lesson) => lesson.id === lessonId);
  const lesson = all[index];
  if (!course || !lesson) return undefined;
  const [row] = await db().select({ body: lessons.body }).from(lessons).where(eq(lessons.id, lessonId));
  // Deleted between the two questions.
  if (!row) return undefined;
  return { course, lesson: { ...lesson, body: row.body, number: index + 1 }, previous: all[index - 1], next: all[index + 1] };
});

/** How many more saved courses the list shows with each step. */
export const savedPerStep = 20;

/** Lessons that readers see and this member finished. */
const finishedOf = sql`from ${chapters} join ${lessons} on ${lessons.chapterId} = ${chapters.id} join ${finishedLessons} on ${finishedLessons.lessonId} = ${lessons.id} and ${finishedLessons.memberId} = ${savedCourses.memberId} where ${chapters.courseId} = ${courses.id} and ${hasWords}`;
const finishedCount = sql<number>`(select count(*)::int ${finishedOf})`;
/** The first lesson they didn't finish, or null when there is none. */
const nextLesson = sql<{ id: number; title: string; number: number } | null>`(
  select json_build_object('id', id, 'title', title, 'number', number) from (
    select ${lessons.id} as id, ${lessons.title} as title,
      (row_number() over (order by ${chapters.position}, ${chapters.id}, ${lessons.position}, ${lessons.id}))::int as number
    from ${chapters} join ${lessons} on ${lessons.chapterId} = ${chapters.id}
    where ${chapters.courseId} = ${courses.id} and ${hasWords}
  ) as numbered
  where not exists (select 1 from ${finishedLessons} where ${finishedLessons.lessonId} = numbered.id and ${finishedLessons.memberId} = ${savedCourses.memberId})
  order by number limit 1)`;

/**
 * What a member saved, with how far they are. The one they saved or finished a lesson of last comes first. A course that
 * isn't published any more is left out, and not counted.
 */
export async function savedBy(memberId: string, steps = 1) {
  const where = and(isPublished, eq(savedCourses.memberId, memberId));
  const [{ found } = { found: 0 }] = await db().select({ found: count() }).from(savedCourses).innerJoin(courses, eq(courses.id, savedCourses.courseId)).where(where);
  const shown = Math.min(Math.max(1, Number.isInteger(steps) ? steps : 1), Math.max(1, Math.ceil(found / savedPerStep)));
  const list = await db()
    .select({ ...summary, lessonCount, savedAt: savedCourses.createdAt, finished: finishedCount, next: nextLesson })
    .from(savedCourses)
    .innerJoin(courses, eq(courses.id, savedCourses.courseId))
    .innerJoin(topics, eq(topics.id, courses.topicId))
    .where(where)
    .orderBy(desc(sql`greatest(${savedCourses.createdAt}, (select max(${finishedLessons.finishedAt}) ${finishedOf}))`), desc(savedCourses.courseId))
    .limit(shown * savedPerStep);
  return { courses: list, found, steps: shown };
}

export const notesPerStep = 20;
/** The most letters of a note that a list gets. Its lesson has all of it. */
const noteStart = 600;
type NotesAsked = { search?: string; course?: number; bookmarks?: boolean; steps?: number };

/**
 * A member's notes and bookmarks, the last one first, only of lessons that readers see. `found` is how many the search has,
 * `total` how many there are without it, and `among` the courses they are in, to pick from. A `course` that isn't one of them
 * is left aside.
 */
export async function notesOf(memberId: string, { search = "", course, bookmarks = false, steps = 1 }: NotesAsked = {}) {
  const mine = and(eq(lessonNotes.memberId, memberId), isPublished, hasWords, or(ne(lessonNotes.text, ""), isNotNull(lessonNotes.bookmarkedAt)));
  const text = searchable(sql`${lessonNotes.text} || ' ' || ${lessons.title} || ' ' || ${courses.title}`);
  const among = await db()
    .select({ id: courses.id, title: courses.title, count: count() })
    .from(lessonNotes)
    .innerJoin(lessons, eq(lessons.id, lessonNotes.lessonId))
    .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
    .innerJoin(courses, eq(courses.id, chapters.courseId))
    .where(mine)
    .groupBy(courses.id)
    .orderBy(byName(sql`${courses.title}`), courses.id);
  const only = among.find(({ id }) => id === course)?.id;
  const where = and(mine, only === undefined ? undefined : eq(courses.id, only), bookmarks ? isNotNull(lessonNotes.bookmarkedAt) : undefined, everyWord(wordsOf(search), (word) => has(text, word)));
  const rows = await db()
    .select({
      lesson: { id: lessons.id, title: lessons.title },
      course: { id: courses.id, title: courses.title },
      text: sql<string>`left(${lessonNotes.text}, ${noteStart})`,
      writtenAt: lessonNotes.updatedAt,
      bookmarkedAt: lessonNotes.bookmarkedAt,
      found: sql<number>`(count(*) over ())::int`,
    })
    .from(lessonNotes)
    .innerJoin(lessons, eq(lessons.id, lessonNotes.lessonId))
    .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
    .innerJoin(courses, eq(courses.id, chapters.courseId))
    .where(where)
    .orderBy(desc(sql`greatest(case when ${lessonNotes.text} <> '' then ${lessonNotes.updatedAt} end, ${lessonNotes.bookmarkedAt})`), desc(lessons.id))
    .limit(Math.max(1, Number.isInteger(steps) ? Math.min(steps, 1_000) : 1) * notesPerStep);
  const found = rows[0]?.found ?? 0;
  return { notes: rows.map(({ found: _, ...note }) => note), found, total: among.reduce((sum, one) => sum + one.count, 0), among, course: only, steps: Math.max(1, Math.ceil(rows.length / notesPerStep)) };
}

/** What a sitemap lists: a row for each lesson of each published course, and one for a course without any. */
export const publishedAddresses = (most: number) =>
  db()
    .select({ course: { id: courses.id, title: courses.title }, lesson: { id: lessons.id, title: lessons.title } })
    .from(courses)
    .leftJoin(chapters, eq(chapters.courseId, courses.id))
    .leftJoin(lessons, and(eq(lessons.chapterId, chapters.id), hasWords))
    .where(isPublished)
    .orderBy(desc(courses.publishedAt), desc(courses.id), asc(chapters.position), asc(chapters.id), asc(lessons.position), asc(lessons.id))
    .limit(most);

export const coursesPerShelf = 6;
/** How many courses stand under the newest one on top of the catalog. */
const alsoNewAmount = 3;

type Card = {
  id: number;
  title: string;
  description: string;
  level: Level;
  topic: { id: number; name: string };
  cover: string;
  picture: CoverPicture | null;
  author: string;
  authorId: string | null;
  lessonCount: number;
};
type Outline = { id: number; title: string; lessons: { id: number; title: string }[] }[];

/** Rows of a course's readable lessons, in reading order, as chapters with their lessons. */
function outlined(rows: { chapter: { id: number; title: string }; lesson: { id: number; title: string } }[]): Outline {
  const outline = new Map<number, Outline[number]>();
  for (const { chapter, lesson } of rows) {
    if (!outline.has(chapter.id)) outline.set(chapter.id, { ...chapter, lessons: [] });
    outline.get(chapter.id)!.lessons.push(lesson);
  }
  return [...outline.values()];
}

/**
 * The catalog when nothing is asked of it, in one question to the database: the newest course with what is inside it,
 * the next newest, and a shelf of the newest courses for each topic.
 *
 * There is a shelf for every topic that isn't hidden, in the admin's order, also an empty one. A course in a hidden
 * topic stands on a last shelf without a `topic`: no shelf depends on what an admin called a topic.
 * `total` is how many courses the shelf stands for, and `inTopic` how many of them `?topic=` shows: the same, except 0 on the last shelf.
 */
export async function catalogFront() {
  type Ranked = Card & { shelf: number | null; place: number; newness: number; total: number; inTopic: number };
  const { rows } = await db().execute<{
    topics: { id: number; name: string }[];
    cards: Ranked[];
    outline: Parameters<typeof outlined>[0];
  }>(sql`
    with placed as (
      select ${courses.id} as id, ${courses.publishedAt} as published, ${topics.hidden} as moved,
        case when ${topics.hidden} then null else ${topics.id} end as shelf
      from ${courses} join ${topics} on ${topics.id} = ${courses.topicId}
      where ${isPublished}
    ), ranked as materialized (
      select id, shelf,
        (row_number() over (partition by shelf order by published desc, id desc))::int as place,
        (row_number() over (order by published desc, id desc))::int as newness,
        (count(*) over (partition by shelf))::int as total,
        (count(*) filter (where not moved) over (partition by shelf))::int as "inTopic"
      from placed
    ), cards as (
      select ${courses.id} as id, ${courses.title} as title, ${courses.description} as description, ${courses.level} as level,
        json_build_object('id', ${topics.id}, 'name', ${topics.name}) as topic, ${courses.cover} as cover, ${coverPicture} as picture,
        ${courses.authorName} as author, ${courses.authorId} as "authorId", ${lessonCount} as "lessonCount",
        ranked.shelf, ranked.place, ranked.newness, ranked.total, ranked."inTopic"
      from ranked join ${courses} on ${courses.id} = ranked.id join ${topics} on ${topics.id} = ${courses.topicId}
      where ranked.place <= ${coursesPerShelf} or ranked.newness <= ${1 + alsoNewAmount}
    )
    select
      (select coalesce(json_agg(json_build_object('id', ${topics.id}, 'name', ${topics.name}) order by ${topics.position}, ${topics.name}), '[]') from ${topics} where not ${topics.hidden}) as topics,
      (select coalesce(json_agg(cards order by newness), '[]') from cards) as cards,
      (select coalesce(json_agg(json_build_object(
          'chapter', json_build_object('id', ${chapters.id}, 'title', ${chapters.title}),
          'lesson', json_build_object('id', ${lessons.id}, 'title', ${lessons.title})
        ) order by ${chapters.position}, ${chapters.id}, ${lessons.position}, ${lessons.id}), '[]')
        from ${chapters} join ${lessons} on ${lessons.chapterId} = ${chapters.id}
        where ${chapters.courseId} = (select id from ranked where newness = 1) and ${hasWords}
      ) as outline`);
  const { topics: shown, cards, outline } = rows[0]!;

  const card = ({ shelf, place, newness, total, inTopic, ...course }: Ranked): Card => course;
  const shelf = (topic: { id: number; name: string } | undefined) => {
    const here = cards.filter((each) => each.shelf === (topic?.id ?? null) && each.place <= coursesPerShelf);
    return { topic, courses: here.map(card), total: here[0]?.total ?? 0, inTopic: here[0]?.inTopic ?? 0 };
  };
  const unplaced = shelf(undefined);
  const newest = cards.find((each) => each.newness === 1);
  return {
    front: newest && { ...card(newest), chapters: outlined(outline) },
    alsoNew: cards.filter((each) => each.newness > 1 && each.newness <= 1 + alsoNewAmount).map(card),
    shelves: [...shown.map(shelf), ...(unplaced.total ? [unplaced] : [])],
  };
}

export const moreCoursesShown = 4;

/**
 * What else to read after a published course: other published ones of its topic, the newest first, filled up with the
 * newest of other topics. `inTopic` counts every published course of the topic, this one too, as the catalog does for
 * that topic. A hidden topic has no page in the catalog, so `topic.hidden` says not to link to it. Undefined when the
 * course isn't published.
 */
export const moreCourses = cache(async (courseId: number) => {
  const [own] = await db()
    .select({ id: topics.id, name: topics.name, hidden: topics.hidden })
    .from(courses)
    .innerJoin(topics, eq(topics.id, courses.topicId))
    .where(and(isPublished, eq(courses.id, courseId)));
  if (!own) return undefined;
  const [others, [found]] = await Promise.all([
    db()
      .select({ ...summary, lessonCount })
      .from(courses)
      .innerJoin(topics, eq(topics.id, courses.topicId))
      .where(and(isPublished, ne(courses.id, courseId)))
      .orderBy(desc(sql`${courses.topicId} = ${own.id}`), desc(courses.publishedAt), desc(courses.id))
      .limit(moreCoursesShown),
    db().select({ total: count() }).from(courses).where(and(isPublished, eq(courses.topicId, own.id))),
  ]);
  return { courses: others, topic: own, inTopic: found!.total };
});
