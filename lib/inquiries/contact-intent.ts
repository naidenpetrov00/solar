import { isMaintenanceServiceCode, type MaintenanceServiceCode } from "@/lib/maintenance/model";
import type { InquiryTopic } from "./model";

export const businessProjectCodes = ["business-property", "investor-park"] as const;
export type BusinessProjectCode = (typeof businessProjectCodes)[number];

export type AudienceContactIntent =
  | { audience: "home"; service: "installation" | "autonomous-home" }
  | { audience: "business"; service: "installation"; project?: BusinessProjectCode };

export type InquirySelection = {
  audience?: "home" | "business";
  project?: BusinessProjectCode;
  maintenanceService?: MaintenanceServiceCode;
};

function isBusinessProject(value: unknown): value is BusinessProjectCode {
  return businessProjectCodes.some((code) => code === value);
}

export function validateInquirySelection(
  topic: InquiryTopic,
  audience: unknown,
  project: unknown,
  maintenanceService: unknown,
): InquirySelection | null {
  const allowedAudience = audience === undefined || audience === "home" || audience === "business";
  if (!allowedAudience || (audience === "business" && topic !== "installation") ||
      (audience === "home" && topic !== "installation" && topic !== "autonomous-power")) return null;
  if (project !== undefined &&
      (topic !== "installation" || audience !== "business" || !isBusinessProject(project))) return null;
  if (maintenanceService !== undefined &&
      (topic !== "maintenance" || !isMaintenanceServiceCode(maintenanceService))) return null;
  return { audience, project, maintenanceService };
}

export function readContactInquiryIntent(
  params: URLSearchParams,
  activeMaintenanceServices: readonly MaintenanceServiceCode[],
): ({ topic: InquiryTopic } & InquirySelection) | undefined {
  const single = (key: string) => {
    const values = params.getAll(key);
    return values.length === 1 ? values[0] : undefined;
  };
  const service = single("service");
  const audience = single("audience");
  if (service === "installation") {
    const project = single("project");
    return {
      topic: "installation",
      audience: audience === "home" || audience === "business" ? audience : undefined,
      project: audience === "business" && isBusinessProject(project) ? project : undefined,
    };
  }
  if (service === "autonomous-home" && audience === "home") {
    return { topic: "autonomous-power", audience: "home" };
  }
  if (service === "maintenance") {
    const code = single("maintenanceService");
    return {
      topic: "maintenance",
      maintenanceService: activeMaintenanceServices.find((active) => active === code),
    };
  }
}
