import { handlePublicContactRequest } from "@/lib/contact/public-request";

export const runtime = "nodejs";

export function POST(request: Request) {
  return handlePublicContactRequest(request, "reserve_inquiry");
}
