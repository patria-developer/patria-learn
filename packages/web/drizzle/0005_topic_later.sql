ALTER TABLE "courses" ALTER COLUMN "topic_id" DROP NOT NULL;--> statement-breakpoint
-- safe because: the previous version only leaves a topic out when it publishes a draft made by this one, and refusing that is right
ALTER TABLE "courses" ADD CONSTRAINT "courses_published_has_topic" CHECK ("courses"."status" <> 'published' or "courses"."topic_id" is not null);