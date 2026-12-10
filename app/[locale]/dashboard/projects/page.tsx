import type { Metadata } from "next";
import { ButtonLink } from "@/components/button";
import { getT } from "@/i18n.server";
import { listManagedProjects } from "@/lib/projects/management";
import { hasPermission } from "@/lib/permission-policy";
import { dashboardProjectRouteSlug, dashboardProjectsRouteSlug, localizedPath } from "../../_lib/routes";
import { projectPageError, projectPageLocale, requireProjectPageUser } from "./access";
import { createProjectAction } from "./actions";
import { NewProjectButton } from "./_components/new-project-button";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const { t } = await getT("projects", { lng: locale });
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function DashboardProjectsPage({ params }: Props) {
  const locale = projectPageLocale((await params).locale);
  const user = await requireProjectPageUser(locale, dashboardProjectsRouteSlug);
  const [{ t }, projects] = await Promise.all([
    getT("projects", { lng: locale }),
    listManagedProjects(user.id, locale).catch((error: unknown) => projectPageError(locale, error)),
  ]);

  return (
    <main id="main-content" className="dashboard-main project-admin">
      <header className="project-admin-header">
        <h1>{t("title")}</h1>
        {hasPermission(user.role, "projects:manage") && (
          <form action={createProjectAction.bind(null, locale)}>
            <NewProjectButton label={t("newProject")} pendingLabel={t("creating")} />
          </form>
        )}
      </header>
      {projects.length === 0 ? <p className="project-muted">{t("empty")}</p> : (
        <ul className="project-list">
          {projects.map((project) => (
            <li key={project.id}>
              <div>
                <h2>{project.title || t("untitled")}</h2>
                <p className="project-muted">
                  {t(`status.${project.status}`)}
                  {project.type && <> · {t(`types.${project.type}`)}</>}
                  {project.featured && <> · {t("featured")}</>}
                </p>
              </div>
              <ButtonLink href={localizedPath(locale, dashboardProjectRouteSlug(project.id))} variant="secondary">
                {t("edit")}
              </ButtonLink>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

