import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { dispatchInquiryNotifications } from "./notifications";
import { cleanupSubmittedInquiryUploads } from "./upload-cleanup";

export function scheduleInquiryWork(inquiryId: string, attachmentIds: string[]) {
  try {
    after(async () => {
      const results = await Promise.allSettled([
        dispatchInquiryNotifications(inquiryId),
        cleanupSubmittedInquiryUploads(attachmentIds),
      ]);
      if (results.some((result) => result.status === "rejected")) console.warn({ event: "inquiry_post_commit_work_failed" });
    });
  } catch {
    console.warn({ event: "inquiry_post_commit_schedule_failed" });
  }
}

export function authenticateInquiryWork(request: Request) {
  const secret = process.env.INQUIRY_DISPATCH_SECRET;
  if (!secret || Buffer.byteLength(secret, "utf8") < 32 || secret.startsWith("replace-with-")) {
    throw new Error("INQUIRY_DISPATCH_SECRET is not configured securely.");
  }
  const authorization = request.headers.get("authorization") ?? "";
  const supplied = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  const digest = (value: string) => createHash("sha256").update(value, "utf8").digest();
  return timingSafeEqual(digest(secret), digest(supplied));
}
