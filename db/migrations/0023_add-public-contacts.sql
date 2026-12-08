CREATE TABLE "public_contact" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"department" text,
	"phone" text,
	"email" text,
	"visible" boolean DEFAULT true NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "public_contact_details_check" CHECK ("public_contact"."phone" IS NOT NULL OR "public_contact"."email" IS NOT NULL),
	CONSTRAINT "public_contact_revision_check" CHECK ("public_contact"."revision" >= 0)
);
--> statement-breakpoint
CREATE INDEX "public_contact_visible_order_idx" ON "public_contact" USING btree ("visible","created_at","id");