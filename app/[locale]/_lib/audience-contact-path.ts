import type { AudienceContactIntent } from "@/lib/inquiries/contact-intent";
import { contactFormPath } from "./contact-form-path";

export function audienceContactPath(
  locale: string,
  intent: AudienceContactIntent,
) {
  const query = new URLSearchParams({
    audience: intent.audience,
    service: intent.service,
  });

  if ("project" in intent && intent.project) {
    query.set("project", intent.project);
  }

  return contactFormPath(locale, query);
}
