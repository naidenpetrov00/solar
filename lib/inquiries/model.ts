export const inquiryTopics = [
  "installation", "autonomous-power", "maintenance",
  "equipment", "order-question", "other",
] as const;
export const inquiryStatuses = ["new", "in-progress", "closed"] as const;
export const inquiryAttachmentMimeTypes = [
  "image/jpeg", "image/png", "image/webp", "application/pdf",
] as const;
export const inquiryRecipientSlots = [1, 2] as const;
export const inquiryAttachmentLimit = 5;
export const inquiryAttachmentMaxBytes = 10 * 1024 * 1024;

export type InquiryTopic = (typeof inquiryTopics)[number];
export type InquiryAttachmentMimeType = (typeof inquiryAttachmentMimeTypes)[number];
