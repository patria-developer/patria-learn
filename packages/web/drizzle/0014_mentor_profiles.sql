CREATE TABLE "mentor_profiles" (
	"member_id" text PRIMARY KEY NOT NULL,
	"headline" text NOT NULL,
	"bio" text NOT NULL,
	"languages" text[] DEFAULT '{}' NOT NULL,
	"time_zone" text NOT NULL,
	"session_minutes" integer DEFAULT 30 NOT NULL,
	"meeting_url" text DEFAULT '' NOT NULL,
	"booking_note" text DEFAULT '' NOT NULL,
	"open_for_sessions" boolean DEFAULT false NOT NULL,
	"suspended_at" timestamp with time zone,
	"revision" integer DEFAULT 0 NOT NULL,
	"last_save" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mentor_profiles_session_minutes" CHECK ("mentor_profiles"."session_minutes" in (30, 45, 60))
);
--> statement-breakpoint
CREATE TABLE "mentor_topics" (
	"mentor_id" text NOT NULL,
	"topic_id" integer NOT NULL,
	CONSTRAINT "mentor_topics_mentor_id_topic_id_pk" PRIMARY KEY("mentor_id","topic_id")
);
--> statement-breakpoint
ALTER TABLE "mentor_profiles" ADD CONSTRAINT "mentor_profiles_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentor_topics" ADD CONSTRAINT "mentor_topics_mentor_id_mentor_profiles_member_id_fk" FOREIGN KEY ("mentor_id") REFERENCES "public"."mentor_profiles"("member_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentor_topics" ADD CONSTRAINT "mentor_topics_topic_id_topics_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."topics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mentor_topics_topic" ON "mentor_topics" USING btree ("topic_id");