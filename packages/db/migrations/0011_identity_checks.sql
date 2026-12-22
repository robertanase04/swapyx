CREATE TYPE "public"."verification_method" AS ENUM('selfie', 'video_call');--> statement-breakpoint
ALTER TABLE "identity_verifications" DROP CONSTRAINT "identity_verifications_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "identity_verifications" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "identity_verifications" ADD COLUMN "method" "verification_method";--> statement-breakpoint
ALTER TABLE "identity_verifications" ADD COLUMN "consent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "identity_verifications" ADD COLUMN "consent_version" text;--> statement-breakpoint
ALTER TABLE "identity_verifications" ADD COLUMN "submitted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "identity_verifications" ADD COLUMN "provider_data_due_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "identity_verifications" ADD COLUMN "provider_data_requested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "identity_verifications" ADD COLUMN "provider_data_deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "identity_verifications" ADD CONSTRAINT "identity_verifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "identity_verifications_data_due_idx" ON "identity_verifications" USING btree ("provider_data_due_at") WHERE "identity_verifications"."provider_data_deleted_at" is null;