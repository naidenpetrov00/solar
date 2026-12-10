import { sql } from "drizzle-orm";
import { boolean, check, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const publicContact = pgTable("public_contact", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  department: text("department"),
  phone: text("phone"),
  email: text("email"),
  visible: boolean("visible").default(true).notNull(),
  revision: integer("revision").default(0).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("public_contact_visible_order_idx").on(table.visible, table.createdAt, table.id),
  check("public_contact_details_check", sql`${table.phone} IS NOT NULL OR ${table.email} IS NOT NULL`),
  check("public_contact_revision_check", sql`${table.revision} >= 0`),
]);
