CREATE TYPE "public"."membership_bonus_kind" AS ENUM('first_payment', 'yearly');--> statement-breakpoint
ALTER TYPE "public"."points_entry_kind" ADD VALUE 'membership_bonus' BEFORE 'purchase';--> statement-breakpoint
CREATE TABLE "membership_bonuses" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid,
	"kind" "membership_bonus_kind" NOT NULL,
	"card" text,
	"invoice_id" text NOT NULL,
	"points" integer NOT NULL,
	"reversed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "exchange_offers" ADD COLUMN "points_fee" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "exchanges" ADD COLUMN "points_fee" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "membership_bonuses" ADD CONSTRAINT "membership_bonuses_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "membership_bonuses_user_kind_idx" ON "membership_bonuses" USING btree ("user_id","kind");--> statement-breakpoint
CREATE UNIQUE INDEX "membership_bonuses_card_kind_idx" ON "membership_bonuses" USING btree ("card","kind");--> statement-breakpoint
CREATE INDEX "membership_bonuses_invoice_idx" ON "membership_bonuses" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "points_ledger_expires_idx" ON "points_ledger" USING btree ("expires_at") WHERE "points_ledger"."expires_at" is not null;--> statement-breakpoint
ALTER TABLE "exchanges" ADD CONSTRAINT "exchanges_points_fee_in_range" CHECK ("exchanges"."points_fee" = 0 or ("exchanges"."points_fee" > 0 and "exchanges"."points_fee" < "exchanges"."points_total"));