CREATE TABLE "exchange_offers" (
	"exchange_id" uuid NOT NULL,
	"number" smallint NOT NULL,
	"proposer_id" uuid NOT NULL,
	"check_in" date NOT NULL,
	"check_out" date NOT NULL,
	"host_check_in" date,
	"host_check_out" date,
	"points_total" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exchange_offers_exchange_id_number_pk" PRIMARY KEY("exchange_id","number"),
	CONSTRAINT "exchange_offers_dates" CHECK ("exchange_offers"."check_out" > "exchange_offers"."check_in" and "exchange_offers"."host_check_out" > "exchange_offers"."host_check_in"),
	CONSTRAINT "exchange_offers_host_dates" CHECK (("exchange_offers"."host_check_in" is null) = ("exchange_offers"."host_check_out" is null))
);
--> statement-breakpoint
ALTER TABLE "exchanges" ADD COLUMN "offer_number" smallint DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "exchange_offers" ADD CONSTRAINT "exchange_offers_exchange_id_exchanges_id_fk" FOREIGN KEY ("exchange_id") REFERENCES "public"."exchanges"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exchange_offers" ADD CONSTRAINT "exchange_offers_proposer_id_users_id_fk" FOREIGN KEY ("proposer_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
-- Requests made before this migration: their dates are offer number 1.
INSERT INTO "exchange_offers" ("exchange_id", "number", "proposer_id", "check_in", "check_out", "host_check_in", "host_check_out", "points_total", "created_at")
SELECT e."id", 1, e."requester_id", g."check_in", g."check_out", h."check_in", h."check_out", e."points_total", e."created_at"
FROM "exchanges" e
JOIN "calendar_entries" g ON g."exchange_id" = e."id" AND g."listing_id" = e."host_listing_id"
LEFT JOIN "calendar_entries" h ON h."exchange_id" = e."id" AND h."listing_id" = e."requester_listing_id"
ON CONFLICT DO NOTHING;
