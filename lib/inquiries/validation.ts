import { normalizeCustomerName, validateCustomerName, validateEmail } from "@/lib/auth-validation";
import { isUuid } from "@/lib/catalog/model";
import { validateInquirySelection } from "./contact-intent";
import { InquiryError } from "./errors";
import {
  inquiryAttachmentLimit, inquiryAttachmentMaxBytes, inquiryAttachmentMimeTypes, inquiryTopics,
} from "./model";

export function inquiryUuid(value: unknown, field: string) {
  if (typeof value !== "string" || !isUuid(value)) throw new InquiryError("invalid", field);
  return value.toLowerCase();
}

function optionalText(value: unknown, field: string, maximum: number) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.includes("\0")) throw new InquiryError("invalid", field);
  const trimmed = value.trim();
  if (Array.from(trimmed).length > maximum) throw new InquiryError("invalid", field);
  return trimmed || null;
}

export type InquirySubmissionInput = {
  submissionKey: unknown;
  name: unknown;
  message: unknown;
  phone?: unknown;
  email?: unknown;
  topic: unknown;
  audience?: unknown;
  project?: unknown;
  maintenanceService?: unknown;
  orderNumber?: unknown;
  attachmentIds?: unknown;
};

export function normalizeInquiry(input: InquirySubmissionInput) {
  const submissionKey = inquiryUuid(input.submissionKey, "submissionKey");
  const name = normalizeCustomerName(optionalText(input.name, "name", 100) ?? "");
  const message = optionalText(input.message, "message", 5000);
  const phone = optionalText(input.phone, "phone", 80);
  const email = optionalText(input.email, "email", 320);
  if (validateCustomerName(name)) throw new InquiryError("invalid", "name");
  if (!message) throw new InquiryError("invalid", "message");
  if (!phone && !email) throw new InquiryError("invalid", "contact");
  if (email && validateEmail(email)) throw new InquiryError("invalid", "email");
  if (phone && (!/^\+?[0-9().\-\s]+$/u.test(phone) || !/^\d{7,20}$/u.test(phone.replace(/\D/gu, "")))) {
    throw new InquiryError("invalid", "phone");
  }
  const topic = inquiryTopics.find((code) => code === input.topic);
  if (!topic) throw new InquiryError("invalid", "topic");
  const selection = validateInquirySelection(topic,
    optionalText(input.audience, "audience", 16) ?? undefined,
    optionalText(input.project, "project", 32) ?? undefined,
    optionalText(input.maintenanceService, "maintenanceService", 32) ?? undefined,
  );
  if (!selection) throw new InquiryError("invalid", "selection");
  const orderNumber = optionalText(input.orderNumber, "orderNumber", 80);
  if (orderNumber && topic !== "order-question") throw new InquiryError("invalid", "orderNumber");

  const attachments = input.attachmentIds ?? [];
  if (!Array.isArray(attachments) || attachments.length > inquiryAttachmentLimit) {
    throw new InquiryError("invalid", "attachments");
  }
  const attachmentIds = Array.from(attachments, (value) => inquiryUuid(value, "attachments"));
  if (new Set(attachmentIds).size !== attachmentIds.length) throw new InquiryError("invalid", "attachments");
  return { submissionKey, name, message, phone, email, topic, ...selection, orderNumber, attachmentIds };
}

export type InquiryUploadDescriptor = { filename: unknown; mimeType: unknown; byteSize: unknown };

export function normalizeInquiryUpload(descriptor: InquiryUploadDescriptor) {
  const originalFilename = optionalText(descriptor.filename, "filename", 160);
  const mimeType = inquiryAttachmentMimeTypes.find((type) => type === descriptor.mimeType);
  const byteSize = descriptor.byteSize;
  if (!originalFilename || /[/\\\p{Cc}]/u.test(originalFilename)) throw new InquiryError("invalid", "filename");
  if (!mimeType) throw new InquiryError("invalid", "mimeType");
  if (typeof byteSize !== "number" || !Number.isSafeInteger(byteSize) ||
      byteSize < 1 || byteSize > inquiryAttachmentMaxBytes) throw new InquiryError("invalid", "byteSize");
  return { originalFilename, mimeType, byteSize };
}
