import Image from "next/image";
import { ButtonLink } from "@/components/button";
import type { MaintenanceTranslate } from "./maintenance-types";

// Temporary image generated for this page. It is not company project photography.
const maintenanceHeroImage = "/images/maintenance-hero-temporary.webp";

export function MaintenanceHero({
  contactHref,
  t,
}: {
  contactHref: string;
  t: MaintenanceTranslate;
}) {
  return (
    <section
      className="maintenance-hero"
      aria-labelledby="maintenance-hero-heading"
    >
      <div className="maintenance-hero-copy">
        <h1 id="maintenance-hero-heading">
          {t("pages.public.hero.title")}
        </h1>
        <p>{t("pages.public.hero.description")}</p>
        <ButtonLink href={contactHref} variant="primary">
          {t("pages.public.hero.cta")}
        </ButtonLink>
      </div>
      <div className="maintenance-hero-media">
        <Image
          alt=""
          className="maintenance-cover-image"
          fill
          preload
          quality={90}
          sizes="(min-width: 64rem) 58vw, 100vw"
          src={maintenanceHeroImage}
        />
      </div>
    </section>
  );
}
