CREATE TYPE "public"."project_badge" AS ENUM('platinum', 'harmonic');--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "badges" "project_badge"[] DEFAULT '{}';--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "hackatime_id" integer;--> statement-breakpoint
UPDATE "projects" SET "badges" = array_append(COALESCE("badges", '{}'), 'platinum'::"project_badge") WHERE "platinum" = true;--> statement-breakpoint
ALTER TABLE "projects" DROP COLUMN "platinum";