CREATE TYPE "public"."home_check_status" AS ENUM('started', 'submitted', 'verified', 'rejected', 'ended', 'revoked');--> statement-breakpoint
ALTER TYPE "public"."points_entry_kind" ADD VALUE 'home_bonus' BEFORE 'purchase';--> statement-breakpoint
CREATE TABLE "home_check_photos" (
	"id" uuid PRIMARY KEY NOT NULL,
	"check_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"image" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "home_checks" (
	"id" uuid PRIMARY KEY NOT NULL,
	"listing_id" uuid NOT NULL,
	"status" "home_check_status" DEFAULT 'started' NOT NULL,
	"code" text NOT NULL,
	"distance_m" integer,
	"submitted_at" timestamp with time zone,
	"reason" text,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "home_check_photos" ADD CONSTRAINT "home_check_photos_check_id_home_checks_id_fk" FOREIGN KEY ("check_id") REFERENCES "public"."home_checks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "home_checks" ADD CONSTRAINT "home_checks_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "home_checks" ADD CONSTRAINT "home_checks_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "home_check_photos_kind_idx" ON "home_check_photos" USING btree ("check_id","kind");--> statement-breakpoint
CREATE INDEX "home_checks_listing_idx" ON "home_checks" USING btree ("listing_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "home_checks_one_open_idx" ON "home_checks" USING btree ("listing_id") WHERE "home_checks"."status" in ('started', 'submitted');--> statement-breakpoint
CREATE INDEX "home_checks_waiting_idx" ON "home_checks" USING btree ("submitted_at") WHERE "home_checks"."status" = 'submitted';