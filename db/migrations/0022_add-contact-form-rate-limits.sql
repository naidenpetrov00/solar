CREATE TABLE "contact_rate_limit" (
	"key" text PRIMARY KEY NOT NULL,
	"count" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "contact_rate_limit_count_check" CHECK ("contact_rate_limit"."count" > 0)
);
--> statement-breakpoint
CREATE INDEX "contact_rate_limit_expiry_idx" ON "contact_rate_limit" USING btree ("expires_at");