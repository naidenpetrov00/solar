import type { MaintenanceServiceCode } from "@/lib/maintenance/model";
import { localizedPath } from "../../_lib/routes";

export function maintenanceContactPath(
  locale: string,
  serviceCode?: MaintenanceServiceCode,
) {
  const contactPath = localizedPath(locale, "contact");
  const searchParams = new URLSearchParams({ service: "maintenance" });

  if (serviceCode) {
    searchParams.set("maintenanceService", serviceCode);
  }

  return `${contactPath}?${searchParams.toString()}`;
}
