import Image from "next/image";
import { ButtonLink } from "@/components/button";
import type { PublicMaintenanceService } from "@/lib/maintenance/model";
import { AudienceArrow } from "../../_components/audience-arrow";
import { formatCurrencyMinor } from "../../_lib/catalog-format";
import { maintenanceContactPath } from "../_lib/maintenance-contact-path";
import type { MaintenanceTranslate } from "./maintenance-types";

// All imagery is temporary and must be replaced with verified company photography.
// Panel cleaning is pre-existing; grounds care and technical assessment were generated for this page.
const serviceMedia = {
  "panel-cleaning": "/images/maintenance-temporary-illustration.webp",
  "grounds-care": "/images/maintenance-grounds-care-temporary.webp",
  "technical-maintenance": "/images/maintenance-technical-temporary.webp",
} as const;

function frequencyPrice(
  locale: string,
  service: PublicMaintenanceService,
  amountCents: string | null,
  t: MaintenanceTranslate,
) {
  if (service.code === "technical-maintenance") return null;
  if (amountCents === null) return null;

  const amount = formatCurrencyMinor(locale, amountCents);
  return t(
    service.code === "panel-cleaning"
      ? "pages.public.pricing.fromPerPanel"
      : "pages.public.pricing.from",
    { amount },
  );
}

export function MaintenanceServiceScene({
  isReversed,
  locale,
  service,
  t,
}: {
  isReversed: boolean;
  locale: string;
  service: PublicMaintenanceService;
  t: MaintenanceTranslate;
}) {
  const headingId = `maintenance-service-${service.code}`;
  const frequencies = [
    {
      key: "oneTime",
      label: t("pages.public.pricing.oneTime"),
      value: service.oneTime,
    },
    {
      key: "periodic",
      label: t("pages.public.pricing.periodic"),
      value: service.periodic,
    },
  ].filter(({ value }) => value.available);
  const itemKey = `pages.public.services.items.${service.code}`;

  return (
    <article
      className={`maintenance-service-scene maintenance-service-scene--${service.code}${isReversed ? " maintenance-service-scene--reversed" : ""} audience-scene`}
      data-audience-scene
      aria-labelledby={headingId}
    >
      <div className="maintenance-service-media audience-scene-media">
        <Image
          alt={t(`${itemKey}.imageAlt`)}
          className="maintenance-cover-image"
          fill
          quality={88}
          sizes="(min-width: 64rem) 56vw, 100vw"
          src={serviceMedia[service.code]}
        />
      </div>
      <div className="maintenance-service-copy audience-scene-copy">
        <h3 id={headingId}>{t(`${itemKey}.title`)}</h3>
        <p className="maintenance-service-description">
          {t(`${itemKey}.description`)}
        </p>

        {service.code === "technical-maintenance" ? (
          <div className="maintenance-assessment-note">
            <h4>{t(`${itemKey}.assessmentTitle`)}</h4>
            <p>{t(`${itemKey}.assessmentDescription`)}</p>
          </div>
        ) : null}

        <ul
          className="maintenance-price-list"
          aria-label={t("pages.public.pricing.label")}
        >
          {frequencies.map(({ key, label, value }) => {
            const price = frequencyPrice(
              locale,
              service,
              value.amountCents,
              t,
            );
            return (
              <li key={key}>
                <span>{label}</span>
                {price ? <strong>{price}</strong> : null}
              </li>
            );
          })}
        </ul>
        {service.code === "technical-maintenance" && frequencies.length > 0 ? (
          <strong className="maintenance-technical-price">
            {t("pages.public.pricing.afterInspection")}
          </strong>
        ) : null}

        <ButtonLink
          className="maintenance-service-action"
          href={maintenanceContactPath(locale, service.code)}
          variant="informational"
        >
          {t(`${itemKey}.cta`)}
          <AudienceArrow />
        </ButtonLink>
      </div>
    </article>
  );
}
