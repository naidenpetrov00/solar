import { cleanExpiredContactLimits } from "@/lib/contact/rate-limit";
import { getContactFormConfig } from "@/lib/contact/config";
import { reportEmailOutboxHealth } from "@/lib/email/outbox-health";
import { dispatchInquiryNotifications } from "@/lib/inquiries/notifications";
import { cleanupExpiredInquiryUploads } from "@/lib/inquiries/upload-cleanup";
import { authenticateInquiryWork } from "@/lib/inquiries/work";

export const runtime = "nodejs";

const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  try {
    if (!authenticateInquiryWork(request)) return new Response(null, { status: 401, headers });
    const results = await Promise.allSettled([
      reportEmailOutboxHealth("inquiries"),
      dispatchInquiryNotifications(),
      cleanupExpiredInquiryUploads(),
      getContactFormConfig() ? cleanExpiredContactLimits() : undefined,
    ]);
    if (results.some((result) => result.status === "rejected")) throw new Error("Inquiry background work failed");
    return new Response(null, { status: 204, headers });
  } catch {
    console.error({ event: "inquiry_background_work_failed" });
    return new Response(null, { status: 500, headers });
  }
}
