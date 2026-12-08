import "server-only";

import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { contactInquiry, contactInquiryNotification } from "@/db/schema/inquiries";
import { maintenanceService } from "@/db/schema/maintenance-services";
import { InquiryError } from "./errors";
import { inquiryRecipientSlots } from "./model";
import { finalizeInquiryAttachments } from "./uploads";
import { normalizeInquiry, type InquirySubmissionInput } from "./validation";
import { scheduleInquiryWork } from "./work";

export async function submitInquiry(input: InquirySubmissionInput): Promise<{ inquiryId: string }> {
  const { submissionKey, attachmentIds, ...values } = normalizeInquiry(input);
  const submissionFingerprint = createHash("sha256")
    .update(JSON.stringify({ ...values, attachmentIds })).digest("hex");
  const result = await db.transaction(async (transaction) => {
    // Let the unique key serialize concurrent attempts before touching S3 or enqueueing email.
    const [created] = await transaction.insert(contactInquiry)
      .values({ ...values, submissionKey, submissionFingerprint })
      .onConflictDoNothing({ target: contactInquiry.submissionKey })
      .returning({ id: contactInquiry.id });
    if (!created) {
      const [existing] = await transaction.select({
        id: contactInquiry.id, fingerprint: contactInquiry.submissionFingerprint,
      }).from(contactInquiry).where(eq(contactInquiry.submissionKey, submissionKey));
      if (!existing || existing.fingerprint !== submissionFingerprint) throw new InquiryError("conflict", "submissionKey");
      return { id: existing.id, created: false };
    }

    if (attachmentIds.length) await finalizeInquiryAttachments(transaction, submissionKey, created.id, attachmentIds);
    if (values.maintenanceService) {
      const [active] = await transaction.select({ code: maintenanceService.code }).from(maintenanceService)
        .where(and(eq(maintenanceService.code, values.maintenanceService), eq(maintenanceService.isActive, true)))
        .for("share");
      if (!active) throw new InquiryError("invalid", "maintenanceService");
    }
    await transaction.insert(contactInquiryNotification)
      .values(inquiryRecipientSlots.map((recipientSlot) => ({ inquiryId: created.id, recipientSlot })));
    return { id: created.id, created: true };
  });

  if (result.created) scheduleInquiryWork(result.id, attachmentIds);
  return { inquiryId: result.id };
}
