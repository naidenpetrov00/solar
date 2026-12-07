import type { MaintenanceTranslate } from "./maintenance-types";

const processSteps = [
  "enquiry",
  "assessment",
  "proposal",
  "execution",
  "care",
] as const;

export function MaintenanceProcess({ t }: { t: MaintenanceTranslate }) {
  return (
    <section
      className="maintenance-process"
      aria-labelledby="maintenance-process-heading"
    >
      <div className="maintenance-process-introduction">
        <h2 id="maintenance-process-heading">
          {t("pages.public.process.title")}
        </h2>
        <p>{t("pages.public.process.description")}</p>
      </div>
      <ol>
        {processSteps.map((step) => (
          <li key={step}>{t(`pages.public.process.steps.${step}`)}</li>
        ))}
      </ol>
    </section>
  );
}
