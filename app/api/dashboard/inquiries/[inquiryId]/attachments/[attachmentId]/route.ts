import { requirePermission } from "@/lib/authorization";
import { InquiryError } from "@/lib/inquiries/errors";
import { readInquiryAttachment } from "@/lib/inquiries/read-attachment";
import { AuthorizationError } from "@/lib/permission-policy";

export const runtime = "nodejs";

const headers = {
  "Cache-Control": "private, no-store",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
};

export async function GET(request: Request, { params }: { params: Promise<{ inquiryId: string; attachmentId: string }> }) {
  try {
    const actor = await requirePermission("inquiries:view");
    const { inquiryId, attachmentId } = await params;
    const { body, filename, mimeType } = await readInquiryAttachment(actor.id, inquiryId, attachmentId, request.signal);
    const encodedFilename = encodeURIComponent(filename).replace(/['()*]/gu, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
    return new Response(body, {
      headers: {
        ...headers,
        "Content-Type": mimeType,
        "Content-Disposition": `attachment; filename*=UTF-8''${encodedFilename}`,
      },
    });
  } catch (error) {
    if (error instanceof AuthorizationError) return new Response(null, { status: error.status, headers });
    if (error instanceof InquiryError && error.code === "forbidden") return new Response(null, { status: 403, headers });
    if ((error instanceof InquiryError && error.code === "missing") ||
        (error instanceof Error && ["NoSuchKey", "NotFound"].includes(error.name))) {
      return new Response(null, { status: 404, headers });
    }
    console.warn({ event: "inquiry_attachment_read_failed" });
    return new Response(null, { status: 503, headers });
  }
}
