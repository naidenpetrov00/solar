import { sql } from "drizzle-orm";
import { check, index, integer, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { businessProjectCodes } from "@/lib/inquiries/contact-intent";
import { inquiryAttachmentMimeTypes, inquiryStatuses, inquiryTopics } from "@/lib/inquiries/model";
import { maintenanceServiceCodes } from "@/lib/maintenance/model";
import { user } from "./auth";

export const contactInquiry = pgTable("contact_inquiry", {
  id: uuid("id").defaultRandom().primaryKey(),
  submissionKey: uuid("submission_key").notNull().unique(),
  submissionFingerprint: text("submission_fingerprint").notNull(),
  name: text("name").notNull(),
  message: text("message").notNull(),
  phone: text("phone"),
  email: text("email"),
  topic: text("topic", { enum: inquiryTopics }).notNull(),
  audience: text("audience", { enum: ["home", "business"] }),
  project: text("project", { enum: businessProjectCodes }),
  maintenanceService: text("maintenance_service", { enum: maintenanceServiceCodes }),
  orderNumber: text("order_number"),
  status: text("status", { enum: inquiryStatuses }).default("new").notNull(),
  assigneeId: text("assignee_id").references(() => user.id, { onDelete: "set null" }),
  revision: integer("revision").default(0).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("contact_inquiry_list_idx").on(table.createdAt, table.id),
  index("contact_inquiry_assignee_idx").on(table.assigneeId),
  check("contact_inquiry_contact_check", sql`${table.phone} IS NOT NULL OR ${table.email} IS NOT NULL`),
  check("contact_inquiry_topic_check", sql`
    ${table.topic} IN ('installation', 'autonomous-power', 'maintenance', 'equipment', 'order-question', 'other')
    AND (${table.audience} IS NULL OR (${table.audience} IN ('home', 'business') AND ${table.topic} = 'installation')
      OR (${table.audience} = 'home' AND ${table.topic} = 'autonomous-power'))
    AND (${table.project} IS NULL OR (${table.project} IN ('business-property', 'investor-park')
      AND ${table.audience} IS NOT DISTINCT FROM 'business' AND ${table.topic} = 'installation'))
    AND (${table.maintenanceService} IS NULL OR (${table.maintenanceService} IN ('panel-cleaning', 'grounds-care', 'technical-maintenance')
      AND ${table.topic} = 'maintenance'))
    AND (${table.orderNumber} IS NULL OR ${table.topic} = 'order-question')
  `),
  check("contact_inquiry_status_check", sql`
    ${table.revision} >= 0 AND (
      (${table.status} = 'new' AND ${table.assigneeId} IS NULL) OR ${table.status} IN ('in-progress', 'closed')
    )
  `),
]);

export const contactInquiryUpload = pgTable("contact_inquiry_upload", {
  submissionKey: uuid("submission_key").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  cleanupAfter: timestamp("cleanup_after", { withTimezone: true }).notNull(),
}, (table) => [index("contact_inquiry_upload_cleanup_idx").on(table.cleanupAfter)]);

export const contactInquiryAttachment = pgTable("contact_inquiry_attachment", {
  id: uuid("id").defaultRandom().primaryKey(),
  reservationKey: uuid("reservation_key").references(() => contactInquiryUpload.submissionKey),
  inquiryId: uuid("inquiry_id").references(() => contactInquiry.id),
  originalFilename: text("original_filename").notNull(),
  mimeType: text("mime_type", { enum: inquiryAttachmentMimeTypes }).notNull(),
  byteSize: integer("byte_size").notNull(),
  position: integer("position").notNull(),
}, (table) => [
  uniqueIndex("contact_inquiry_attachment_inquiry_idx").on(table.inquiryId, table.position),
  uniqueIndex("contact_inquiry_attachment_reservation_idx").on(table.reservationKey, table.position),
  check("contact_inquiry_attachment_owner_check", sql`num_nonnulls(${table.reservationKey}, ${table.inquiryId}) = 1`),
  check("contact_inquiry_attachment_file_check", sql`
    ${table.position} BETWEEN 0 AND 4 AND ${table.byteSize} BETWEEN 1 AND 10485760
    AND ${table.mimeType} IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')
  `),
]);

export const contactInquiryNotification = pgTable("contact_inquiry_notification", {
  inquiryId: uuid("inquiry_id").notNull().references(() => contactInquiry.id, { onDelete: "cascade" }),
  recipientSlot: integer("recipient_slot").notNull(),
  status: text("status", { enum: ["pending", "processing", "sent", "failed"] }).default("pending").notNull(),
  attempts: integer("attempts").default(0).notNull(),
  nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).defaultNow().notNull(),
  claimToken: uuid("claim_token"),
  lastError: text("last_error"),
}, (table) => [
  primaryKey({ columns: [table.inquiryId, table.recipientSlot] }),
  index("contact_inquiry_notification_due_idx").on(table.status, table.nextAttemptAt),
  check("contact_inquiry_notification_slot_check", sql`${table.recipientSlot} IN (1, 2)`),
  check("contact_inquiry_notification_state_check", sql`
    ${table.attempts} >= 0 AND (
      (${table.status} = 'processing' AND ${table.claimToken} IS NOT NULL)
      OR (${table.status} IN ('pending', 'sent', 'failed') AND ${table.claimToken} IS NULL)
    )
  `),
]);
