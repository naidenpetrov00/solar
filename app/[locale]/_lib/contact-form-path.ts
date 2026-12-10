import { localizedPath } from "./routes";

const contactQueryKeys = ["audience", "service", "project", "maintenanceService"] as const;

export function contactFormPath(locale: string, search: Pick<URLSearchParams, "getAll">) {
  const query = new URLSearchParams();
  for (const key of contactQueryKeys) {
    const values = search.getAll(key);
    if (values.length === 1) query.set(key, values[0]);
  }
  const service = query.get("service");
  const path = localizedPath(locale, "contact");
  if (service !== "installation" && service !== "autonomous-home" && service !== "maintenance") return path;
  return `${path}?${query.toString()}#inquiry-form`;
}
