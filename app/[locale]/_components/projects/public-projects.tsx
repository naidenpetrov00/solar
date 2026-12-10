import { ButtonLink } from "@/components/button";
import { getT } from "@/i18n.server";
import { listPublishedProjects, type ProjectDestination } from "@/lib/projects/public";
import { localizedPath, supportedLocales } from "../../_lib/routes";
import { ProjectFinances } from "./project-finances";
import { ProjectGallery } from "./project-gallery";

const limits = { home: 3, "for-home": 2, "for-business": 2 };

export async function PublicProjects({ locale, destination }: {
  locale: string;
  destination: ProjectDestination;
}) {
  const language = supportedLocales.find((entry) => entry === locale);
  if (!language) return null;

  const [{ t }, published] = await Promise.all([
    getT(["common", "projects"], { lng: language }),
    listPublishedProjects(language, destination),
  ]);
  const isIndex = destination === "projects";
  const projects = isIndex ? published : published.slice(0, limits[destination]);
  if (!isIndex && projects.length === 0) return null;

  const Heading = isIndex ? "h1" : "h2";
  const ProjectHeading = isIndex ? "h2" : "h3";
  const galleryLabels = {
    previous: t("projects:public.gallery.previous"),
    next: t("projects:public.gallery.next"),
    unavailable: t("projects:public.gallery.unavailable"),
  };
  const financeLabels = {
    installationCost: t("projects:public.finance.installationCost"),
    constructionCost: t("projects:public.finance.constructionCost"),
    billBefore: t("projects:public.finance.billBefore"),
    billAfter: t("projects:public.finance.billAfter"),
    electricityRevenue: t("projects:public.finance.electricityRevenue"),
  };

  return (
    <section className="public-projects" aria-labelledby="public-projects-heading">
      <Heading id="public-projects-heading" className="public-projects-heading">
        {isIndex ? t("common:pages.projects.title") : t("projects:public.heading")}
      </Heading>
      {projects.length === 0 ? <p>{t("projects:public.empty")}</p> : (
        <div className="public-project-rows">
          {projects.map((project) => {
            const titleId = `public-project-${project.id}`;
            const photos = project.photos.map((photo, index) => {
              const url = `/api/projects/${project.id}/photos/${photo.id}`;
              return {
                // Stored dimensions can predate EXIF orientation. Until the oriented
                // output width is known exactly, offer one URL without a srcset.
                src: `${url}?w=1280`,
                alt: t("projects:public.gallery.position", { current: index + 1, total: project.photos.length }),
              };
            });
            return (
              <article className="public-project" key={project.id} aria-labelledby={titleId}>
                <ProjectGallery photos={photos} labels={galleryLabels} titleId={titleId} />
                <div className="public-project-copy">
                  <ProjectHeading id={titleId} className="public-project-title" lang={project.textLocale}>
                    {project.title}
                  </ProjectHeading>
                  <p className="public-project-description" lang={project.textLocale}>{project.description}</p>
                  <p className="public-project-meta">
                    <span>{t(`projects:types.${project.type}`)}</span>
                    {project.locality && <span>{project.locality}</span>}
                  </p>
                  <ProjectFinances money={project.money} locale={language} labels={financeLabels} />
                </div>
              </article>
            );
          })}
        </div>
      )}
      {destination === "home" && (
        <ButtonLink className="public-projects-all" href={localizedPath(language, "projects")}>
          {t("projects:public.viewAll")}
        </ButtonLink>
      )}
    </section>
  );
}

