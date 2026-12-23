CREATE TYPE "public"."report_measure" AS ENUM('warning', 'home_hidden', 'account_suspended');--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "is_staff" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "moderation_hidden_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "content_reports" ADD COLUMN "reported_id" uuid;--> statement-breakpoint
ALTER TABLE "content_reports" ADD COLUMN "listing_id" uuid;--> statement-breakpoint
ALTER TABLE "content_reports" ADD COLUMN "conversation_id" uuid;--> statement-breakpoint
ALTER TABLE "content_reports" ADD COLUMN "measure" "report_measure";--> statement-breakpoint
ALTER TABLE "content_reports" ADD COLUMN "ground" text;--> statement-breakpoint
ALTER TABLE "content_reports" ADD COLUMN "decided_by" uuid;--> statement-breakpoint
ALTER TABLE "content_reports" ADD COLUMN "lifted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "content_reports" ADD CONSTRAINT "content_reports_reported_id_users_id_fk" FOREIGN KEY ("reported_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_reports" ADD CONSTRAINT "content_reports_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_reports" ADD CONSTRAINT "content_reports_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_reports" ADD CONSTRAINT "content_reports_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "content_reports_reported_idx" ON "content_reports" USING btree ("reported_id","created_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_moderation_hidden_not_public" CHECK ("listings"."moderation_hidden_at" is null or "listings"."status" <> 'published');--> statement-breakpoint
ALTER TABLE "content_reports" ADD CONSTRAINT "content_reports_measure" CHECK (("content_reports"."status" = 'actioned') = ("content_reports"."measure" is not null));