ALTER TABLE "members" ADD COLUMN "role" text DEFAULT 'student' NOT NULL;--> statement-breakpoint
-- safe because: the previous version doesn't know the column, so the default fills it in
ALTER TABLE "members" ADD CONSTRAINT "members_role" CHECK ("members"."role" in ('student', 'mentor'));--> statement-breakpoint
-- Until now every member could write. Whoever has a course, a draft too, goes on with it.
UPDATE "members" SET "role" = 'mentor' WHERE "id" IN (SELECT "author_id" FROM "courses");