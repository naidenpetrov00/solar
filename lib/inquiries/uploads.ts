import "server-only";

import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { contactInquiry, contactInquiryAttachment, contactInquiryUpload } from "@/db/schema/inquiries";
import { CatalogStorageError } from "@/lib/storage/catalog-asset-storage";
import { inquiryAttachmentKeys, S3CatalogAssetStorage } from "@/lib/storage/s3-catalog-asset-storage";
import { InquiryError } from "./errors";
import { inquiryAttachmentLimit } from "./model";
import { inquiryUuid, normalizeInquiryUpload, type InquiryUploadDescriptor } from "./validation";

export type InquiryTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

const reservationDuration = 24 * 60 * 60_000;
const uploadAuthorizationDuration = 10 * 60_000;

export function listReservedAttachments(transaction: InquiryTransaction, submissionKey: string) {
  return transaction.select().from(contactInquiryAttachment)
    .where(eq(contactInquiryAttachment.reservationKey, submissionKey))
    .orderBy(asc(contactInquiryAttachment.position));
}

export async function reserveInquiryAttachments(input: {
  submissionKey: unknown;
  files: InquiryUploadDescriptor[];
}) {
  const submissionKey = inquiryUuid(input.submissionKey, "submissionKey");
  if (!Array.isArray(input.files) || input.files.length < 1 || input.files.length > inquiryAttachmentLimit) {
    throw new InquiryError("invalid", "attachments");
  }
  const files = Array.from(input.files, (file) => {
    if (!file || typeof file !== "object") throw new InquiryError("invalid", "attachments");
    return normalizeInquiryUpload(file);
  });
  const { rows, expiresAt } = await db.transaction(async (transaction) => {
    const expiresAt = new Date(Date.now() + reservationDuration);
    const [created] = await transaction.insert(contactInquiryUpload)
      .values({ submissionKey, expiresAt, cleanupAfter: expiresAt })
      .onConflictDoNothing().returning();
    const [reservation] = created ? [created] : await transaction.select().from(contactInquiryUpload)
      .where(eq(contactInquiryUpload.submissionKey, submissionKey)).for("update");
    if (!reservation || reservation.expiresAt.getTime() <= Date.now()) throw new InquiryError("expired", "attachments");

    const [submitted] = await transaction.select({ id: contactInquiry.id }).from(contactInquiry)
      .where(eq(contactInquiry.submissionKey, submissionKey));
    if (submitted) throw new InquiryError("conflict", "submissionKey");

    if (created) {
      const rows = await transaction.insert(contactInquiryAttachment)
        .values(files.map((file, position) => ({ ...file, position, reservationKey: submissionKey })))
        .returning();
      return { rows: rows.sort((a, b) => a.position - b.position), expiresAt: reservation.expiresAt };
    }
    const rows = await listReservedAttachments(transaction, submissionKey);
    if (rows.length !== files.length || rows.some((row, index) => {
      const file = files[index];
      return row.originalFilename !== file.originalFilename || row.mimeType !== file.mimeType || row.byteSize !== file.byteSize;
    })) throw new InquiryError("conflict", "attachments");
    return { rows, expiresAt: reservation.expiresAt };
  });

  if (expiresAt.getTime() <= Date.now()) throw new InquiryError("expired", "attachments");
  try {
    const storage = new S3CatalogAssetStorage();
    const authorizationEnds = new Date(Math.min(expiresAt.getTime(), Date.now() + uploadAuthorizationDuration));
    return await Promise.all(rows.map(async ({ id, mimeType, byteSize }) => ({
      attachmentId: id,
      ...await storage.authorizeInquiryAttachment({
        uploadId: id, temporaryKey: inquiryAttachmentKeys(id).temporaryKey,
        mimeType, byteSize, disposition: "attachment", expiresAt: authorizationEnds,
      }),
    })));
  } catch {
    throw new InquiryError("storage", "attachments");
  }
}

export async function finalizeInquiryAttachments(
  transaction: InquiryTransaction, submissionKey: string, inquiryId: string, attachmentIds: string[],
) {
  // Cleanup takes this same lock before reading keys or deleting any object.
  const [reservation] = await transaction.select().from(contactInquiryUpload)
    .where(eq(contactInquiryUpload.submissionKey, submissionKey)).for("update");
  if (!reservation || reservation.expiresAt.getTime() <= Date.now()) throw new InquiryError("expired", "attachments");
  const rows = await listReservedAttachments(transaction, submissionKey);
  if (rows.length !== attachmentIds.length || rows.some((row, index) => row.id !== attachmentIds[index])) {
    throw new InquiryError("attachmentInvalid", "attachments");
  }

  let storage: S3CatalogAssetStorage | undefined;
  for (const { id, mimeType, byteSize } of rows) {
    try {
      storage ??= new S3CatalogAssetStorage();
      await storage.finalizeInquiryAttachment({
        uploadId: id, ...inquiryAttachmentKeys(id), mimeType, byteSize, disposition: "attachment",
      });
    } catch (error) {
      const invalid = error instanceof CatalogStorageError &&
        (error.code === "OBJECT_MISMATCH" || error.code === "OBJECT_NOT_FOUND");
      throw new InquiryError(invalid ? "attachmentInvalid" : "storage", id);
    }
  }

  await transaction.update(contactInquiryAttachment).set({ inquiryId, reservationKey: null })
    .where(eq(contactInquiryAttachment.reservationKey, submissionKey));
  await transaction.delete(contactInquiryUpload).where(eq(contactInquiryUpload.submissionKey, submissionKey));
}
