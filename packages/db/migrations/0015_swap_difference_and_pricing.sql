ALTER TABLE "exchanges" DROP CONSTRAINT "exchanges_points_match_kind";--> statement-breakpoint
ALTER TABLE "exchange_offers" ADD COLUMN "points_from_host" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "exchanges" ADD COLUMN "points_from_host" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "exchanges" ADD COLUMN "host_home_points" integer;--> statement-breakpoint
ALTER TABLE "exchanges" ADD COLUMN "requester_home_points" integer;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "points_formula" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "exchanges" ADD CONSTRAINT "exchanges_points_match_kind" CHECK (("exchanges"."kind" = 'points' and "exchanges"."points_total" > 0 and not "exchanges"."points_from_host") or ("exchanges"."kind" = 'reciprocal' and "exchanges"."points_total" >= 0));