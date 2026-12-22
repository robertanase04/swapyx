CREATE TYPE "public"."checkout_status" AS ENUM('pending', 'processing', 'paid', 'failed', 'expired');--> statement-breakpoint
CREATE TABLE "billing_checkouts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid,
	"item" text NOT NULL,
	"status" "checkout_status" DEFAULT 'pending' NOT NULL,
	"points" integer DEFAULT 0 NOT NULL,
	"points_reversed" integer DEFAULT 0 NOT NULL,
	"amount" integer NOT NULL,
	"currency" text NOT NULL,
	"immediate_access_at" timestamp with time zone NOT NULL,
	"stripe_session_id" text,
	"stripe_payment_intent_id" text,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "billing_checkouts_stripe_session_id_unique" UNIQUE("stripe_session_id"),
	CONSTRAINT "billing_checkouts_stripe_payment_intent_id_unique" UNIQUE("stripe_payment_intent_id"),
	CONSTRAINT "billing_checkouts_reversed_in_range" CHECK ("billing_checkouts"."points_reversed" between 0 and "billing_checkouts"."points")
);
--> statement-breakpoint
CREATE TABLE "stripe_events" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"processed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN "trial_used_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "billing_checkouts" ADD CONSTRAINT "billing_checkouts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "billing_checkouts_user_time_idx" ON "billing_checkouts" USING btree ("user_id","created_at" DESC NULLS LAST);