import { ButtonLink } from "@/components/button";
import { getT } from "@/i18n.server";
import { listPublicMaintenanceServices } from "@/lib/maintenance/public";
import { AudienceScenesMotion } from "../_components/audience-scenes-motion";
import { getPageMetadata } from "../_lib/metadata";
import { MaintenanceClosing } from "./_components/maintenance-closing";
import { MaintenanceHero } from "./_components/maintenance-hero";
import { MaintenanceProcess } from "./_components/maintenance-process";
import { MaintenanceServiceScene } from "./_components/maintenance-service-scene";
import { maintenanceContactPath } from "./_lib/maintenance-contact-path";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  return getPageMetadata(
    locale,
    "maintenance",
    "maintenance",
    "pages.maintenance.description",
  );
}

export default async function MaintenancePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const [{ t }, services] = await Promise.all([
    getT("maintenance", { lng: locale }),
    listPublicMaintenanceServices(),
  ]);
  const contactHref = maintenanceContactPath(locale);

  return (
    <main
      id="main-content"
      className="audience-page maintenance-page"
      data-audience-page
    >
      <AudienceScenesMotion />
      <MaintenanceHero contactHref={contactHref} t={t} />

      <section
        className="maintenance-services"
        aria-labelledby="maintenance-services-heading"
      >
        <div className="maintenance-services-introduction">
          <h2 id="maintenance-services-heading">
            {t("pages.public.services.title")}
          </h2>
          <p>{t("pages.public.services.introduction")}</p>
        </div>

        {services.length > 0 ? (
            <div className="maintenance-service-sequence">
              {services.map((service, index) => (
                <MaintenanceServiceScene
                  isReversed={index % 2 === 1}
                  key={service.code}
                  locale={locale}
                  service={service}
                  t={t}
                />
              ))}
            </div>
        ) : (
          <div className="maintenance-empty-state">
            <h3>{t("pages.public.services.empty.title")}</h3>
            <p>{t("pages.public.services.empty.description")}</p>
            <ButtonLink href={contactHref} variant="primary">
              {t("pages.public.services.empty.cta")}
            </ButtonLink>
          </div>
        )}
      </section>

      <MaintenanceProcess t={t} />
      <MaintenanceClosing contactHref={contactHref} t={t} />
    </main>
  );
}
