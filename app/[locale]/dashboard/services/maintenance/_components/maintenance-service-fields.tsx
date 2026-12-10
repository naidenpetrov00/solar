"use client";

import {
  MAINTENANCE_PRICE_UNIT_MAX_LENGTH,
  type ManagedMaintenanceService,
} from "@/lib/maintenance/model";
import { MAINTENANCE_PRICE_INPUT_MAX_LENGTH } from "@/lib/maintenance/validation";
import type { MaintenanceLabels } from "./maintenance-labels";

export type MaintenanceServiceDraft = Omit<
  ManagedMaintenanceService,
  "oneTimePriceCents" | "periodicPriceCents" | "oneTimePriceUnit" | "periodicPriceUnit" | "oneTimePriceUnitEn" | "periodicPriceUnitEn"
> & {
  oneTimePrice: string;
  oneTimePriceUnit: string;
  oneTimePriceUnitEn: string;
  periodicPrice: string;
  periodicPriceUnit: string;
  periodicPriceUnitEn: string;
};

type FieldError = (key: string) => string | null;

const priceGroups = [
  { amount: "oneTimePrice", unit: "oneTimePriceUnit", unitEn: "oneTimePriceUnitEn", available: "oneTimeAvailable" },
  { amount: "periodicPrice", unit: "periodicPriceUnit", unitEn: "periodicPriceUnitEn", available: "periodicAvailable" },
] as const;

type PriceField = (typeof priceGroups)[number]["amount" | "unit" | "unitEn"];

export function MaintenanceToggleFields({
  draft,
  labels,
  idPrefix,
  fieldError,
  onChange,
}: {
  draft: MaintenanceServiceDraft;
  labels: MaintenanceLabels;
  idPrefix: string;
  fieldError: FieldError;
  onChange: (
    field: "isActive" | "oneTimeAvailable" | "periodicAvailable",
    value: boolean,
  ) => void;
}) {
  const frequencyError = fieldError("frequency");
  return (
    <div className="dashboard-maintenance-toggles">
      <label>
        <input
          type="checkbox"
          name="isActive"
          value="true"
          checked={draft.isActive}
          onChange={(event) => onChange("isActive", event.target.checked)}
        />
        <span>
          <strong>{labels.fields.isActive.label}</strong>
          <small>{labels.fields.isActive.help}</small>
        </span>
      </label>
      <fieldset
        aria-describedby={
          frequencyError ? `${idPrefix}-frequency-error` : undefined
        }
      >
        <legend className="sr-only">{labels.validation.frequency}</legend>
        {(["oneTimeAvailable", "periodicAvailable"] as const).map(
          (field) => (
            <label key={field}>
              <input
                type="checkbox"
                name={field}
                value="true"
                checked={draft[field]}
                onChange={(event) => onChange(field, event.target.checked)}
                aria-invalid={Boolean(frequencyError)}
              />
              <span>
                <strong>{labels.fields[field].label}</strong>
                <small>{labels.fields[field].help}</small>
              </span>
            </label>
          ),
        )}
        {frequencyError ? (
          <p
            id={`${idPrefix}-frequency-error`}
            className="dashboard-maintenance-field-error"
            role="alert"
          >
            {frequencyError}
          </p>
        ) : null}
      </fieldset>
    </div>
  );
}

export function MaintenancePriceFields({
  draft,
  labels,
  idPrefix,
  priceable,
  fieldError,
  onChange,
}: {
  draft: MaintenanceServiceDraft;
  labels: MaintenanceLabels;
  idPrefix: string;
  priceable: boolean;
  fieldError: FieldError;
  onChange: (field: PriceField, value: string) => void;
}) {
  if (!priceable) {
    return (
      <p className="dashboard-maintenance-technical-pricing">
        {labels.technicalPricing}
      </p>
    );
  }

  return (
    <div className="dashboard-maintenance-price-fields">
      {priceGroups.map(({ amount, unit, unitEn, available }) => (
        <div className="dashboard-maintenance-price-group" key={amount}>
          {[amount, unit, unitEn].map((field) => {
            const isAmount = field === amount;
            const copy = labels.fields[field];
            const error = fieldError(field);
            const inputId = `${idPrefix}-${field}`;
            const helpId = `${inputId}-help`;
            const errorId = `${inputId}-error`;
            return (
              <div className="dashboard-maintenance-price-field" key={field}>
                <label htmlFor={inputId}>
                  <strong>{isAmount ? `${copy.label} (${labels.currency})` : copy.label}</strong>
                </label>
                <small id={helpId}>{copy.help}</small>
                <input
                  id={inputId}
                  name={field}
                  type="text"
                  inputMode={isAmount ? "decimal" : "text"}
                  autoComplete="off"
                  value={draft[field]}
                  maxLength={isAmount ? MAINTENANCE_PRICE_INPUT_MAX_LENGTH : MAINTENANCE_PRICE_UNIT_MAX_LENGTH}
                  disabled={!draft[available]}
                  onChange={(event) => onChange(field, event.target.value)}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? `${helpId} ${errorId}` : helpId}
                />
                {error ? (
                  <p id={errorId} className="dashboard-maintenance-field-error" role="alert">
                    {error}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
