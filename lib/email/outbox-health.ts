import "server-only";

import { and, count, eq, lte, or } from "drizzle-orm";

import { db } from "@/db";
import { contactInquiryNotification } from "@/db/schema/inquiries";
import { orderNotificationOutbox } from "@/db/schema/order-notifications";
import { orderNotificationLeaseMilliseconds } from "@/lib/order-notifications/model";

const pendingGraceMilliseconds = 5 * 60_000;

function readOrderIssues(now: Date, pendingCutoff: Date) {
  const queue = orderNotificationOutbox;
  const expiredClaimCutoff = new Date(now.getTime() - orderNotificationLeaseMilliseconds);

  return db.select({ status: queue.status, total: count() })
    .from(queue)
    .where(or(
      and(eq(queue.status, "pending"), lte(queue.nextAttemptAt, pendingCutoff)),
      and(eq(queue.status, "processing"), lte(queue.claimedAt, expiredClaimCutoff)),
      eq(queue.status, "failed"),
    ))
    .groupBy(queue.status);
}

function readInquiryIssues(now: Date, pendingCutoff: Date) {
  const queue = contactInquiryNotification;

  return db.select({ status: queue.status, total: count() })
    .from(queue)
    .where(or(
      and(eq(queue.status, "pending"), lte(queue.nextAttemptAt, pendingCutoff)),
      // Processing inquiries use the next-attempt timestamp as the claim deadline.
      and(eq(queue.status, "processing"), lte(queue.nextAttemptAt, now)),
      eq(queue.status, "failed"),
    ))
    .groupBy(queue.status);
}

export async function reportEmailOutboxHealth(queue: "orders" | "inquiries") {
  try {
    const now = new Date();
    const pendingCutoff = new Date(now.getTime() - pendingGraceMilliseconds);
    const issues = queue === "orders"
      ? await readOrderIssues(now, pendingCutoff)
      : await readInquiryIssues(now, pendingCutoff);
    if (issues.length === 0) return;

    const totals = new Map(issues.map(({ status, total }) => [status, total]));
    console.warn({
      event: "email_outbox_unhealthy",
      queue,
      overduePending: totals.get("pending") ?? 0,
      expiredClaims: totals.get("processing") ?? 0,
      failed: totals.get("failed") ?? 0,
    });
  } catch {
    console.error({ event: "email_outbox_health_check_failed", queue });
  }
}
