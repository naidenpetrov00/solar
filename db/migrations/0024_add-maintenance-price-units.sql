ALTER TABLE "maintenance_service" ADD COLUMN "one_time_price_unit" text;--> statement-breakpoint
ALTER TABLE "maintenance_service" ADD COLUMN "periodic_price_unit" text;--> statement-breakpoint
ALTER TABLE "maintenance_service" ADD CONSTRAINT "maintenance_service_price_unit_check" CHECK ((
        "maintenance_service"."one_time_price_unit" IS NULL OR (
          "maintenance_service"."one_time_price_cents" IS NOT NULL
          AND char_length(btrim("maintenance_service"."one_time_price_unit")) BETWEEN 1 AND 60
        )
      ) AND (
        "maintenance_service"."periodic_price_unit" IS NULL OR (
          "maintenance_service"."periodic_price_cents" IS NOT NULL
          AND char_length(btrim("maintenance_service"."periodic_price_unit")) BETWEEN 1 AND 60
        )
      ));