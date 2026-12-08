import type { ContactFile, SubmissionSnapshot } from "./contact-draft";

export type ContactErrorCode = "invalid" | "unavailable" | "origin" | "challenge" | "rateLimited" | "expired" |
  "conflict" | "storage" | "attachmentInvalid" | "fileSize" | "fileType" | "fileCount" |
  "fileMissing" | "uploadFailed" | "unknownDelivery";

const errorCodes: ContactErrorCode[] = [
  "invalid", "unavailable", "origin", "challenge", "rateLimited", "expired", "conflict", "storage", "attachmentInvalid",
];

export type ContactIssue = { code: ContactErrorCode; field?: string; filename?: string; notRecorded?: boolean };

export class ContactRequestError extends Error {
  constructor(readonly issue: ContactIssue) { super(issue.code); }
}

type UploadAuthorization = { attachmentId: string; url: string; fields: Record<string, string> };

async function postContact(path: string, value: object, timeout: number) {
  try {
    const response = await fetch(path, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(value),
      signal: AbortSignal.timeout(timeout), cache: "no-store",
    });
    const body = await response.json() as { code?: string; field?: string; notRecorded?: unknown; uploads?: unknown; inquiryId?: unknown };
    if (!response.ok) {
      const code = errorCodes.find((code) => code === body.code) ?? "unavailable";
      throw new ContactRequestError({ code, field: typeof body.field === "string" ? body.field : undefined, notRecorded: body.notRecorded === true });
    }
    return body;
  } catch (error) {
    if (error instanceof ContactRequestError) throw error;
    throw new ContactRequestError({ code: "unavailable" });
  }
}

function isUploadAuthorization(value: unknown): value is UploadAuthorization {
  if (!value || typeof value !== "object") return false;
  const entry = value as Partial<UploadAuthorization>;
  return typeof entry.attachmentId === "string" && typeof entry.url === "string" &&
    Boolean(entry.fields && typeof entry.fields === "object" && Object.values(entry.fields).every((field) => typeof field === "string"));
}

export async function reserveContactFiles(submissionKey: string, files: ContactFile[], token: string) {
  const { uploads } = await postContact("/api/contact/inquiry-uploads", {
    submissionKey, token, files: files.map(({ filename, mimeType, byteSize }) => ({ filename, mimeType, byteSize })),
  }, 20_000);
  if (!Array.isArray(uploads) || uploads.length !== files.length || !uploads.every(isUploadAuthorization)) {
    throw new ContactRequestError({ code: "unavailable" });
  }
  return uploads;
}

export async function uploadContactFile(authorization: UploadAuthorization, file: File) {
  const data = new FormData();
  for (const [key, value] of Object.entries(authorization.fields)) data.append(key, value);
  data.append("file", file, file.name);
  const response = await fetch(authorization.url, {
    method: "POST", body: data, credentials: "omit", signal: AbortSignal.timeout(90_000),
  });
  if (!response.ok) throw new ContactRequestError({ code: "uploadFailed" });
}

export async function sendContactSnapshot(snapshot: SubmissionSnapshot, token: string) {
  const { inquiryId } = await postContact("/api/contact/inquiries", { ...snapshot, token }, 65_000);
  if (typeof inquiryId !== "string" || !inquiryId) throw new ContactRequestError({ code: "unavailable" });
}
