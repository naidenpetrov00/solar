import "server-only";

import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { contactInquiryNotification } from "@/db/schema/inquiries";
import { dashboardInquiryRouteSlug, localizedPath } from "@/app/[locale]/_lib/routes";
import { getT } from "@/i18n.server";
import { validateEmail } from "@/lib/auth-validation";
import type { EmailDeliveryResult, EmailTransport } from "@/lib/email/delivery";
import { escapeEmailHtml, renderEmailFrame } from "@/lib/email/template-frame";
import { createEmailTransport } from "@/lib/email/transport";
import { orderNotificationLeaseMilliseconds, orderNotificationRetryDelaysMilliseconds } from "@/lib/order-notifications/model";
import { getPublicSiteUrl } from "@/lib/server-env";

type Notification = typeof contactInquiryNotification.$inferSelect;

function configuredRecipients() {
  const first = process.env.INQUIRY_NOTIFICATION_RECIPIENT_1?.trim() ?? "";
  const second = process.env.INQUIRY_NOTIFICATION_RECIPIENT_2?.trim() ?? "";
  const isAddress = (address: string) => !validateEmail(address) && !/[,;<>"\p{Cc}]/u.test(address);
  if (!isAddress(first) || !isAddress(second) || first.toLowerCase() === second.toLowerCase()) return null;
  return { 1: first, 2: second } as const;
}

async function claimNotifications(inquiryId?: string) {
  const now = new Date();
  const claimToken = randomUUID();
  return db.transaction(async (transaction) => {
    const candidates = await transaction.select().from(contactInquiryNotification)
      .where(and(
        inArray(contactInquiryNotification.status, ["pending", "processing"]),
        lte(contactInquiryNotification.nextAttemptAt, now),
        inquiryId ? eq(contactInquiryNotification.inquiryId, inquiryId) : undefined,
      ))
      .orderBy(asc(contactInquiryNotification.nextAttemptAt), asc(contactInquiryNotification.inquiryId),
        asc(contactInquiryNotification.recipientSlot))
      .limit(6).for("update", { skipLocked: true });
    const claimed = [];
    for (const candidate of candidates) {
      const [job] = await transaction.update(contactInquiryNotification).set({
        status: "processing", claimToken,
        attempts: sql`${contactInquiryNotification.attempts} + 1`,
        nextAttemptAt: new Date(now.getTime() + orderNotificationLeaseMilliseconds),
      }).where(jobIdentity(candidate)).returning();
      claimed.push(job);
    }
    return { claimed, claimToken };
  });
}

function jobIdentity({ inquiryId, recipientSlot }: Notification) {
  return and(eq(contactInquiryNotification.inquiryId, inquiryId),
    eq(contactInquiryNotification.recipientSlot, recipientSlot));
}

async function deliver(
  job: Notification, claimToken: string, transport: EmailTransport, recipient: string,
  message: { subject: string; linkLabel: string; origin: URL },
) {
  const href = new URL(localizedPath("bg", dashboardInquiryRouteSlug(job.inquiryId)), message.origin).href;
  let delivery: EmailDeliveryResult;
  try {
    delivery = await transport.send({
      recipient,
      messageId: `<inquiry-${job.inquiryId}-${job.recipientSlot}@${message.origin.hostname.replace(/[^a-z0-9.-]/giu, "") || "localhost"}>`,
      subject: message.subject,
      text: `${message.subject}\n\n${message.linkLabel}\n${href}`,
      html: renderEmailFrame(`<h1>${escapeEmailHtml(message.subject)}</h1><p><a href="${escapeEmailHtml(href)}">${escapeEmailHtml(message.linkLabel)}</a></p>`),
    });
  } catch {
    delivery = { status: "failed", errorCode: "SMTP_TEMPORARY", retryable: true };
  }
  const retryDelay = delivery.status === "failed" && delivery.retryable
    ? orderNotificationRetryDelaysMilliseconds[job.attempts - 1] : undefined;
  const status = retryDelay === undefined ? delivery.status : "pending";
  await db.update(contactInquiryNotification).set({
    status, claimToken: null,
    lastError: delivery.status === "failed" ? delivery.errorCode : null,
    nextAttemptAt: new Date(Date.now() + (retryDelay ?? 0)),
  }).where(and(jobIdentity(job), eq(contactInquiryNotification.claimToken, claimToken)));
  if (status === "failed") console.warn({ event: "inquiry_notification_failed", inquiryId: job.inquiryId, slot: job.recipientSlot });
}

export async function dispatchInquiryNotifications(inquiryId?: string) {
  const recipients = configuredRecipients();
  if (!recipients) {
    console.warn({ event: "inquiry_notification_recipients_unconfigured" });
    return;
  }
  const origin = getPublicSiteUrl();
  const { t } = await getT("inquiries", { lng: "bg" });
  const transport = createEmailTransport();
  const { claimed, claimToken } = await claimNotifications(inquiryId);
  const message = { subject: t("notification.subject"), linkLabel: t("notification.open"), origin };
  const results = await Promise.allSettled(claimed.map((job) =>
    deliver(job, claimToken, transport, job.recipientSlot === 1 ? recipients[1] : recipients[2], message)));
  if (results.some((result) => result.status === "rejected")) throw new Error("Inquiry notification dispatch failed");
}
