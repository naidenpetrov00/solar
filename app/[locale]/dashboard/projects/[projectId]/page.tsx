import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getT } from "@/i18n.server";
import { ButtonLink } from "@/components/button";
import { hasPermission } from "@/lib/permission-policy";
import { getManagedProject } from "@/lib/projects/management";
import { accessDeniedRouteSlug, dashboardProjectRouteSlug, dashboardProjectsRouteSlug, localizedPath } from "../../../_lib/routes";
import { projectPageError, projectPageLocale, requireProjectPageUser } from "../access";
import { ProjectEditor } from "../_components/project-editor";
import type { ProjectLabels } from "../_components/labels";

type Props = { params: Promise<{ locale: string; projectId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const { t } = await getT("projects", { lng: locale });
  return { title: t("editor"), robots: { index: false, follow: false } };
}

export default async function DashboardProjectPage({ params }: Props) {
  const { locale: localeParam, projectId } = await params;
  const locale = projectPageLocale(localeParam);
  const user = await requireProjectPageUser(locale, dashboardProjectRouteSlug(projectId));
  if (!hasPermission(user.role, "projects:manage")) redirect(localizedPath(locale, accessDeniedRouteSlug));

  const [{ t }, project] = await Promise.all([
    getT("projects", { lng: locale }),
    getManagedProject(user.id, projectId).catch((error: unknown) => projectPageError(locale, error)),
  ]);
  const labels = t("projects:editorCopy", { returnObjects: true }) as ProjectLabels["editorCopy"];

  return (
    <main id="main-content" className="dashboard-main project-admin">
      <header className="project-admin-header">
        <h1>{t("editor")}</h1>
        <ButtonLink variant="informational" href={localizedPath(locale, dashboardProjectsRouteSlug)}>
          {t("back")}
        </ButtonLink>
      </header>
      <ProjectEditor key={projectId} project={project} labels={labels} locale={locale} />
    </main>
  );
}

