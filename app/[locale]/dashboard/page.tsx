import { ButtonLink } from "@/components/button";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getT } from "@/i18n.server";
import { getCurrentUser } from "@/lib/authorization";
import { hasPermission } from "@/lib/permission-policy";
import { getPrivatePageMetadata } from "../_lib/metadata";
import {
  accessDeniedRouteSlug,
  dashboardRouteSlug,
  dashboardInquiriesRouteSlug,
  dashboardOrdersRouteSlug,
  dashboardProjectsRouteSlug,
  localizedPath,
} from "../_lib/routes";
import { localizedAuthPath } from "../_lib/auth-routes";
import { safeAuthReturnPath } from "../_lib/return-paths";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return getPrivatePageMetadata(locale, dashboardRouteSlug, "dashboard");
}

export default async function DashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const dashboardPath = safeAuthReturnPath(
    localizedPath(locale, dashboardRouteSlug),
    locale,
  );
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect(localizedAuthPath(locale, "sign-in", dashboardPath));
  }

  if (!hasPermission(currentUser.role, "dashboard:view")) {
    redirect(localizedPath(locale, accessDeniedRouteSlug));
  }

  const { t } = await getT(["common", "dashboard"], { lng: locale });

  const shortcuts = [
    ...(!currentUser.banned && hasPermission(currentUser.role, "inquiries:view") ? [{ slug: dashboardInquiriesRouteSlug, key: "inquiries" }] : []),
    ...(hasPermission(currentUser.role, "order:view") ? [{ slug: dashboardOrdersRouteSlug, key: "orders" }] : []),
    ...(hasPermission(currentUser.role, "projects:view") ? [{ slug: dashboardProjectsRouteSlug, key: "projects" }] : []),
  ];

  return (
    <main id="main-content" className="dashboard-main">
      <header className="dashboard-introduction">
        <h1>{t("dashboard:pages.dashboard.title")}</h1>
        <p>{t("dashboard:pages.dashboard.description")}</p>
      </header>
      <section
        className="dashboard-overview"
        aria-labelledby="dashboard-overview-title"
      >
        <h2 id="dashboard-overview-title">
          {t("dashboard:pages.dashboard.overview.title")}
        </h2>
        <div className="dashboard-overview-links">
          {shortcuts.map(({ slug, key }) => (
            <ButtonLink key={slug} href={localizedPath(locale, slug)} variant="secondary">
              {t(`dashboard:pages.dashboard.navigation.${key}`)}
            </ButtonLink>
          ))}
        </div>
      </section>
    </main>
  );
}
