CREATE TABLE "contact_inquiry" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"submission_key" uuid NOT NULL,
	"submission_fingerprint" text NOT NULL,
	"name" text NOT NULL,
	"message" text NOT NULL,
	"phone" text,
	"email" text,
	"topic" text NOT NULL,
	"audience" text,
	"project" text,
	"maintenance_service" text,
	"order_number" text,
	"status" text DEFAULT 'new' NOT NULL,
	"assignee_id" text,
	"revision" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contact_inquiry_submission_key_unique" UNIQUE("submission_key"),
	CONSTRAINT "contact_inquiry_contact_check" CHECK ("contact_inquiry"."phone" IS NOT NULL OR "contact_inquiry"."email" IS NOT NULL),
	CONSTRAINT "contact_inquiry_topic_check" CHECK (
    "contact_inquiry"."topic" IN ('installation', 'autonomous-power', 'maintenance', 'equipment', 'order-question', 'other')
    AND ("contact_inquiry"."audience" IS NULL OR ("contact_inquiry"."audience" IN ('home', 'business') AND "contact_inquiry"."topic" = 'installation')
      OR ("contact_inquiry"."audience" = 'home' AND "contact_inquiry"."topic" = 'autonomous-power'))
    AND ("contact_inquiry"."project" IS NULL OR ("contact_inquiry"."project" IN ('business-property', 'investor-park')
      AND "contact_inquiry"."audience" IS NOT DISTINCT FROM 'business' AND "contact_inquiry"."topic" = 'installation'))
    AND ("contact_inquiry"."maintenance_service" IS NULL OR ("contact_inquiry"."maintenance_service" IN ('panel-cleaning', 'grounds-care', 'technical-maintenance')
      AND "contact_inquiry"."topic" = 'maintenance'))
    AND ("contact_inquiry"."order_number" IS NULL OR "contact_inquiry"."topic" = 'order-question')
  ),
	CONSTRAINT "contact_inquiry_status_check" CHECK (
    "contact_inquiry"."revision" >= 0 AND (
      ("contact_inquiry"."status" = 'new' AND "contact_inquiry"."assignee_id" IS NULL) OR "contact_inquiry"."status" IN ('in-progress', 'closed')
    )
  )
);
--> statement-breakpoint
CREATE TABLE "contact_inquiry_attachment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reservation_key" uuid,
	"inquiry_id" uuid,
	"original_filename" text NOT NULL,
	"mime_type" text NOT NULL,
	"byte_size" integer NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "contact_inquiry_attachment_owner_check" CHECK (num_nonnulls("contact_inquiry_attachment"."reservation_key", "contact_inquiry_attachment"."inquiry_id") = 1),
	CONSTRAINT "contact_inquiry_attachment_file_check" CHECK (
    "contact_inquiry_attachment"."position" BETWEEN 0 AND 4 AND "contact_inquiry_attachment"."byte_size" BETWEEN 1 AND 10485760
    AND "contact_inquiry_attachment"."mime_type" IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')
  )
);
--> statement-breakpoint
CREATE TABLE "contact_inquiry_notification" (
	"inquiry_id" uuid NOT NULL,
	"recipient_slot" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"claim_token" uuid,
	"last_error" text,
	CONSTRAINT "contact_inquiry_notification_inquiry_id_recipient_slot_pk" PRIMARY KEY("inquiry_id","recipient_slot"),
	CONSTRAINT "contact_inquiry_notification_slot_check" CHECK ("contact_inquiry_notification"."recipient_slot" IN (1, 2)),
	CONSTRAINT "contact_inquiry_notification_state_check" CHECK (
    "contact_inquiry_notification"."attempts" >= 0 AND (
      ("contact_inquiry_notification"."status" = 'processing' AND "contact_inquiry_notification"."claim_token" IS NOT NULL)
      OR ("contact_inquiry_notification"."status" IN ('pending', 'sent', 'failed') AND "contact_inquiry_notification"."claim_token" IS NULL)
    )
  )
);
--> statement-breakpoint
CREATE TABLE "contact_inquiry_upload" (
	"submission_key" uuid PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"cleanup_after" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "contact_inquiry" ADD CONSTRAINT "contact_inquiry_assignee_id_user_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_inquiry_attachment" ADD CONSTRAINT "contact_inquiry_attachment_reservation_key_contact_inquiry_upload_submission_key_fk" FOREIGN KEY ("reservation_key") REFERENCES "public"."contact_inquiry_upload"("submission_key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_inquiry_attachment" ADD CONSTRAINT "contact_inquiry_attachment_inquiry_id_contact_inquiry_id_fk" FOREIGN KEY ("inquiry_id") REFERENCES "public"."contact_inquiry"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_inquiry_notification" ADD CONSTRAINT "contact_inquiry_notification_inquiry_id_contact_inquiry_id_fk" FOREIGN KEY ("inquiry_id") REFERENCES "public"."contact_inquiry"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contact_inquiry_list_idx" ON "contact_inquiry" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "contact_inquiry_assignee_idx" ON "contact_inquiry" USING btree ("assignee_id");--> statement-breakpoint
CREATE UNIQUE INDEX "contact_inquiry_attachment_inquiry_idx" ON "contact_inquiry_attachment" USING btree ("inquiry_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "contact_inquiry_attachment_reservation_idx" ON "contact_inquiry_attachment" USING btree ("reservation_key","position");--> statement-breakpoint
CREATE INDEX "contact_inquiry_notification_due_idx" ON "contact_inquiry_notification" USING btree ("status","next_attempt_at");--> statement-breakpoint
CREATE INDEX "contact_inquiry_upload_cleanup_idx" ON "contact_inquiry_upload" USING btree ("cleanup_after");