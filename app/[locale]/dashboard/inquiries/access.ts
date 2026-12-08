import "server-only";

import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/authorization";
import { InquiryError } from "@/lib/inquiries/errors";
import { hasPermission } from "@/lib/permission-policy";
import { localizedAuthPath } from "../../_lib/auth-routes";
import { safeAuthReturnPath } from "../../_lib/return-paths";
import { accessDeniedRouteSlug, localizedPath, supportedLocales, type SupportedLocale } from "../../_lib/routes";

export function inquiryPageLocale(value: string) {
  const locale = supportedLocales.find((item) => item === value);
  if (!locale) notFound();
  return locale;
}

export async function requireInquiryPageUser(locale: SupportedLocale, slug: string) {
  const actor = await getCurrentUser();
  if (!actor) {
    redirect(localizedAuthPath(locale, "sign-in", safeAuthReturnPath(localizedPath(locale, slug), locale)));
  }
  if (!hasPermission(actor.role, "inquiries:view")) redirect(localizedPath(locale, accessDeniedRouteSlug));
  return actor;
}

export function handleInquiryPageError(locale: SupportedLocale, error: unknown): never {
  if (error instanceof InquiryError) {
    if (error.code === "missing") notFound();
    if (error.code === "forbidden") redirect(localizedPath(locale, accessDeniedRouteSlug));
  }
  throw error;
}
