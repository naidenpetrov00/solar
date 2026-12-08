import "server-only";

import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/authorization";
import { hasPermission } from "@/lib/permission-policy";
import { ProjectError } from "@/lib/projects/validation";
import { localizedAuthPath } from "../../_lib/auth-routes";
import { safeAuthReturnPath } from "../../_lib/return-paths";
import { accessDeniedRouteSlug, localizedPath, supportedLocales, type SupportedLocale } from "../../_lib/routes";

export function projectPageLocale(locale: string): SupportedLocale {
  const match = supportedLocales.find((item) => item === locale);
  if (!match) notFound();
  return match;
}

export async function requireProjectPageUser(locale: SupportedLocale, slug: string) {
  const user = await getCurrentUser();
  if (!user) {
    redirect(localizedAuthPath(locale, "sign-in", safeAuthReturnPath(localizedPath(locale, slug), locale)));
  }
  if (!hasPermission(user.role, "projects:view")) redirect(localizedPath(locale, accessDeniedRouteSlug));
  return user;
}

export function projectPageError(locale: SupportedLocale, error: unknown): never {
  if (error instanceof ProjectError) {
    if (error.code === "missing") notFound();
    if (error.code === "forbidden") redirect(localizedPath(locale, accessDeniedRouteSlug));
  }
  throw error;
}

