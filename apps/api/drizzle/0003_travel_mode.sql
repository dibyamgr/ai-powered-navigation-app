CREATE TYPE "public"."travel_mode" AS ENUM('drive', 'walk', 'transit');--> statement-breakpoint
ALTER TABLE "trips" ADD COLUMN "travel_mode" "travel_mode" DEFAULT 'drive' NOT NULL;