CREATE TYPE "public"."report_category" AS ENUM('scam_or_fraud', 'fake_listing', 'safety_risk', 'harassment_or_hate', 'discrimination', 'illegal_content', 'intellectual_property', 'privacy_violation', 'other_rules_breach');--> statement-breakpoint
CREATE TYPE "public"."report_status" AS ENUM('received', 'reviewing', 'actioned', 'no_action');--> statement-breakpoint
CREATE TABLE "content_reports" (
	"id" uuid PRIMARY KEY NOT NULL,
	"reporter_id" uuid,
	"reporter_name" text NOT NULL,
	"reporter_email" text NOT NULL,
	"category" "report_category" NOT NULL,
	"target_url" text NOT NULL,
	"explanation" text NOT NULL,
	"good_faith" boolean NOT NULL,
	"status" "report_status" DEFAULT 'received' NOT NULL,
	"decision" text,
	"decided_at" timestamp with time zone,
	"ip" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "content_reports_good_faith" CHECK ("content_reports"."good_faith"),
	CONSTRAINT "content_reports_decided" CHECK (("content_reports"."status" in ('actioned', 'no_action')) = ("content_reports"."decided_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "legal_acceptances" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"document" text NOT NULL,
	"version" text NOT NULL,
	"express_clauses" boolean NOT NULL,
	"ip" text,
	"user_agent" text,
	"accepted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "content_reports" ADD CONSTRAINT "content_reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legal_acceptances" ADD CONSTRAINT "legal_acceptances_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "content_reports_open_idx" ON "content_reports" USING btree ("created_at") WHERE "content_reports"."status" in ('received', 'reviewing');--> statement-breakpoint
CREATE UNIQUE INDEX "legal_acceptances_once_idx" ON "legal_acceptances" USING btree ("user_id","document","version");