export const supportedLocales = ["bg", "en", "tr", "uk"] as const;
export type SupportedLocale = (typeof supportedLocales)[number];

const openGraphLocaleBySiteLocale: Record<SupportedLocale, string> = {
  bg: "bg_BG",
  en: "en_GB",
  tr: "tr_TR",
  uk: "uk_UA",
};

export function openGraphLocale(locale: string) {
  return openGraphLocaleBySiteLocale[locale as SupportedLocale] ?? "bg_BG";
}

export const dashboardRouteSlug = "dashboard";
export const dashboardCatalogRouteSlug = "dashboard/catalog";
export const dashboardPromotionsRouteSlug = "dashboard/catalog/promotions";
export const dashboardMaintenanceRouteSlug = "dashboard/services/maintenance";
export const dashboardProjectsRouteSlug = "dashboard/projects";
export const dashboardUsersRouteSlug = "dashboard/users";
export const dashboardOrdersRouteSlug = "dashboard/orders";
export const dashboardInquiriesRouteSlug = "dashboard/inquiries";
export const dashboardContactsRouteSlug = "dashboard/contacts";
export const customerOrdersRouteSlug = "account/orders";
export const accessDeniedRouteSlug = "access-denied";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

export function dashboardOrderRouteSlug(orderId: string) {
  return `${dashboardOrdersRouteSlug}/${orderId}`;
}

export function dashboardInquiryRouteSlug(inquiryId: string) {
  return `${dashboardInquiriesRouteSlug}/${inquiryId}`;
}

export function isDashboardInquiryRouteSlug(slug: string) {
  const prefix = `${dashboardInquiriesRouteSlug}/`;
  return slug === dashboardInquiriesRouteSlug ||
    (slug.startsWith(prefix) && uuidPattern.test(slug.slice(prefix.length)));
}

export function dashboardProjectRouteSlug(projectId: string) {
  return `${dashboardProjectsRouteSlug}/${projectId}`;
}

export function isDashboardProjectRouteSlug(slug: string) {
  const prefix = `${dashboardProjectsRouteSlug}/`;
  return slug === dashboardProjectsRouteSlug ||
    (slug.startsWith(prefix) && uuidPattern.test(slug.slice(prefix.length)));
}

export function customerOrderRouteSlug(orderId: string) {
  return `${customerOrdersRouteSlug}/${orderId}`;
}

export function isDashboardOrderRouteSlug(slug: string) {
  if (slug === dashboardOrdersRouteSlug) return true;
  const prefix = `${dashboardOrdersRouteSlug}/`;
  return slug.startsWith(prefix) && uuidPattern.test(slug.slice(prefix.length));
}

export function isCustomerOrderRouteSlug(slug: string) {
  if (slug === customerOrdersRouteSlug) return true;
  const prefix = `${customerOrdersRouteSlug}/`;
  return slug.startsWith(prefix) && uuidPattern.test(slug.slice(prefix.length));
}

export const publicUtilityRouteSlugs = [
  "cart",
  "checkout",
  "checkout/confirmation",
  "privacy",
  "terms",
] as const;

export const routeDefinitions = [
  { slug: "", key: "home", placement: "home" },
  { slug: "for-home", key: "forHome", placement: "primary" },
  { slug: "for-business", key: "forBusiness", placement: "primary" },
  { slug: "maintenance", key: "maintenance", placement: "primary" },
  { slug: "shop", key: "shop", placement: "primary" },
  { slug: "projects", key: "projects", placement: "primary" },
  { slug: "contact", key: "contact", placement: "contact" },
] as const;

export const authRouteSlugs = [
  "sign-up",
  "sign-in",
  "forgot-password",
  "reset-password",
  "verify-email",
] as const;

export type AuthRouteSlug = (typeof authRouteSlugs)[number];
export type SocialProviderSlug = "google" | "facebook";

export function localizedPath(locale: string, slug = "") {
  const path = slug ? `/${slug}` : "/";
  return locale === "bg" ? path : `/${locale}${path}`;
}

export function localizedAlternates(slug = "") {
  return {
    ...Object.fromEntries(
      supportedLocales.map((locale) => [locale, localizedPath(locale, slug)]),
    ),
    "x-default": localizedPath("bg", slug),
  };
}

export function isAuthRouteSlug(slug: string): slug is AuthRouteSlug {
  return authRouteSlugs.some((authSlug) => authSlug === slug);
}

export function isLocaleEquivalentSlug(slug: string) {
  return (
    slug === "" ||
    publicUtilityRouteSlugs.some((utilitySlug) => utilitySlug === slug) ||
    slug === dashboardRouteSlug ||
    slug === dashboardCatalogRouteSlug ||
    slug === dashboardPromotionsRouteSlug ||
    slug === dashboardMaintenanceRouteSlug ||
    slug === dashboardContactsRouteSlug ||
    isDashboardProjectRouteSlug(slug) ||
    slug === dashboardUsersRouteSlug ||
    isDashboardOrderRouteSlug(slug) ||
    isDashboardInquiryRouteSlug(slug) ||
    isCustomerOrderRouteSlug(slug) ||
    slug === accessDeniedRouteSlug ||
    routeDefinitions.some((route) => route.slug === slug) ||
    authRouteSlugs.some((authSlug) => authSlug === slug)
  );
}
