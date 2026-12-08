import type { MaintenanceServiceCode } from "@/lib/maintenance/model";
import { contactFormPath } from "../../_lib/contact-form-path";

export function maintenanceContactPath(
  locale: string,
  serviceCode?: MaintenanceServiceCode,
) {
  const searchParams = new URLSearchParams({ service: "maintenance" });

  if (serviceCode) {
    searchParams.set("maintenanceService", serviceCode);
  }

  return contactFormPath(locale, searchParams);
}
