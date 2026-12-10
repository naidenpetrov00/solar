import { PublicProjects } from "../_components/projects/public-projects";
import { getPageMetadata } from "../_lib/metadata";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  return getPageMetadata(
    locale,
    "projects",
    "projects",
    "pages.projects.description",
  );
}

export default async function ProjectsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return (
    <main id="main-content">
      <PublicProjects locale={locale} destination="projects" />
    </main>
  );
}
