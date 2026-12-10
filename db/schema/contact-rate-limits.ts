import { check, index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const contactRateLimit = pgTable("contact_rate_limit", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (table) => [
  index("contact_rate_limit_expiry_idx").on(table.expiresAt),
  check("contact_rate_limit_count_check", sql`${table.count} > 0`),
]);
