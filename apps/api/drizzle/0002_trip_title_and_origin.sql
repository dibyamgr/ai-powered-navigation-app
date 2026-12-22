CREATE TYPE "public"."origin_source" AS ENUM('device', 'manual', 'place');--> statement-breakpoint
CREATE TYPE "public"."place_source" AS ENUM('google', 'fake');--> statement-breakpoint
ALTER TABLE "trips" ADD COLUMN "title" text NOT NULL;--> statement-breakpoint
ALTER TABLE "trips" ADD COLUMN "origin_source" "origin_source" NOT NULL;--> statement-breakpoint
ALTER TABLE "trips" ADD COLUMN "origin_place_id" text;--> statement-breakpoint
ALTER TABLE "trips" ADD COLUMN "place_source" "place_source" NOT NULL;--> statement-breakpoint
ALTER TABLE "trips" ADD CONSTRAINT "trips_origin_check" CHECK (("trips"."origin_source" = 'place' and "trips"."origin_place_id" is not null and "trips"."origin_lat" is null and "trips"."origin_lng" is null)
        or ("trips"."origin_source" <> 'place' and "trips"."origin_place_id" is null and "trips"."origin_lat" is not null and "trips"."origin_lng" is not null));