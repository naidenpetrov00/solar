CREATE TABLE "solar_project" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" text,
	"status" text DEFAULT 'draft' NOT NULL,
	"locality" text,
	"featured" boolean DEFAULT false NOT NULL,
	"cost_cents" bigint,
	"bill_before_cents" bigint,
	"bill_after_cents" bigint,
	"comparable_bills" boolean DEFAULT false NOT NULL,
	"revenue_cents" bigint,
	"revenue_from" text,
	"revenue_to" text,
	"revision" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"published_at" timestamp,
	CONSTRAINT "solar_project_type_check" CHECK ("solar_project"."type" IN ('home', 'business', 'investor_park')),
	CONSTRAINT "solar_project_status_check" CHECK ("solar_project"."status" IN ('draft', 'published', 'hidden')),
	CONSTRAINT "solar_project_published_check" CHECK (
    "solar_project"."status" <> 'published' OR ("solar_project"."type" IS NOT NULL AND "solar_project"."published_at" IS NOT NULL)
  ),
	CONSTRAINT "solar_project_amounts_check" CHECK (
    ("solar_project"."cost_cents" IS NULL OR ("solar_project"."type" IS NOT NULL AND "solar_project"."cost_cents" >= 0))
    AND ("solar_project"."bill_before_cents" IS NULL OR ("solar_project"."type" IS NOT NULL AND "solar_project"."type" IN ('home', 'business') AND "solar_project"."bill_before_cents" >= 0))
    AND ("solar_project"."bill_after_cents" IS NULL OR ("solar_project"."type" IS NOT NULL AND "solar_project"."type" IN ('home', 'business') AND "solar_project"."bill_after_cents" >= 0))
    AND (NOT "solar_project"."comparable_bills" OR ("solar_project"."bill_before_cents" IS NOT NULL AND "solar_project"."bill_after_cents" IS NOT NULL))
  ),
	CONSTRAINT "solar_project_revenue_check" CHECK (
    ("solar_project"."revenue_cents" IS NULL AND "solar_project"."revenue_from" IS NULL AND "solar_project"."revenue_to" IS NULL)
    OR (
      "solar_project"."type" IS NOT NULL AND "solar_project"."type" = 'investor_park'
      AND "solar_project"."revenue_cents" IS NOT NULL AND "solar_project"."revenue_cents" >= 0
      AND "solar_project"."revenue_from" IS NOT NULL AND "solar_project"."revenue_to" IS NOT NULL
      AND "solar_project"."revenue_from" ~ '^[1-9][0-9]{3}-(0[1-9]|1[0-2])$'
      AND "solar_project"."revenue_to" ~ '^[1-9][0-9]{3}-(0[1-9]|1[0-2])$'
      AND "solar_project"."revenue_from" <= "solar_project"."revenue_to"
    )
  )
);
--> statement-breakpoint
CREATE TABLE "solar_project_photo" (
	"id" uuid PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"actor_id" text NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"object_key" text NOT NULL,
	"temporary_key" text NOT NULL,
	"original_filename" text NOT NULL,
	"mime_type" text NOT NULL,
	"byte_size" integer NOT NULL,
	"width" integer,
	"height" integer,
	"position" integer,
	"attached_revision" integer,
	"expires_at" timestamp NOT NULL,
	CONSTRAINT "solar_project_photo_object_key_unique" UNIQUE("object_key"),
	CONSTRAINT "solar_project_photo_temporary_key_unique" UNIQUE("temporary_key"),
	CONSTRAINT "solar_project_photo_state_check" CHECK (
    ("solar_project_photo"."state" = 'ready' AND "solar_project_photo"."position" IS NOT NULL AND "solar_project_photo"."position" >= 0
      AND "solar_project_photo"."attached_revision" IS NOT NULL AND "solar_project_photo"."attached_revision" > 0
      AND "solar_project_photo"."width" IS NOT NULL AND "solar_project_photo"."width" BETWEEN 1 AND 2560
      AND "solar_project_photo"."height" IS NOT NULL AND "solar_project_photo"."height" BETWEEN 1 AND 2560)
    OR ("solar_project_photo"."state" IN ('pending', 'delete_pending') AND "solar_project_photo"."position" IS NULL)
  ),
	CONSTRAINT "solar_project_photo_file_check" CHECK (
    "solar_project_photo"."mime_type" IN ('image/jpeg', 'image/png', 'image/webp')
    AND "solar_project_photo"."byte_size" BETWEEN 1 AND 10485760
  )
);
--> statement-breakpoint
CREATE TABLE "solar_project_translation" (
	"project_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	CONSTRAINT "solar_project_translation_project_id_locale_pk" PRIMARY KEY("project_id","locale"),
	CONSTRAINT "solar_project_translation_locale_check" CHECK ("solar_project_translation"."locale" IN ('bg', 'en', 'tr', 'uk'))
);
--> statement-breakpoint
ALTER TABLE "solar_project_photo" ADD CONSTRAINT "solar_project_photo_project_id_solar_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."solar_project"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solar_project_translation" ADD CONSTRAINT "solar_project_translation_project_id_solar_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."solar_project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "solar_project_public_idx" ON "solar_project" USING btree ("status","published_at","id");--> statement-breakpoint
CREATE INDEX "solar_project_photo_order_idx" ON "solar_project_photo" USING btree ("project_id","state","position");--> statement-breakpoint
CREATE INDEX "solar_project_photo_cleanup_idx" ON "solar_project_photo" USING btree ("state","expires_at");