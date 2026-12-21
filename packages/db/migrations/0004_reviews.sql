CREATE TABLE "reviews" (
	"id" uuid PRIMARY KEY NOT NULL,
	"exchange_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"subject_id" uuid NOT NULL,
	"listing_id" uuid,
	"rating" smallint NOT NULL,
	"rating_accuracy" smallint,
	"rating_cleanliness" smallint,
	"rating_workspace" smallint,
	"rating_care" smallint,
	"rating_house_rules" smallint,
	"rating_communication" smallint,
	"body" text NOT NULL,
	"private_note" text,
	"published_at" timestamp with time zone,
	"response" text,
	"responded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reviews_not_self" CHECK ("reviews"."author_id" <> "reviews"."subject_id"),
	CONSTRAINT "reviews_rating" CHECK ("reviews"."rating" between 1 and 5),
	CONSTRAINT "reviews_sub_ratings" CHECK (("reviews"."rating_accuracy" is null or "reviews"."rating_accuracy" between 1 and 5) and ("reviews"."rating_cleanliness" is null or "reviews"."rating_cleanliness" between 1 and 5)
        and ("reviews"."rating_workspace" is null or "reviews"."rating_workspace" between 1 and 5) and ("reviews"."rating_care" is null or "reviews"."rating_care" between 1 and 5)
        and ("reviews"."rating_house_rules" is null or "reviews"."rating_house_rules" between 1 and 5) and ("reviews"."rating_communication" is null or "reviews"."rating_communication" between 1 and 5)),
	CONSTRAINT "reviews_home_ratings_need_home" CHECK ("reviews"."listing_id" is not null or ("reviews"."rating_accuracy" is null and "reviews"."rating_cleanliness" is null and "reviews"."rating_workspace" is null)),
	CONSTRAINT "reviews_body_length" CHECK (char_length("reviews"."body") between 1 and 2000),
	CONSTRAINT "reviews_private_note_length" CHECK ("reviews"."private_note" is null or char_length("reviews"."private_note") between 1 and 1000),
	CONSTRAINT "reviews_response" CHECK (("reviews"."response" is null) = ("reviews"."responded_at" is null)
        and ("reviews"."response" is null or ("reviews"."published_at" is not null and char_length("reviews"."response") between 1 and 1000)))
);
--> statement-breakpoint
ALTER TABLE "exchanges" ADD COLUMN "completed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_exchange_id_exchanges_id_fk" FOREIGN KEY ("exchange_id") REFERENCES "public"."exchanges"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_subject_id_users_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "reviews_exchange_author_idx" ON "reviews" USING btree ("exchange_id","author_id");--> statement-breakpoint
CREATE INDEX "reviews_subject_published_idx" ON "reviews" USING btree ("subject_id","published_at" DESC NULLS LAST) WHERE "reviews"."published_at" is not null;--> statement-breakpoint
CREATE INDEX "reviews_listing_published_idx" ON "reviews" USING btree ("listing_id","published_at" DESC NULLS LAST) WHERE "reviews"."published_at" is not null;--> statement-breakpoint
CREATE INDEX "reviews_unpublished_idx" ON "reviews" USING btree ("exchange_id") WHERE "reviews"."published_at" is null;--> statement-breakpoint
CREATE INDEX "reviews_author_idx" ON "reviews" USING btree ("author_id");--> statement-breakpoint
ALTER TABLE "exchanges" ADD CONSTRAINT "exchanges_completed_at" CHECK (("exchanges"."status" = 'completed') = ("exchanges"."completed_at" is not null));