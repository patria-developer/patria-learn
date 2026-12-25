ALTER TABLE "courses" ADD COLUMN "cover_image" text;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "cover_across" double precision DEFAULT 50 NOT NULL;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "cover_down" double precision DEFAULT 50 NOT NULL;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "cover_zoom" double precision DEFAULT 1 NOT NULL;--> statement-breakpoint
-- safe because: the column is new and empty, and the previous version never fills it.
ALTER TABLE "courses" ADD CONSTRAINT "courses_cover_image_images_id_fk" FOREIGN KEY ("cover_image") REFERENCES "public"."images"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "courses_cover_image" ON "courses" USING btree ("cover_image");--> statement-breakpoint
-- safe because: only the new columns, whose defaults pass it.
ALTER TABLE "courses" ADD CONSTRAINT "courses_cover_placed" CHECK ("courses"."cover_across" between 0 and 100 and "courses"."cover_down" between 0 and 100 and "courses"."cover_zoom" between 1 and 3);--> statement-breakpoint
-- A picture a course shows as its cover is never removed. In the database and not in the code, so it also holds for the
-- previous version of the site after going back: its clean-up knows only the pictures of lessons.
CREATE FUNCTION keep_cover_pictures() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM courses WHERE cover_image = OLD.id) THEN RETURN NULL; END IF;
  RETURN OLD;
END $$;--> statement-breakpoint
CREATE TRIGGER images_keep_covers BEFORE DELETE ON images FOR EACH ROW EXECUTE FUNCTION keep_cover_pictures();
