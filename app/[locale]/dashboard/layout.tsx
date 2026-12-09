import { getT } from "@/i18n.server";
import {
  dashboardCatalogRouteSlug,
  dashboardContactsRouteSlug,
  dashboardInquiriesRouteSlug,
  dashboardPromotionsRouteSlug,
  dashboardMaintenanceRouteSlug,
  dashboardProjectsRouteSlug,
  dashboardRouteSlug,
  dashboardUsersRouteSlug,
  dashboardOrdersRouteSlug,
  localizedPath,
} from "../_lib/routes";
import { DashboardNavigation } from "./_components/dashboard-navigation";
import { getCurrentUser } from "@/lib/authorization";
import { hasPermission } from "@/lib/permission-policy";

export default async function DashboardLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}>) {
  const { locale } = await params;
  const [{ t }, currentUser] = await Promise.all([
    getT(["common", "dashboard"], { lng: locale }),
    getCurrentUser(),
  ]);
  const items = [
    {
      href: localizedPath(locale, dashboardRouteSlug),
      label: t("dashboard:pages.dashboard.navigation.overview"),
    },
    ...(currentUser && hasPermission(currentUser.role, "catalog:view")
      ? [
          {
            href: localizedPath(locale, dashboardCatalogRouteSlug),
            label: t("dashboard:pages.dashboard.navigation.catalog"),
          },
          {
            href: localizedPath(locale, dashboardPromotionsRouteSlug),
            label: t("dashboard:pages.dashboard.navigation.promotions"),
          },
        ]
      : []),
    ...(currentUser && hasPermission(currentUser.role, "maintenance:view")
      ? [
          {
            href: localizedPath(locale, dashboardMaintenanceRouteSlug),
            label: t("dashboard:pages.dashboard.navigation.maintenance"),
          },
        ]
      : []),
    ...(currentUser && hasPermission(currentUser.role, "projects:view")
      ? [{
          href: localizedPath(locale, dashboardProjectsRouteSlug),
          label: t("dashboard:pages.dashboard.navigation.projects"),
        }]
      : []),
    ...(currentUser && hasPermission(currentUser.role, "customer:view")
      ? [
          {
            href: localizedPath(locale, dashboardUsersRouteSlug),
            label: t("dashboard:pages.dashboard.navigation.users"),
          },
        ]
      : []),
    ...(currentUser && hasPermission(currentUser.role, "order:view")
      ? [
          {
            href: localizedPath(locale, dashboardOrdersRouteSlug),
            label: t("dashboard:pages.dashboard.navigation.orders"),
          },
        ]
      : []),
    ...(currentUser && !currentUser.banned && hasPermission(currentUser.role, "inquiries:view")
      ? [{
          href: localizedPath(locale, dashboardInquiriesRouteSlug),
          label: t("dashboard:pages.dashboard.navigation.inquiries"),
        }]
      : []),
    ...(currentUser && !currentUser.banned && hasPermission(currentUser.role, "contacts:view")
      ? [{ href: localizedPath(locale, dashboardContactsRouteSlug), label: t("dashboard:pages.dashboard.navigation.contacts") }]
      : []),
  ];

  return (
    <div className="dashboard-shell">
      <aside className="dashboard-rail">
        <p className="dashboard-rail-title">
          {t("dashboard:pages.dashboard.title")}
        </p>
        <DashboardNavigation
          ariaLabel={t("accessibility.dashboardNavigation")}
          items={items}
          toggleLabel={t("dashboard:pages.dashboard.navigation.toggle")}
        />
      </aside>
      {children}
    </div>
  );
}
