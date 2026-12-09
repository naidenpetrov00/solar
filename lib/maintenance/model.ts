export const maintenanceServiceCodes = [
  "panel-cleaning",
  "grounds-care",
  "technical-maintenance",
] as const;

export const maintenancePriceableServiceCodes = [
  "panel-cleaning",
  "grounds-care",
] as const;

export type MaintenanceServiceCode =
  (typeof maintenanceServiceCodes)[number];

// Keep in sync with the maintenance service price unit checks.
export const MAINTENANCE_PRICE_UNIT_MAX_LENGTH = 60;

export type MaintenanceServiceInput = {
  code: MaintenanceServiceCode;
  isActive: boolean;
  oneTimeAvailable: boolean;
  periodicAvailable: boolean;
  oneTimePriceCents: bigint | null;
  oneTimePriceUnit: string | null;
  oneTimePriceUnitEn: string | null;
  periodicPriceCents: bigint | null;
  periodicPriceUnit: string | null;
  periodicPriceUnitEn: string | null;
};

export type ManagedMaintenanceService = Omit<
  MaintenanceServiceInput,
  "oneTimePriceCents" | "periodicPriceCents"
> & {
  oneTimePriceCents: string | null;
  periodicPriceCents: string | null;
  updatedAt: string;
};

export type ManagedMaintenanceServices = {
  canManage: boolean;
  services: ManagedMaintenanceService[];
};

export type PublicMaintenanceFrequency = {
  available: boolean;
  amountCents: string | null;
  priceUnit: string | null;
  priceUnitEn: string | null;
};

export type PublicMaintenanceService = {
  code: MaintenanceServiceCode;
  oneTime: PublicMaintenanceFrequency;
  periodic: PublicMaintenanceFrequency;
};

export function isMaintenanceServiceCode(
  value: unknown,
): value is MaintenanceServiceCode {
  return (
    typeof value === "string" &&
    (maintenanceServiceCodes as readonly string[]).includes(value)
  );
}

export function isMaintenancePriceableServiceCode(
  value: MaintenanceServiceCode,
) {
  return (maintenancePriceableServiceCodes as readonly string[]).includes(
    value,
  );
}
