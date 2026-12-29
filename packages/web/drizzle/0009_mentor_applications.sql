CREATE TABLE "mentor_applications" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "mentor_applications_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"member_id" text NOT NULL,
	"headline" text NOT NULL,
	"bio" text NOT NULL,
	"expertise" text NOT NULL,
	"portfolio_url" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"reviewed_by" text,
	"review_note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone,
	CONSTRAINT "mentor_applications_status_known" CHECK ("mentor_applications"."status" in ('pending', 'approved', 'declined')),
	CONSTRAINT "mentor_applications_answered_has_date" CHECK (("mentor_applications"."status" = 'pending') = ("mentor_applications"."reviewed_at" is null))
);
--> statement-breakpoint
ALTER TABLE "mentor_applications" ADD CONSTRAINT "mentor_applications_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentor_applications" ADD CONSTRAINT "mentor_applications_reviewed_by_members_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mentor_applications_member" ON "mentor_applications" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX "mentor_applications_reviewer" ON "mentor_applications" USING btree ("reviewed_by");--> statement-breakpoint
CREATE UNIQUE INDEX "mentor_applications_one_pending" ON "mentor_applications" USING btree ("member_id") WHERE "mentor_applications"."status" = 'pending';