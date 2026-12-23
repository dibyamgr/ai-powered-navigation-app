ALTER TABLE "trips" DROP CONSTRAINT "trips_distance_check";--> statement-breakpoint
ALTER TABLE "trips" DROP CONSTRAINT "trips_duration_check";--> statement-breakpoint
ALTER TABLE "trips" ALTER COLUMN "origin_lat" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "trips" ALTER COLUMN "origin_lng" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "stops" DROP COLUMN "name";--> statement-breakpoint
ALTER TABLE "stops" DROP COLUMN "address";--> statement-breakpoint
ALTER TABLE "stops" DROP COLUMN "lat";--> statement-breakpoint
ALTER TABLE "stops" DROP COLUMN "lng";--> statement-breakpoint
ALTER TABLE "stops" DROP COLUMN "source";--> statement-breakpoint
ALTER TABLE "trips" DROP COLUMN "origin_label";--> statement-breakpoint
ALTER TABLE "trips" DROP COLUMN "distance_meters";--> statement-breakpoint
ALTER TABLE "trips" DROP COLUMN "duration_seconds";