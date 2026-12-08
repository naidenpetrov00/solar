import "server-only";

import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { contactInquiryAttachment } from "@/db/schema/inquiries";
import { isUuid } from "@/lib/catalog/model";
import { inquiryAttachmentKeys, S3CatalogAssetStorage } from "@/lib/storage/s3-catalog-asset-storage";
import { InquiryError } from "./errors";
import { assertInquiryViewer } from "./management";

export async function readInquiryAttachment(userId: string, inquiryId: string, attachmentId: string, signal: AbortSignal) {
  await assertInquiryViewer(userId);
  if (!isUuid(inquiryId) || !isUuid(attachmentId)) throw new InquiryError("missing");
  const [file] = await db.select({
    id: contactInquiryAttachment.id,
    filename: contactInquiryAttachment.originalFilename,
    mimeType: contactInquiryAttachment.mimeType,
  }).from(contactInquiryAttachment).where(and(
    eq(contactInquiryAttachment.inquiryId, inquiryId), eq(contactInquiryAttachment.id, attachmentId),
  ));
  if (!file) throw new InquiryError("missing");
  const storage = new S3CatalogAssetStorage();
  const body = await storage.readInquiryAttachment(inquiryAttachmentKeys(file.id).finalKey, signal);
  if (!body) throw new InquiryError("missing");
  return { ...file, body };
}
