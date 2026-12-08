"use client";

import { type ProjectContent, type ProjectFieldErrors } from "@/lib/projects/model";
import type { ProjectLabels } from "./labels";

type Props = {
  content: ProjectContent;
  labels: ProjectLabels["editorCopy"];
  errors: ProjectFieldErrors;
  onChange: (content: ProjectContent) => void;
};

type MoneyField = "cost" | "billBefore" | "billAfter" | "revenue";
type PeriodField = "revenueFrom" | "revenueTo";

export function ProjectMoneyFields({ content, labels, errors, onChange }: Props) {
  const park = content.type === "investor_park";
  const financialErrors = errors.cost || errors.billBefore || errors.billAfter || errors.comparableBills ||
    errors.revenue || errors.revenueFrom || errors.revenueTo;

  function moneyField(field: MoneyField, label: string) {
    const error = errors[field];
    return (
      <label className="project-field" htmlFor={field}>
        {label}
        <input id={field} name={field} type="text" inputMode="decimal" maxLength={20} value={content[field]}
          aria-invalid={Boolean(error)} aria-describedby={error ? `${field}-error` : undefined}
          onChange={(event) => {
            const value = event.target.value;
            onChange({
              ...content,
              [field]: value,
              ...(field === "billBefore" || field === "billAfter" ? { comparableBills: false } : {}),
              ...(field === "revenue" && !value.trim() ? { revenueFrom: "", revenueTo: "" } : {}),
            });
          }}
        />
        {error && <span id={`${field}-error`} className="project-error">{labels.fields[error]}</span>}
      </label>
    );
  }

  function periodField(field: PeriodField) {
    const error = errors[field];
    return (
      <label className="project-field" htmlFor={field}>
        {labels[field]}
        <input id={field} name={field} type="month" value={content[field]}
          placeholder={labels.monthPlaceholder}
          aria-invalid={Boolean(error)} aria-describedby={error ? `${field}-error` : undefined}
          onChange={(event) => onChange({ ...content, [field]: event.target.value })} />
        {error && <span id={`${field}-error`} className="project-error">{labels.fields[error]}</span>}
      </label>
    );
  }

  return (
    <details className="project-section project-money" open={financialErrors ? true : undefined}>
      <summary>{labels.money}</summary>
      {!content.type ? <p className="project-muted">{labels.moneyTypeHelp}</p> : (
        <div className="project-fields">
          {moneyField("cost", park ? labels.parkCost : labels.cost)}
          {park ? (
            <>
              {moneyField("revenue", labels.revenue)}
              {content.revenue.trim() && <>
                <p className="project-muted">{labels.periodHelp}</p>
                <div className="project-fields project-two-columns">
                  {periodField("revenueFrom")}
                  {periodField("revenueTo")}
                </div>
              </>}
            </>
          ) : (
            <>
              <div className="project-fields project-two-columns">
                {moneyField("billBefore", labels.billBefore)}
                {moneyField("billAfter", labels.billAfter)}
              </div>
              <label className="project-checkbox">
                <input type="checkbox" name="comparableBills" checked={content.comparableBills}
                  disabled={!content.billBefore.trim() || !content.billAfter.trim()}
                  aria-invalid={Boolean(errors.comparableBills)}
                  aria-describedby={errors.comparableBills ? "comparison-error" : undefined}
                  onChange={(event) => onChange({ ...content, comparableBills: event.target.checked })} />
                {labels.comparableBills}
              </label>
              {errors.comparableBills && <p id="comparison-error" className="project-error">{labels.fields.invalid}</p>}
            </>
          )}
        </div>
      )}
    </details>
  );
}

