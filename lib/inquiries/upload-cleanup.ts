import "server-only";

import { and, asc, eq, lte } from "drizzle-orm";
import { db } from "@/db";
import { contactInquiryAttachment, contactInquiryUpload } from "@/db/schema/inquiries";
import { inquiryAttachmentKeys, S3CatalogAssetStorage } from "@/lib/storage/s3-catalog-asset-storage";
import { listReservedAttachments } from "./uploads";

function dueForCleanup() {
  const now = new Date();
  return and(lte(contactInquiryUpload.expiresAt, now), lte(contactInquiryUpload.cleanupAfter, now));
}

async function cleanupInquiryUpload(submissionKey: string) {
  await db.transaction(async (transaction) => {
    // Recheck under the finalizer's lock. A committed inquiry has no reservation to clean.
    const [reservation] = await transaction.select().from(contactInquiryUpload)
      .where(and(eq(contactInquiryUpload.submissionKey, submissionKey), dueForCleanup()))
      .for("update", { skipLocked: true });
    if (!reservation) return;
    const rows = await listReservedAttachments(transaction, submissionKey);
    try {
      const storage = new S3CatalogAssetStorage();
      for (const { id } of rows) {
        const { finalKey, temporaryKey } = inquiryAttachmentKeys(id);
        await storage.deleteInquiryAttachment(finalKey);
        await storage.deleteInquiryAttachment(temporaryKey);
      }
    } catch {
      console.warn({ event: "inquiry_upload_cleanup_retry" });
      await transaction.update(contactInquiryUpload).set({ cleanupAfter: new Date(Date.now() + 5 * 60_000) })
        .where(eq(contactInquiryUpload.submissionKey, submissionKey));
      return;
    }
    await transaction.delete(contactInquiryAttachment).where(eq(contactInquiryAttachment.reservationKey, submissionKey));
    await transaction.delete(contactInquiryUpload).where(eq(contactInquiryUpload.submissionKey, submissionKey));
  });
}

export async function cleanupExpiredInquiryUploads() {
  const due = await db.select({ key: contactInquiryUpload.submissionKey }).from(contactInquiryUpload)
    .where(dueForCleanup()).orderBy(asc(contactInquiryUpload.cleanupAfter)).limit(4);
  for (const { key } of due) await cleanupInquiryUpload(key);
}

export async function cleanupSubmittedInquiryUploads(attachmentIds: string[]) {
  if (attachmentIds.length === 0) return;
  const storage = new S3CatalogAssetStorage();
  // Signed POSTs can still be replayed until they expire. The pending-prefix lifecycle is the fallback.
  await Promise.all(attachmentIds.map((id) => storage.deleteInquiryAttachment(inquiryAttachmentKeys(id).temporaryKey)));
}
