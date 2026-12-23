CREATE TABLE "contract_withdrawals" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid,
	"checkout_id" uuid,
	"name" text NOT NULL,
	"details" text,
	"email" text NOT NULL,
	"locale" text NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"refund_amount" integer,
	"stripe_subscription_id" text,
	"stripe_invoice_id" text,
	"settled_at" timestamp with time zone,
	"handled_by" uuid,
	"note" text,
	CONSTRAINT "contract_withdrawals_names_a_contract" CHECK ("contract_withdrawals"."checkout_id" is not null or "contract_withdrawals"."details" is not null)
);
--> statement-breakpoint
ALTER TABLE "contract_withdrawals" ADD CONSTRAINT "contract_withdrawals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_withdrawals" ADD CONSTRAINT "contract_withdrawals_checkout_id_billing_checkouts_id_fk" FOREIGN KEY ("checkout_id") REFERENCES "public"."billing_checkouts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_withdrawals" ADD CONSTRAINT "contract_withdrawals_handled_by_users_id_fk" FOREIGN KEY ("handled_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "contract_withdrawals_checkout_idx" ON "contract_withdrawals" USING btree ("checkout_id");--> statement-breakpoint
CREATE INDEX "contract_withdrawals_user_idx" ON "contract_withdrawals" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "contract_withdrawals_open_idx" ON "contract_withdrawals" USING btree ("submitted_at") WHERE "contract_withdrawals"."settled_at" is null;