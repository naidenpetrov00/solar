import "server-only";

import { isIP } from "node:net";
import { InquiryError } from "@/lib/inquiries/errors";
import { submitInquiry } from "@/lib/inquiries/submit";
import { reserveInquiryAttachments } from "@/lib/inquiries/uploads";
import { inquiryUuid, normalizeInquiry, normalizeInquiryUpload } from "@/lib/inquiries/validation";
import { inquiryAttachmentLimit } from "@/lib/inquiries/model";
import { getContactFormConfig } from "./config";
import { ContactRateError, limitContactAddress, redeemContactAttempt, type ContactOperation } from "./rate-limit";

const requestMaxBytes = 32 * 1024;

class PublicRequestError extends Error {
  constructor(readonly status: number, readonly code: string) { super(code); }
}

function clientAddress(request: Request, ipHeader: string | undefined, hostname: string) {
  const address = ipHeader ? request.headers.get(ipHeader)?.trim() : undefined;
  if (address && isIP(address)) return address.toLowerCase();
  if (!ipHeader && process.env.NODE_ENV !== "production" && ["localhost", "127.0.0.1", "[::1]"].includes(hostname)) {
    return "127.0.0.1";
  }
  throw new PublicRequestError(503, "unavailable");
}

function record(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new PublicRequestError(400, "invalid");
  return value as Record<string, unknown>;
}

async function readJson(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new PublicRequestError(415, "invalid");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new PublicRequestError(400, "invalid");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > requestMaxBytes) {
        await reader.cancel();
        throw new PublicRequestError(413, "invalid");
      }
      text += decoder.decode(value, { stream: true });
    }
    return record(JSON.parse(text + decoder.decode()) as unknown);
  } catch (error) {
    if (error instanceof PublicRequestError) throw error;
    throw new PublicRequestError(400, "invalid");
  } finally {
    reader.releaseLock();
  }
}

async function verifyTurnstile(secret: string, token: string, operation: ContactOperation, hostname: string) {
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret, response: token }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(3500),
    });
    if (!response.ok) throw new PublicRequestError(503, "unavailable");
    const result = record(await response.json());
    if (result.success !== true || result.action !== operation || result.hostname !== hostname) {
      throw new PublicRequestError(403, "challenge");
    }
  } catch (error) {
    if (error instanceof PublicRequestError && error.code === "challenge") throw error;
    throw new PublicRequestError(503, "unavailable");
  }
}

function submissionInput(body: Record<string, unknown>, submissionKey: string) {
  return {
    submissionKey, name: body.name, message: body.message, topic: body.topic, phone: body.phone, email: body.email,
    audience: body.audience, project: body.project, maintenanceService: body.maintenanceService,
    orderNumber: body.orderNumber, attachmentIds: body.attachmentIds,
  };
}

function uploadInput(value: unknown) {
  if (!Array.isArray(value) || !value.length || value.length > inquiryAttachmentLimit) {
    throw new InquiryError("invalid", "attachments");
  }
  return value.map((entry: unknown, index) => {
    const value = record(entry);
    const file = { filename: value.filename, mimeType: value.mimeType, byteSize: value.byteSize };
    try { normalizeInquiryUpload(file); }
    catch (error) {
      if (error instanceof InquiryError) throw new InquiryError("invalid", `file:${index}`);
      throw error;
    }
    return file;
  });
}

function json(body: object, status = 200, retryAfter?: number) {
  return Response.json(body, { status, headers: {
    "Cache-Control": "no-store", ...(retryAfter === undefined ? {} : { "Retry-After": String(retryAfter) }),
  } });
}

export async function handlePublicContactRequest(request: Request, operation: ContactOperation) {
  let submissionStarted = false;
  try {
    const config = getContactFormConfig();
    if (!config) throw new PublicRequestError(503, "unavailable");
    const origin = request.headers.get("origin");
    if (!origin || !config.origins.has(origin)) throw new PublicRequestError(403, "origin");
    const hostname = new URL(origin).hostname;
    await limitContactAddress(config.rateSecret, operation, clientAddress(request, config.ipHeader, hostname));

    const body = await readJson(request);
    const submissionKey = inquiryUuid(body.submissionKey, "submissionKey");
    const token = body.token;
    if (typeof token !== "string" || token.length === 0 || token.length > 2048) throw new PublicRequestError(403, "challenge");
    const files = operation === "reserve_inquiry" ? uploadInput(body.files) : undefined;
    const submission = submissionInput(body, submissionKey);
    if (!files) normalizeInquiry(submission);
    await verifyTurnstile(config.turnstileSecret, token, operation, hostname);
    await redeemContactAttempt(config.rateSecret, operation, submissionKey, token);
    if (files) return json({ uploads: await reserveInquiryAttachments({ submissionKey, files }) });
    submissionStarted = true;
    return json(await submitInquiry(submission));
  } catch (error) {
    if (error instanceof PublicRequestError) return json({ code: error.code }, error.status);
    if (error instanceof ContactRateError) {
      if (error.replayed) return json({ code: "challenge" }, 403);
      return json({ code: "rateLimited", retryAfter: error.retryAfter }, 429, error.retryAfter);
    }
    if (error instanceof InquiryError) {
      const status = error.code === "expired" ? 410 : error.code === "conflict" ? 409 : error.code === "storage" ? 503 : 422;
      const notRecorded = submissionStarted && ["expired", "attachmentInvalid", "invalid", "storage"].includes(error.code);
      return json({ code: error.code, field: error.field, ...(notRecorded ? { notRecorded } : {}) }, status);
    }
    console.warn({ event: "contact_public_request_failed", operation });
    return json({ code: "unavailable" }, 503);
  }
}
