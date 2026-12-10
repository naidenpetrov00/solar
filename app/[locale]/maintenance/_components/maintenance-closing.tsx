import { ButtonLink } from "@/components/button";
import type { MaintenanceTranslate } from "./maintenance-types";

export function MaintenanceClosing({
  contactHref,
  t,
}: {
  contactHref: string;
  t: MaintenanceTranslate;
}) {
  return (
    <section
      className="maintenance-closing"
      aria-labelledby="maintenance-closing-heading"
    >
      <div>
        <h2 id="maintenance-closing-heading">
          {t("pages.public.closing.title")}
        </h2>
        <p>{t("pages.public.closing.description")}</p>
      </div>
      <ButtonLink href={contactHref} variant="primary">
        {t("pages.public.closing.cta")}
      </ButtonLink>
    </section>
  );
}
