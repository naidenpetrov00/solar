"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/authorization";
import { isUuid } from "@/lib/catalog/model";
import { AuthorizationError } from "@/lib/permission-policy";
import type { ContactActionResult, ContactFormValues } from "@/lib/public-contacts/model";
import { ContactStaleError, saveManagedContact } from "@/lib/public-contacts/repository";
import { validateContact } from "@/lib/public-contacts/validation";
import { dashboardContactsRouteSlug, localizedPath, supportedLocales } from "../../_lib/routes";

export async function saveContactAction(
  locale: string, id: string | null, revision: number | null, _previous: ContactActionResult, data: FormData,
): Promise<ContactActionResult> {
  const field = (name: string) => {
    const value = data.get(name);
    return typeof value === "string" ? value : "";
  };
  const values: ContactFormValues = {
    name: field("name"), department: field("department"), phone: field("phone"), email: field("email"),
    visible: field("visible") === "on",
  };
  try {
    const actor = await requirePermission("contacts:manage");
    if (!supportedLocales.some((item) => item === locale) || (id !== null &&
      (!isUuid(id) || revision === null || !Number.isSafeInteger(revision) || revision < 0 || revision >= 2_147_483_647))) {
      return { status: "error", code: "invalid", values };
    }
    const validated = validateContact(values);
    if (validated.field) return { status: "error", code: "invalid", field: validated.field, values };
    await saveManagedContact(actor.id, validated.values, id !== null && revision !== null ? { id, revision } : undefined);
    for (const language of supportedLocales) {
      revalidatePath(localizedPath(language, dashboardContactsRouteSlug));
      revalidatePath(localizedPath(language, "contact"));
    }
    revalidatePath("/[locale]/dashboard/contacts", "page");
    revalidatePath("/[locale]/contact", "page");
    return { status: "success", code: "saved" };
  } catch (error) {
    if (error instanceof AuthorizationError) return { status: "error", code: "forbidden", values };
    if (error instanceof ContactStaleError) return { status: "error", code: "stale", values };
    throw error;
  }
}
