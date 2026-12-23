import { sql } from "drizzle-orm";
import { boolean, check, index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/** What courses can be about. An admin edits this list, so nothing in the code may depend on a certain topic. */
export const topics = pgTable("topics", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  name: text().notNull().unique(),
  /** Lowest first. */
  position: integer().notNull(),
  /** Hidden topics can't be picked for a new course and don't show in the filter. */
  hidden: boolean().notNull().default(false),
});

/** What an author writes. Public pages read it only through `server/courses.ts`. */
export const courses = pgTable(
  "courses",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    title: text().notNull(),
    description: text().notNull().default(""),
    level: text({ enum: ["Beginner", "Intermediate", "Advanced"] }).notNull(),
    topicId: integer("topic_id").notNull().references(() => topics.id),
    /** One of the kit's covers. A name the kit doesn't know shows the first one. */
    cover: text().notNull().default("indigo"),
    /** The name readers see. */
    authorName: text("author_name").notNull(),
    /** "draft" was never published. "unpublished" was taken off the catalog. */
    status: text({ enum: ["draft", "published", "unpublished"] }).notNull().default("draft"),
    /** The newest is first in the catalog. */
    publishedAt: timestamp("published_at", { withTimezone: true }),
  },
  (table) => [
    check("courses_level_known", sql`${table.level} in ('Beginner', 'Intermediate', 'Advanced')`),
    check("courses_status_known", sql`${table.status} in ('draft', 'published', 'unpublished')`),
    check("courses_published_has_date", sql`${table.status} <> 'published' or ${table.publishedAt} is not null`),
  ],
);

export const chapters = pgTable(
  "chapters",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    courseId: integer("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
    title: text().notNull(),
    /** Lowest first. */
    position: integer().notNull(),
  },
  (table) => [index("chapters_course").on(table.courseId)],
);

export const lessons = pgTable(
  "lessons",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    chapterId: integer("chapter_id").notNull().references(() => chapters.id, { onDelete: "cascade" }),
    title: text().notNull(),
    /** Lowest first. */
    position: integer().notNull(),
    /** Tiptap's JSON. Only `src/lesson-blocks.tsx` shows it. */
    body: jsonb().$type<unknown>().notNull(),
  },
  (table) => [index("lessons_chapter").on(table.chapterId)],
);
