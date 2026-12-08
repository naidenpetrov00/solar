import { handlePublicContactRequest } from "@/lib/contact/public-request";

export const runtime = "nodejs";
export const maxDuration = 60;

export function POST(request: Request) {
  return handlePublicContactRequest(request, "submit_inquiry");
}
