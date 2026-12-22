ALTER TABLE "billing_checkouts" ADD COLUMN "exchange_id" uuid;--> statement-breakpoint
ALTER TABLE "billing_checkouts" ADD COLUMN "offer_number" smallint;--> statement-breakpoint
ALTER TABLE "billing_checkouts" ADD COLUMN "bought_nights" real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "billing_checkouts" ADD COLUMN "refund_due_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "billing_checkouts" ADD COLUMN "refunded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "exchanges" ADD COLUMN "host_accepted_offer" smallint;--> statement-breakpoint
ALTER TABLE "billing_checkouts" ADD CONSTRAINT "billing_checkouts_exchange_id_exchanges_id_fk" FOREIGN KEY ("exchange_id") REFERENCES "public"."exchanges"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "billing_checkouts_exchange_idx" ON "billing_checkouts" USING btree ("exchange_id");--> statement-breakpoint
CREATE INDEX "billing_checkouts_refund_due_idx" ON "billing_checkouts" USING btree ("refund_due_at") WHERE "billing_checkouts"."refund_due_at" is not null and "billing_checkouts"."refunded_at" is null;