"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/authorization";
import { InquiryError } from "@/lib/inquiries/errors";
import { changeInquiry, type InquiryChange } from "@/lib/inquiries/management";
import { AuthorizationError } from "@/lib/permission-policy";
import { dashboardInquiriesRouteSlug, dashboardInquiryRouteSlug, localizedPath, supportedLocales } from "../../_lib/routes";

export type InquiryActionResult = "saved" | "stale" | "forbidden" | "invalidAssignee" | "invalid" | null;

export async function updateInquiryAction(
  locale: string, inquiryId: string, revision: number, _previous: InquiryActionResult, formData: FormData,
): Promise<InquiryActionResult> {
  if (!supportedLocales.some((item) => item === locale)) return "invalid";
  const refresh = () => {
    revalidatePath(localizedPath(locale, dashboardInquiriesRouteSlug));
    revalidatePath(localizedPath(locale, dashboardInquiryRouteSlug(inquiryId)));
  };
  try {
    const actor = await requirePermission("inquiries:manage");
    const kind = formData.get("intent");
    const target = formData.get("assigneeId");
    let change: InquiryChange;
    if (kind === "claim" || kind === "close") change = { kind };
    else if (kind === "transfer" && typeof target === "string" && target.length > 0) {
      change = { kind, assigneeId: target };
    } else return "invalid";
    await changeInquiry(actor.id, inquiryId, revision, change);
    refresh();
    return "saved";
  } catch (error) {
    if (error instanceof AuthorizationError) return "forbidden";
    if (error instanceof InquiryError) {
      if (error.code === "stale" || error.code === "invalidAssignee") {
        refresh();
        return error.code;
      }
      if (error.code === "forbidden" || error.code === "invalid") return error.code;
    }
    throw error;
  }
}
