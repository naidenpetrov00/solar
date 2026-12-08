import { isUuid } from "@/lib/catalog/model";
import { euroCentsToInput } from "@/lib/maintenance/validation";
import {
  isProjectType, projectLocales, projectMoneyFields, projectTranslations,
  type ProjectContent, type ProjectErrorCode, type ProjectFieldErrors,
} from "./model";

const maximumCents = BigInt("9223372036854775807");
const monthPattern = /^[1-9][0-9]{3}-(?:0[1-9]|1[0-2])$/u;

export class ProjectError extends Error {
  constructor(readonly code: ProjectErrorCode, readonly fields?: ProjectFieldErrors) {
    super(code);
  }
}

export function assertProjectId(id: string) {
  if (typeof id !== "string" || !isUuid(id)) throw new ProjectError("missing");
}

function value(form: FormData, key: string) {
  const raw = form.get(key);
  return typeof raw === "string" ? raw.trim() : "";
}

function parseCents(value: string): bigint | null {
  const normalized = value.replace(",", ".");
  if (normalized.length > 20 || !/^(?:0|[1-9][0-9]*)(?:\.[0-9]{1,2})?$/u.test(normalized)) {
    return null;
  }
  const [whole, fraction = ""] = normalized.split(".");
  const cents = BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0"));
  return cents <= maximumCents ? cents : null;
}

export function validateProjectForm(form: FormData) {
  const fields: ProjectFieldErrors = {};
  const typeValue = value(form, "type");
  const type = isProjectType(typeValue) ? typeValue : "";
  if (typeValue && !type) fields.type = "invalid";
  const content: ProjectContent = {
    type,
    locality: value(form, "locality"),
    featured: value(form, "featured") === "on",
    translations: projectTranslations((locale) => ({
      title: value(form, `${locale}.title`),
      description: value(form, `${locale}.description`),
    })),
    cost: type ? value(form, "cost") : "",
    billBefore: type === "home" || type === "business" ? value(form, "billBefore") : "",
    billAfter: type === "home" || type === "business" ? value(form, "billAfter") : "",
    comparableBills: value(form, "comparableBills") === "on" && (type === "home" || type === "business"),
    revenue: type === "investor_park" ? value(form, "revenue") : "",
    revenueFrom: "",
    revenueTo: "",
  };
  if (content.locality.length > 160) fields.locality = "invalid";
  for (const locale of projectLocales) {
    if (content.translations[locale].title.length > 200) fields[`${locale}.title`] = "invalid";
    if (content.translations[locale].description.length > 800) fields[`${locale}.description`] = "invalid";
  }

  const amounts: Record<(typeof projectMoneyFields)[number], bigint | null> = {
    cost: null, billBefore: null, billAfter: null, revenue: null,
  };
  for (const field of projectMoneyFields) {
    if (!content[field]) continue;
    amounts[field] = parseCents(content[field]);
    if (amounts[field] === null) fields[field] = "invalid";
  }
  if (content.comparableBills && (amounts.billBefore === null || amounts.billAfter === null)) {
    fields.comparableBills = "invalid";
  }
  if (content.revenue) {
    content.revenueFrom = value(form, "revenueFrom");
    content.revenueTo = value(form, "revenueTo");
    for (const field of ["revenueFrom", "revenueTo"] as const) {
      if (!content[field]) fields[field] = "required";
      else if (!monthPattern.test(content[field])) fields[field] = "invalid";
    }
    if (!fields.revenueFrom && !fields.revenueTo && content.revenueFrom > content.revenueTo) {
      fields.revenueTo = "invalid";
    }
  }
  if (Object.keys(fields).length) throw new ProjectError("invalid", fields);

  const values = {
    type: content.type || null,
    locality: content.locality || null,
    featured: content.featured,
    costCents: amounts.cost,
    billBeforeCents: amounts.billBefore,
    billAfterCents: amounts.billAfter,
    comparableBills: content.comparableBills,
    revenueCents: amounts.revenue,
    revenueFrom: content.revenueFrom || null,
    revenueTo: content.revenueTo || null,
  } as const;
  for (const field of projectMoneyFields) {
    content[field] = euroCentsToInput(amounts[field]?.toString() ?? null);
  }
  return { content, values };
}
