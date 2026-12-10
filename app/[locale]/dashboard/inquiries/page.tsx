import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/button";
import { getT } from "@/i18n.server";
import { listManagedInquiries } from "@/lib/inquiries/management";
import { dashboardInquiriesRouteSlug, dashboardInquiryRouteSlug, localizedPath } from "../../_lib/routes";
import { handleInquiryPageError, inquiryPageLocale, requireInquiryPageUser } from "./access";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { t } = await getT("inquiries", { lng: inquiryPageLocale((await params).locale) });
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function DashboardInquiriesPage({ params, searchParams }: Props) {
  const locale = inquiryPageLocale((await params).locale);
  const actor = await requireInquiryPageUser(locale, dashboardInquiriesRouteSlug);
  const rawPage = (await searchParams).page;
  const page = typeof rawPage === "string" && /^[1-9]\d{0,6}$/u.test(rawPage) ? Number(rawPage) : 1;
  const [{ t }, { rows, hasNext }] = await Promise.all([
    getT("inquiries", { lng: locale }),
    listManagedInquiries(actor.id, page).catch((error: unknown) => handleInquiryPageError(locale, error)),
  ]);
  const listPath = localizedPath(locale, dashboardInquiriesRouteSlug);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Sofia" });
  const columns = ["date", "name", "topic", "status", "assignee"] as const;

  return (
    <main id="main-content" className="dashboard-main min-w-0 space-y-6">
      <header className="dashboard-introduction"><h1>{t("title")}</h1></header>
      {rows.length ? (
        <div className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2" tabIndex={0}
          role="region" aria-label={t("list.label")}>
          <table className="w-full min-w-[35rem] border-collapse text-left text-sm">
            <thead className="text-[var(--dashboard-muted)]">
              <tr>{columns.map((column) => <th key={column} scope="col" className="p-3">{t(`fields.${column}`)}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((entry) => (
                <tr key={entry.id} className="border-t border-[var(--dashboard-rule)] align-top">
                  <td className="p-3"><time dateTime={entry.createdAt.toISOString()}>{date.format(entry.createdAt)}</time></td>
                  <th scope="row" className="p-3 font-semibold [overflow-wrap:anywhere]">
                    <Link className="inline-flex min-h-11 items-center underline underline-offset-4 focus-visible:outline-2"
                      href={localizedPath(locale, dashboardInquiryRouteSlug(entry.id))} prefetch={false}>{entry.name}</Link>
                  </th>
                  <td className="p-3">{t(`topics.${entry.topic}`)}</td>
                  <td className="p-3">{t(`statuses.${entry.status}`)}</td>
                  <td className="p-3 [overflow-wrap:anywhere]">{entry.assigneeName ?? t("unassigned")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p>{t(page === 1 ? "list.empty" : "list.emptyPage")}</p>}
      {(page > 1 || hasNext) && (
        <nav className="flex flex-wrap items-center gap-3" aria-label={t("list.pagination")}>
          {page > 1 && <ButtonLink variant="secondary" href={page === 2 ? listPath : `${listPath}?page=${page - 1}`}>{t("list.previous")}</ButtonLink>}
          <span>{t("list.page", { page: new Intl.NumberFormat(locale).format(page) })}</span>
          {hasNext && <ButtonLink variant="secondary" href={`${listPath}?page=${page + 1}`}>{t("list.next")}</ButtonLink>}
        </nav>
      )}
    </main>
  );
}
