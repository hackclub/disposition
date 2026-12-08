ALTER TABLE "ships" ADD COLUMN "review" jsonb;--> statement-breakpoint
ALTER TABLE "ships" ADD COLUMN "reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ships" ADD COLUMN "airtable_record_id" varchar(17);--> statement-breakpoint
ALTER TABLE "ships" ADD COLUMN "airtable_synced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ships" ADD COLUMN "airtable_error" text;