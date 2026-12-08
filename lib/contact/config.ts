import "server-only";

import { getPublicSiteUrl } from "@/lib/server-env";

function parseOrigin(value: string) {
  const url = new URL(value);
  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password ||
      url.pathname !== "/" || url.search || url.hash) throw new Error("Invalid contact origin");
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:") throw new Error("Contact origin requires HTTPS");
  return url.origin;
}

export function getContactFormConfig() {
  const siteKey = process.env.CONTACT_TURNSTILE_SITE_KEY?.trim();
  const turnstileSecret = process.env.CONTACT_TURNSTILE_SECRET_KEY?.trim();
  const rateSecret = process.env.CONTACT_RATE_LIMIT_SECRET?.trim();
  const ipHeader = process.env.VERCEL === "1"
    ? "x-vercel-forwarded-for"
    : process.env.CONTACT_CLIENT_IP_HEADER?.trim().toLowerCase();
  if (process.env.CONTACT_FORM_ENABLED !== "true" || !siteKey || !turnstileSecret || !rateSecret ||
      Buffer.byteLength(rateSecret) < 32 || rateSecret.startsWith("replace-with-") ||
      (ipHeader && !/^[a-z0-9-]+$/u.test(ipHeader)) || (process.env.NODE_ENV === "production" && !ipHeader)) return null;

  try {
    const additional = (process.env.CONTACT_ALLOWED_ORIGINS ?? "").split(",").map((value) => value.trim()).filter(Boolean);
    const origins = new Set([getPublicSiteUrl().origin, ...additional].map(parseOrigin));
    return { siteKey, turnstileSecret, rateSecret, ipHeader, origins };
  } catch {
    return null;
  }
}

