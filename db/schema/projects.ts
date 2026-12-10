import { sql } from "drizzle-orm";
import {
  bigint, boolean, check, index, integer, pgTable, primaryKey, text, timestamp, uuid,
} from "drizzle-orm/pg-core";

export const solarProject = pgTable("solar_project", {
  id: uuid("id").defaultRandom().primaryKey(),
  type: text("type", { enum: ["home", "business", "investor_park"] }),
  status: text("status", { enum: ["draft", "published", "hidden"] })
    .default("draft").notNull(),
  locality: text("locality"),
  featured: boolean("featured").default(false).notNull(),
  costCents: bigint("cost_cents", { mode: "bigint" }),
  billBeforeCents: bigint("bill_before_cents", { mode: "bigint" }),
  billAfterCents: bigint("bill_after_cents", { mode: "bigint" }),
  comparableBills: boolean("comparable_bills").default(false).notNull(),
  revenueCents: bigint("revenue_cents", { mode: "bigint" }),
  revenueFrom: text("revenue_from"),
  revenueTo: text("revenue_to"),
  revision: integer("revision").default(0).notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  publishedAt: timestamp("published_at"),
}, (table) => [
  index("solar_project_public_idx").on(table.status, table.publishedAt, table.id),
  check("solar_project_type_check", sql`${table.type} IN ('home', 'business', 'investor_park')`),
  check("solar_project_status_check", sql`${table.status} IN ('draft', 'published', 'hidden')`),
  check("solar_project_published_check", sql`
    ${table.status} <> 'published' OR (${table.type} IS NOT NULL AND ${table.publishedAt} IS NOT NULL)
  `),
  check("solar_project_amounts_check", sql`
    (${table.costCents} IS NULL OR (${table.type} IS NOT NULL AND ${table.costCents} >= 0))
    AND (${table.billBeforeCents} IS NULL OR (${table.type} IS NOT NULL AND ${table.type} IN ('home', 'business') AND ${table.billBeforeCents} >= 0))
    AND (${table.billAfterCents} IS NULL OR (${table.type} IS NOT NULL AND ${table.type} IN ('home', 'business') AND ${table.billAfterCents} >= 0))
    AND (NOT ${table.comparableBills} OR (${table.billBeforeCents} IS NOT NULL AND ${table.billAfterCents} IS NOT NULL))
  `),
  check("solar_project_revenue_check", sql`
    (${table.revenueCents} IS NULL AND ${table.revenueFrom} IS NULL AND ${table.revenueTo} IS NULL)
    OR (
      ${table.type} IS NOT NULL AND ${table.type} = 'investor_park'
      AND ${table.revenueCents} IS NOT NULL AND ${table.revenueCents} >= 0
      AND ${table.revenueFrom} IS NOT NULL AND ${table.revenueTo} IS NOT NULL
      AND ${table.revenueFrom} ~ '^[1-9][0-9]{3}-(0[1-9]|1[0-2])$'
      AND ${table.revenueTo} ~ '^[1-9][0-9]{3}-(0[1-9]|1[0-2])$'
      AND ${table.revenueFrom} <= ${table.revenueTo}
    )
  `),
]);

export const solarProjectTranslation = pgTable("solar_project_translation", {
  projectId: uuid("project_id").notNull().references(() => solarProject.id, { onDelete: "cascade" }),
  locale: text("locale", { enum: ["bg", "en", "tr", "uk"] }).notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
}, (table) => [
  primaryKey({ columns: [table.projectId, table.locale] }),
  check("solar_project_translation_locale_check", sql`${table.locale} IN ('bg', 'en', 'tr', 'uk')`),
]);

export const solarProjectPhoto = pgTable("solar_project_photo", {
  id: uuid("id").primaryKey(),
  projectId: uuid("project_id").notNull().references(() => solarProject.id),
  actorId: text("actor_id").notNull(),
  state: text("state", { enum: ["pending", "ready", "delete_pending"] }).default("pending").notNull(),
  objectKey: text("object_key").notNull().unique(),
  temporaryKey: text("temporary_key").notNull().unique(),
  originalFilename: text("original_filename").notNull(),
  mimeType: text("mime_type").notNull(),
  byteSize: integer("byte_size").notNull(),
  width: integer("width"),
  height: integer("height"),
  position: integer("position"),
  attachedRevision: integer("attached_revision"),
  expiresAt: timestamp("expires_at").notNull(),
}, (table) => [
  index("solar_project_photo_order_idx").on(table.projectId, table.state, table.position),
  index("solar_project_photo_cleanup_idx").on(table.state, table.expiresAt),
  check("solar_project_photo_state_check", sql`
    (${table.state} = 'ready' AND ${table.position} IS NOT NULL AND ${table.position} >= 0
      AND ${table.attachedRevision} IS NOT NULL AND ${table.attachedRevision} > 0
      AND ${table.width} IS NOT NULL AND ${table.width} BETWEEN 1 AND 2560
      AND ${table.height} IS NOT NULL AND ${table.height} BETWEEN 1 AND 2560)
    OR (${table.state} IN ('pending', 'delete_pending') AND ${table.position} IS NULL)
  `),
  check("solar_project_photo_file_check", sql`
    ${table.mimeType} IN ('image/jpeg', 'image/png', 'image/webp')
    AND ${table.byteSize} BETWEEN 1 AND 10485760
  `),
]);
