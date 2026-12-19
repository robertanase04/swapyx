CREATE TYPE "public"."stay_length" AS ENUM('under_2_weeks', '2_to_4_weeks', '1_to_3_months', 'over_3_months');--> statement-breakpoint
CREATE TABLE "waitlist_signups" (
	"id" uuid PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"has_home" boolean NOT NULL,
	"home_location" text,
	"city_wishlist" text[] NOT NULL,
	"stay_length" "stay_length" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "waitlist_signups_email_unique" UNIQUE("email"),
	CONSTRAINT "waitlist_signups_email_lowercase" CHECK ("waitlist_signups"."email" = lower("waitlist_signups"."email")),
	CONSTRAINT "waitlist_signups_home_location_matches" CHECK ("waitlist_signups"."has_home" = ("waitlist_signups"."home_location" is not null))
);
--> statement-breakpoint
CREATE INDEX "waitlist_signups_created_at_idx" ON "waitlist_signups" USING btree ("created_at");