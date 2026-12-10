import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Geist, Geist_Mono } from "next/font/google";
import { I18nProvider } from "next-i18next/client";
import { getResources, getT, generateI18nStaticParams } from "@/i18n.server";
import { getCurrentUser } from "@/lib/authorization";
import { getNotificationNavigationState } from "@/lib/in-app-notifications/read";
import { hasPermission } from "@/lib/permission-policy";
import { getPublicSiteUrl } from "@/lib/server-env";
import { getWebPushPublicConfig } from "@/lib/web-push/config";
import { Navigation } from "./_components/navigation";
import { ScrollToTop } from "./_components/scroll-to-top";
import {
  openGraphLocale,
  routeDefinitions,
  supportedLocales,
} from "./_lib/routes";
import "../globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Every localized page depends on request cookies and the current session.
export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return generateI18nStaticParams<"locale">();
}

export async function generateMetadata(): Promise<Metadata> {
  const { t, lng } = await getT("common");

  return {
    metadataBase: getPublicSiteUrl(),
    title: t("metadata.title"),
    description: t("metadata.description"),
    alternates: {
      languages: {
        bg: "/",
        en: "/en",
        tr: "/tr",
        uk: "/uk",
        "x-default": "/",
      },
    },
    openGraph: {
      title: t("metadata.title"),
      description: t("metadata.description"),
      locale: openGraphLocale(lng),
      type: "website",
    },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}>) {
  const { locale } = await params;
  const [cookieStore, currentUser, notificationState] = await Promise.all([
    cookies(),
    getCurrentUser(),
    getNotificationNavigationState(),
  ]);
  const savedTheme = cookieStore.get("solar-theme")?.value;
  const initialTheme =
    savedTheme === "light" || savedTheme === "dark" ? savedTheme : undefined;
  const { t, i18n } = await getT(["common", "notifications"], { lng: locale });
  const resources = getResources(
    i18n,
    ["common", "notifications"],
    [locale, "bg"],
  );
  const navigationRoutes = routeDefinitions.map(({ slug, key, placement }) => ({
    slug,
    label: t(`navigation.${key}`),
    placement,
  }));
  const languageNames = Object.fromEntries(
    supportedLocales.map((supportedLocale) => [
      supportedLocale,
      t(`languages.${supportedLocale}`),
    ]),
  );
  const canViewDashboard = hasPermission(currentUser?.role, "dashboard:view");

  return (
    <html
      lang={locale}
      data-theme={initialTheme}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="site-page min-h-full">
        <I18nProvider language={locale} resources={resources}>
          <a
            id="skip-to-content"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-zinc-950 focus:px-4 focus:py-3 focus:text-sm focus:font-medium focus:text-white"
            href="#main-content"
          >
            {t("accessibility.skipToContent")}
          </a>
          <Navigation
            locale={locale}
            brandLabel={t("navigation.brand")}
            ctaLabel={t("navigation.contact")}
            cartLabel={t("navigation.cart")}
            menuLabel={t("accessibility.openMenu")}
            closeMenuLabel={t("accessibility.closeMenu")}
            navigationLabel={t("accessibility.mainNavigation")}
            languageLabel={t("accessibility.languageNavigation")}
            themeLabel={t("accessibility.themeLabel")}
            themeLight={t("accessibility.themeLight")}
            themeDark={t("accessibility.themeDark")}
            user={
              currentUser
                ? {
                    name: currentUser.name.trim() || currentUser.email,
                    email: currentUser.email,
                  }
                : undefined
            }
            signInLabel={t("navigation.signIn")}
            signUpLabel={t("navigation.createAccount")}
            accountLabel={t("navigation.account")}
            myOrdersLabel={t("navigation.myOrders")}
            dashboardLabel={t("navigation.dashboard")}
            dashboardNavigationLabel={t("accessibility.dashboardNavigation")}
            accountNavigationLabel={t("accessibility.accountNavigation")}
            canViewDashboard={canViewDashboard}
            notifications={
              notificationState.eligible ? notificationState : undefined
            }
            webPush={
              notificationState.eligible && currentUser
                ? getWebPushPublicConfig(currentUser.id)
                : undefined
            }
            signOutLabel={t("navigation.signOut")}
            signingOutLabel={t("navigation.signingOut")}
            signOutError={t("navigation.signOutError")}
            accountMenuLabel={t("accessibility.accountMenu")}
            openAccountMenuLabel={t("accessibility.openAccountMenu")}
            closeAccountMenuLabel={t("accessibility.closeAccountMenu")}
            initialTheme={initialTheme}
            languageNames={languageNames}
            routes={navigationRoutes}
          />
          {children}
          <ScrollToTop label={t("accessibility.backToTop")} />
        </I18nProvider>
      </body>
    </html>
  );
}
