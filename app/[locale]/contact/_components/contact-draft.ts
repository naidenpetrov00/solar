import type { InquirySelection } from "@/lib/inquiries/contact-intent";
import { inquiryAttachmentLimit, inquiryAttachmentMaxBytes, inquiryAttachmentMimeTypes, type InquiryAttachmentMimeType, type InquiryTopic } from "@/lib/inquiries/model";
import { normalizeInquiryUpload } from "@/lib/inquiries/validation";
import type { MaintenanceServiceCode } from "@/lib/maintenance/model";

export type ContactFields = {
  name: string; topic: string; message: string; phone: string; email: string;
  audience: string; project: string; maintenanceService: string; orderNumber: string;
};

export type ContactFile = {
  localId: string;
  filename: string;
  mimeType: InquiryAttachmentMimeType;
  byteSize: number;
  fingerprint: string;
  attachmentId?: string;
  uploaded: boolean;
  reupload: boolean;
};

export type SubmissionSnapshot = ContactFields & { submissionKey: string; attachmentIds: string[] };
export type ContactIntent = InquirySelection & { topic: InquiryTopic };
export type ContactDraft = {
  fields: ContactFields;
  intent: string;
  files: ContactFile[];
  submissionKey?: string;
  reservationStarted: boolean;
  pending?: SubmissionSnapshot;
};

const storageKey = "solar-contact-draft:v1";
const extensions: Record<string, InquiryAttachmentMimeType> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf",
};

function selection(intent?: ContactIntent) {
  return {
    topic: intent?.topic ?? "", audience: intent?.audience ?? "", project: intent?.project ?? "",
    maintenanceService: intent?.maintenanceService ?? "", orderNumber: "",
  };
}

export function contactDraftIntentKey(intent?: ContactIntent) {
  return JSON.stringify(selection(intent));
}

export function newContactDraft(intent: ContactIntent | undefined, intentKey: string): ContactDraft {
  return {
    fields: { name: "", message: "", phone: "", email: "", ...selection(intent) },
    intent: intentKey, files: [], reservationStarted: false,
  };
}

export function restoreContactDraft(
  intent: ContactIntent | undefined, intentKey: string, activeServices: readonly MaintenanceServiceCode[] | null,
): ContactDraft {
  const initial = newContactDraft(intent, intentKey);
  try {
    const stored = JSON.parse(sessionStorage.getItem(storageKey) ?? "null") as ContactDraft | null;
    if (!stored || !Array.isArray(stored.files) || stored.files.length > inquiryAttachmentLimit ||
        !stored.fields || Object.keys(initial.fields).some((key) => typeof stored.fields[key as keyof ContactFields] !== "string") ||
        (stored.pending && (stored.pending.submissionKey !== stored.submissionKey || !Array.isArray(stored.pending.attachmentIds)))) return initial;
    if (stored.pending) return stored;

    const { topic, maintenanceService } = stored.fields;
    if (topic === "maintenance" && maintenanceService && activeServices && !activeServices.some((code) => code === maintenanceService)) {
      const updated = { ...stored, intent: intentKey, fields: { ...stored.fields, maintenanceService: "" } };
      storeContactDraft(updated);
      return updated;
    }
    const sameIntent = stored.intent === intentKey || stored.intent === contactDraftIntentKey(intent);
    return sameIntent
      ? { ...stored, intent: intentKey }
      : { ...stored, intent: intentKey, fields: { ...stored.fields, ...selection(intent) } };
  } catch {
    return initial;
  }
}

export function storeContactDraft(draft?: ContactDraft) {
  try {
    if (draft) sessionStorage.setItem(storageKey, JSON.stringify(draft));
    else sessionStorage.removeItem(storageKey);
  } catch { /* The in-memory draft still supports retry. */ }
}

export function resetContactAttempt(draft: ContactDraft, files = draft.files): ContactDraft {
  return {
    ...draft, submissionKey: crypto.randomUUID(), pending: undefined, reservationStarted: false,
    files: files.map((file) => ({
      ...file, attachmentId: undefined, uploaded: false,
      reupload: file.reupload || Boolean(file.attachmentId),
    })),
  };
}

export function changeContactFiles(draft: ContactDraft, files: ContactFile[]) {
  return draft.reservationStarted ? resetContactAttempt(draft, files) : { ...draft, files };
}

export function changeContactField(fields: ContactFields, field: keyof ContactFields, value: string): ContactFields {
  const next = { ...fields, [field]: value };
  if (field === "topic") {
    next.audience = value === "autonomous-power" ? "home" : "";
    next.project = "";
    next.maintenanceService = "";
    next.orderNumber = "";
  }
  if (field === "audience" && value !== "business") next.project = "";
  return next;
}

export async function describeContactFile(file: File): Promise<ContactFile> {
  if (file.size < 1 || file.size > inquiryAttachmentMaxBytes) throw new Error("fileSize");
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const mimeType = inquiryAttachmentMimeTypes.find((type) => type === (file.type || extensions[ext]));
  if (!mimeType) throw new Error("fileType");
  const { originalFilename } = normalizeInquiryUpload({ filename: file.name, mimeType, byteSize: file.size });
  const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  const fingerprint = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return {
    localId: crypto.randomUUID(), filename: originalFilename, mimeType, byteSize: file.size,
    fingerprint, uploaded: false, reupload: false,
  };
}

export function sameContactFile(a: ContactFile, b: ContactFile) {
  return a.filename === b.filename && a.mimeType === b.mimeType && a.byteSize === b.byteSize && a.fingerprint === b.fingerprint;
}
