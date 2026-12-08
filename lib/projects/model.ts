import { supportedLocales, type SupportedLocale } from "@/app/[locale]/_lib/routes";

export const projectTypes = ["home", "business", "investor_park"] as const;
export type ProjectType = (typeof projectTypes)[number];
export type ProjectStatus = "draft" | "published" | "hidden";
export const projectMoneyFields = ["cost", "billBefore", "billAfter", "revenue"] as const;
export const projectPhotoLimit = 12;

export type ProjectText = { title: string; description: string };
export type ProjectContent = {
  type: ProjectType | "";
  locality: string;
  featured: boolean;
  translations: Record<SupportedLocale, ProjectText>;
  cost: string;
  billBefore: string;
  billAfter: string;
  comparableBills: boolean;
  revenue: string;
  revenueFrom: string;
  revenueTo: string;
};

export type ProjectPhoto = { id: string; filename: string };
export type ProjectMedia = { revision: number; photos: ProjectPhoto[] };
export type ManagedProject = ProjectMedia & {
  id: string;
  status: ProjectStatus;
  content: ProjectContent;
};

export type ProjectField = "type" | "locality" | "photos" | (typeof projectMoneyFields)[number]
  | "revenueFrom" | "revenueTo" | "comparableBills"
  | `${SupportedLocale}.${keyof ProjectText}`;
export type ProjectFieldErrors = Partial<Record<ProjectField, "required" | "invalid">>;
export type ProjectErrorCode = "forbidden" | "missing" | "invalid" | "stale"
  | "storage" | "photoLimit" | "lastPhoto" | "expired";

export function isProjectType(value: string): value is ProjectType {
  return projectTypes.some((type) => type === value);
}

export function hasProjectTranslation(text?: ProjectText) {
  return Boolean(text?.title.trim() && text.description.trim());
}

export function projectPublicationErrors(content: ProjectContent, photoCount: number) {
  const errors: ProjectFieldErrors = {};
  if (!content.type) errors.type = "required";
  for (const locale of ["bg", "en"] as const) {
    if (!content.translations[locale].title.trim()) errors[`${locale}.title`] = "required";
    if (!content.translations[locale].description.trim()) errors[`${locale}.description`] = "required";
  }
  if (!photoCount) errors.photos = "required";
  return errors;
}

export function projectTranslations<T>(create: (locale: SupportedLocale) => T) {
  return { bg: create("bg"), en: create("en"), tr: create("tr"), uk: create("uk") };
}

export { supportedLocales as projectLocales };
