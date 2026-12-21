-- Search and map: PostGIS for places, pg_trgm and unaccent for the search box.
-- Neon has all three; locally `pnpm db:local` loads them into PGlite.
CREATE EXTENSION IF NOT EXISTS postgis;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS unaccent;--> statement-breakpoint
-- unaccent() is only STABLE (its dictionary could change), so it can't be
-- used in an index or generated column. Naming the dictionary makes it safe
-- to declare IMMUTABLE; this is the usual Postgres recipe.
CREATE OR REPLACE FUNCTION swapyx_unaccent(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$;--> statement-breakpoint
CREATE TYPE "public"."email_status" AS ENUM('sending', 'sent', 'failed', 'skipped', 'delivered', 'bounced', 'complained');--> statement-breakpoint
CREATE TABLE "email_deliveries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"dedupe_key" text NOT NULL,
	"user_id" uuid,
	"to_email" text NOT NULL,
	"template" text NOT NULL,
	"subject" text NOT NULL,
	"text_body" text,
	"html_body" text,
	"status" "email_status" DEFAULT 'sending' NOT NULL,
	"skip_reason" text,
	"provider" text,
	"provider_message_id" text,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "email_suppressions" (
	"email" text PRIMARY KEY NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "neighborhood" text;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "location" geometry(Point,4326) GENERATED ALWAYS AS (case when latitude_e5 is not null and longitude_e5 is not null
        then st_setsrid(st_makepoint(longitude_e5 / 1e5, latitude_e5 / 1e5), 4326) end) STORED;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "beds" smallint;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "size_m2" smallint;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "wifi_tested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "workspace_note" text;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "amenities" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "house_rules" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "rating_avg" real;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "review_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "search_document" tsvector GENERATED ALWAYS AS (to_tsvector('simple', swapyx_unaccent(coalesce(title, '') || ' ' || city || ' ' || coalesce(neighborhood, '') || ' ' || coalesce(description, '')))) STORED;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "email_deliveries" ADD CONSTRAINT "email_deliveries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "email_deliveries_dedupe_idx" ON "email_deliveries" USING btree ("dedupe_key");--> statement-breakpoint
CREATE INDEX "email_deliveries_user_idx" ON "email_deliveries" USING btree ("user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "email_deliveries_created_idx" ON "email_deliveries" USING btree ("created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "email_deliveries_provider_msg_idx" ON "email_deliveries" USING btree ("provider","provider_message_id") WHERE "email_deliveries"."provider_message_id" is not null;--> statement-breakpoint
CREATE INDEX "listings_location_idx" ON "listings" USING gist ("location") WHERE "listings"."status" = 'published';--> statement-breakpoint
CREATE INDEX "listings_location_geog_idx" ON "listings" USING gist (("location"::geography)) WHERE "listings"."status" = 'published';--> statement-breakpoint
CREATE INDEX "listings_search_document_idx" ON "listings" USING gin ("search_document") WHERE "listings"."status" = 'published';--> statement-breakpoint
CREATE INDEX "listings_amenities_idx" ON "listings" USING gin ("amenities") WHERE "listings"."status" = 'published';--> statement-breakpoint
CREATE INDEX "listings_city_trgm_idx" ON "listings" USING gin (swapyx_unaccent(lower("city")) gin_trgm_ops) WHERE "listings"."status" = 'published';--> statement-breakpoint
CREATE INDEX "listings_published_idx" ON "listings" USING btree ("published_at" DESC NULLS LAST,"id") WHERE "listings"."status" = 'published';--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_coordinates" CHECK (("listings"."latitude_e5" is null) = ("listings"."longitude_e5" is null)
        and ("listings"."latitude_e5" is null or ("listings"."latitude_e5" between -9000000 and 9000000 and "listings"."longitude_e5" between -18000000 and 18000000)));--> statement-breakpoint
UPDATE "listings" SET "published_at" = "created_at" WHERE "status" = 'published' AND "published_at" IS NULL;