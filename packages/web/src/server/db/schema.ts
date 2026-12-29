import { sql } from "drizzle-orm";
import { boolean, check, doublePrecision, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

/** For saving: a page says which revision it started from, so it never overwrites a newer one without knowing. */
const saved = {
  revision: integer().notNull().default(0),
  /** The id the page gave its last save. The same one again means the answer got lost, not that something changed. */
  lastSave: text("last_save"),
};

/** What courses can be about. An admin edits this list, so nothing in the code may depend on a certain topic. */
export const topics = pgTable("topics", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  name: text().notNull().unique(),
  /** Lowest first. */
  position: integer().notNull(),
  /** Hidden topics can't be picked for a new course and don't show in the filter. */
  hidden: boolean().notNull().default(false),
});

/**
 * Anyone who signed in. These four tables belong to Better Auth: it needs every column, and `server/auth.ts` says which
 * ones stay empty. Only the name is public.
 */
export const members = pgTable(
  "members",
  {
    id: text().primaryKey(),
    name: text().notNull(),
    email: text().notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text(),
    /** Ours, not Better Auth's. An admin isn't a role: `ADMIN_EMAILS` names them. docs/decisions/018-roles-student-mentor-admin.md */
    role: text({ enum: ["student", "mentor"] }).notNull().default("student"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [check("members_role", sql`${table.role} in ('student', 'mentor')`)],
);

/**
 * Who asked to become a mentor. The member reads their own through `server/applications.ts`, and nobody else's. Deleting
 * the member deletes it. docs/decisions/018-roles-student-mentor-admin.md
 */
export const mentorApplications = pgTable(
  "mentor_applications",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    memberId: text("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
    headline: text().notNull(),
    bio: text().notNull(),
    expertise: text().notNull(),
    /** An http or https address, or empty. */
    portfolioUrl: text("portfolio_url").notNull().default(""),
    status: text({ enum: ["pending", "approved", "declined"] }).notNull().default("pending"),
    /** The admin who answered. Empty again when that account is deleted: the application stays. */
    reviewedBy: text("reviewed_by").references(() => members.id, { onDelete: "set null" }),
    reviewNote: text("review_note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  },
  (table) => [
    index("mentor_applications_member").on(table.memberId),
    index("mentor_applications_reviewer").on(table.reviewedBy),
    uniqueIndex("mentor_applications_one_pending").on(table.memberId).where(sql`${table.status} = 'pending'`),
    check("mentor_applications_status_known", sql`${table.status} in ('pending', 'approved', 'declined')`),
    check("mentor_applications_answered_has_date", sql`(${table.status} = 'pending') = (${table.reviewedAt} is null)`),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: text().primaryKey(),
    token: text().notNull().unique(),
    memberId: text("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("sessions_member").on(table.memberId)],
);

export const accounts = pgTable(
  "accounts",
  {
    id: text().primaryKey(),
    /** Who this is at Google. Stays the same when the email changes. */
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    memberId: text("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text(),
    password: text(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("accounts_member").on(table.memberId), uniqueIndex("accounts_once").on(table.providerId, table.accountId)],
);

/** Sign-ins that are under way. */
export const verifications = pgTable(
  "verifications",
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("verifications_identifier").on(table.identifier)],
);

/**
 * What an author writes. Public pages read it only through `server/courses.ts`, its author only through
 * `server/writing.ts`, and an admin only through `server/admin.ts`.
 */
export const courses = pgTable(
  "courses",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    title: text().notNull(),
    description: text().notNull().default(""),
    level: text({ enum: ["Beginner", "Intermediate", "Advanced"] }).notNull(),
    /** Empty while the author of a draft hasn't picked one. */
    topicId: integer("topic_id").references(() => topics.id),
    /** One of the kit's covers. A name the kit doesn't know shows the first one. */
    cover: text().notNull().default("indigo"),
    /**
     * The author's own picture, shown in place of the cover above. A trigger on `images` (migration 0004) keeps a
     * picture that is here from being removed.
     */
    coverImage: text("cover_image").references(() => images.id),
    /** Which part of the picture shows: 0 is its left or top edge, 100 its right or bottom one. */
    coverAcross: doublePrecision("cover_across").notNull().default(50),
    coverDown: doublePrecision("cover_down").notNull().default(50),
    /** 1 is as large as it has to be to fill the card. */
    coverZoom: doublePrecision("cover_zoom").notNull().default(1),
    /** The name readers see, also in search. A copy of the member's name, which changes with it. */
    authorName: text("author_name").notNull(),
    /** Who may edit it. Nobody, when it's empty. */
    authorId: text("author_id").references(() => members.id),
    /** "draft" was never published. "unpublished" was taken off the catalog. */
    status: text({ enum: ["draft", "published", "unpublished"] }).notNull().default("draft"),
    /** The first time it was published. The newest is first in the catalog, and publishing again doesn't change it. */
    publishedAt: timestamp("published_at", { withTimezone: true }),
    /** When an admin took it off the catalog. Until an admin clears this, its author can't publish it. */
    takenOffAt: timestamp("taken_off_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** The last change to the details, the chapters or a lesson. */
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    ...saved,
  },
  (table) => [
    index("courses_author").on(table.authorId),
    index("courses_cover_image").on(table.coverImage),
    check("courses_cover_placed", sql`${table.coverAcross} between 0 and 100 and ${table.coverDown} between 0 and 100 and ${table.coverZoom} between 1 and 3`),
    check("courses_level_known", sql`${table.level} in ('Beginner', 'Intermediate', 'Advanced')`),
    check("courses_status_known", sql`${table.status} in ('draft', 'published', 'unpublished')`),
    check("courses_taken_off_not_published", sql`${table.takenOffAt} is null or ${table.status} <> 'published'`),
    check("courses_published_has_topic", sql`${table.status} <> 'published' or ${table.topicId} is not null`),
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
    /** Nothing in it yet, so readers don't see it. */
    empty: boolean().notNull().default(false),
    /** The pictures and files its body shows. Decides who may open one, and which ones nobody uses any more. */
    images: text().array().notNull().default([]),
    ...saved,
  },
  (table) => [index("lessons_chapter").on(table.chapterId), index("lessons_images").using("gin", table.images)],
);

/**
 * A picture or a file a member uploaded. Its bytes are in the image storage, under the same id. Both are here, so one
 * count gives the room a member takes, and the clean-up and the backup know both. docs/decisions/017-files.md
 */
export const images = pgTable(
  "images",
  {
    id: text().primaryKey(),
    memberId: text("member_id").notNull().references(() => members.id),
    /** Of a picture. A file has 0 for both. */
    width: integer().notNull(),
    height: integer().notNull(),
    bytes: integer().notNull(),
    /** Empty for a picture. For a file readers download, what it is: one of `fileKinds`. */
    kind: text(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** When it was uploaded, or later taken out of a lesson. An unused one is removed some time after this. */
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("images_member").on(table.memberId)],
);

/**
 * The courses a member saved, to find them again on any device. Only they see it, through `server/learning.ts`. The row
 * stays when a course is unpublished, and shows again when it is published again.
 */
export const savedCourses = pgTable(
  "saved_courses",
  {
    memberId: text("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
    courseId: integer("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.memberId, table.courseId] }), index("saved_courses_course").on(table.courseId)],
);

/** The lessons a member marked as finished. Only they see it, through `server/learning.ts`. It goes with the lesson or the member. */
export const finishedLessons = pgTable(
  "finished_lessons",
  {
    memberId: text("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
    lessonId: integer("lesson_id").notNull().references(() => lessons.id, { onDelete: "cascade" }),
    finishedAt: timestamp("finished_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.memberId, table.lessonId] }), index("finished_lessons_lesson").on(table.lessonId)],
);

/**
 * A mentor's page. There is a row from the first time they save it. Everyone sees it while they have the role and it isn't
 * suspended: `server/mentors.ts`. docs/decisions/019-mentorship-booking.md
 */
export const mentorProfiles = pgTable(
  "mentor_profiles",
  {
    memberId: text("member_id").primaryKey().references(() => members.id, { onDelete: "cascade" }),
    headline: text().notNull(),
    bio: text().notNull(),
    languages: text().array().notNull().default([]),
    /** An IANA name, such as "Asia/Jakarta". */
    timeZone: text("time_zone").notNull(),
    sessionMinutes: integer("session_minutes").notNull().default(30),
    /** Their usual link to the call: an http or https address, or empty. Not for everyone. */
    meetingUrl: text("meeting_url").notNull().default(""),
    /** For a student who is about to book. Not for everyone. */
    bookingNote: text("booking_note").notNull().default(""),
    /** Whether they take new sessions. */
    open: boolean("open_for_sessions").notNull().default(false),
    /** When an admin took the page away. */
    suspendedAt: timestamp("suspended_at", { withTimezone: true }),
    ...saved,
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [check("mentor_profiles_session_minutes", sql`${table.sessionMinutes} in (30, 45, 60)`)],
);

/** What a mentor can help with, from the admin's list of topics. */
export const mentorTopics = pgTable(
  "mentor_topics",
  {
    mentorId: text("mentor_id").notNull().references(() => mentorProfiles.memberId, { onDelete: "cascade" }),
    topicId: integer("topic_id").notNull().references(() => topics.id),
  },
  (table) => [primaryKey({ columns: [table.mentorId, table.topicId] }), index("mentor_topics_topic").on(table.topicId)],
);

/** What a member wrote for themselves under a lesson, and whether they bookmarked it. Only they see it, through `server/learning.ts`. It goes with the lesson or the member. */
export const lessonNotes = pgTable(
  "lesson_notes",
  {
    memberId: text("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
    lessonId: integer("lesson_id").notNull().references(() => lessons.id, { onDelete: "cascade" }),
    text: text().notNull().default(""),
    /** Null without a bookmark. Not part of a save of the text, so it leaves `revision` alone. */
    bookmarkedAt: timestamp("bookmarked_at", { withTimezone: true }),
    /** Of the text. */
    ...saved,
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.memberId, table.lessonId] }), index("lesson_notes_lesson").on(table.lessonId)],
);
