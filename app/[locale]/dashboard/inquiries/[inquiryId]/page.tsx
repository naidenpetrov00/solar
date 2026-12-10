import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ButtonLink } from "@/components/button";
import { getT } from "@/i18n.server";
import { isUuid } from "@/lib/catalog/model";
import { readManagedInquiry } from "@/lib/inquiries/management";
import { dashboardInquiriesRouteSlug, dashboardInquiryRouteSlug, localizedPath } from "../../../_lib/routes";
import { handleInquiryPageError, inquiryPageLocale, requireInquiryPageUser } from "../access";
import { updateInquiryAction } from "../actions";
import { InquiryControls } from "../_components/inquiry-controls";

type Props = { params: Promise<{ locale: string; inquiryId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { t } = await getT("inquiries", { lng: inquiryPageLocale((await params).locale) });
  return { title: t("detail.title"), robots: { index: false, follow: false } };
}

export default async function DashboardInquiryPage({ params }: Props) {
  const values = await params;
  const locale = inquiryPageLocale(values.locale);
  if (!isUuid(values.inquiryId)) notFound();
  const inquiryId = values.inquiryId.toLowerCase();
  const actor = await requireInquiryPageUser(locale, dashboardInquiryRouteSlug(inquiryId));
  const [{ t }, inquiry] = await Promise.all([
    getT("inquiries", { lng: locale }),
    readManagedInquiry(actor.id, inquiryId).catch((error: unknown) => handleInquiryPageError(locale, error)),
  ]);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Sofia" });
  const fields = [
    { key: "date", value: <time dateTime={inquiry.createdAt.toISOString()}>{date.format(inquiry.createdAt)}</time> },
    { key: "name", value: inquiry.name },
    { key: "topic", value: t(`topics.${inquiry.topic}`) },
    { key: "status", value: t(`statuses.${inquiry.status}`) },
    { key: "assignee", value: inquiry.assigneeName ?? t("unassigned") },
    { key: "audience", value: inquiry.audience && t(`audiences.${inquiry.audience}`) },
    { key: "project", value: inquiry.project && t(`projects.${inquiry.project}`) },
    { key: "maintenanceService", value: inquiry.maintenanceService && t(`maintenanceServices.${inquiry.maintenanceService}`) },
    { key: "orderNumber", value: inquiry.orderNumber },
    { key: "phone", value: inquiry.phone && (
      <a className="inline-block py-3 underline underline-offset-4 focus-visible:outline-2"
        href={`tel:${inquiry.phone.replace(/[^+\d]/gu, "")}`}>{inquiry.phone}</a>
    ) },
    { key: "email", value: inquiry.email && (
      <a className="inline-block py-3 underline underline-offset-4 focus-visible:outline-2"
        href={`mailto:${encodeURIComponent(inquiry.email).replace("%40", "@")}`}>{inquiry.email}</a>
    ) },
  ];

  return (
    <main id="main-content" className="dashboard-main min-w-0 space-y-8">
      <header className="space-y-4">
        <ButtonLink href={localizedPath(locale, dashboardInquiriesRouteSlug)} variant="secondary">{t("detail.back")}</ButtonLink>
        <h1 className="text-3xl font-semibold tracking-tight">{t("detail.title")}</h1>
      </header>
      <dl className="grid grid-cols-1 gap-4 border-y border-[var(--dashboard-rule)] py-5 sm:grid-cols-2">
        {fields.map(({ key, value }) => value && (
          <div key={key} className="min-w-0 [overflow-wrap:anywhere]">
            <dt className="text-sm font-semibold text-[var(--dashboard-muted)]">{t(`fields.${key}`)}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <section aria-labelledby="inquiry-message" className="space-y-2">
        <h2 id="inquiry-message" className="text-xl font-semibold">{t("detail.message")}</h2>
        <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{inquiry.message}</p>
      </section>
      {inquiry.attachments.length > 0 && (
        <section aria-labelledby="inquiry-attachments" className="space-y-2">
          <h2 id="inquiry-attachments" className="text-xl font-semibold">{t("detail.attachments")}</h2>
          <ul className="flex flex-wrap gap-3">
            {inquiry.attachments.map(({ id, filename }) => (
              <li key={id} className="min-w-0 max-w-full [overflow-wrap:anywhere]">
                <ButtonLink href={`/api/dashboard/inquiries/${inquiryId}/attachments/${id}`} prefetch={false}
                  download={filename} aria-label={t("detail.download", { filename })} variant="informational">
                  {filename}
                </ButtonLink>
              </li>
            ))}
          </ul>
        </section>
      )}
      {inquiry.canManage && (
        <InquiryControls status={inquiry.status} operators={inquiry.operators}
          change={updateInquiryAction.bind(null, locale, inquiryId, inquiry.revision)}
          labels={{
            claim: t("actions.claim"), close: t("actions.close"), transfer: t("actions.transfer"),
            pending: t("actions.pending"), selectAssignee: t("actions.selectAssignee"), assignee: t("fields.assignee"),
            results: {
              saved: t("results.saved"), stale: t("results.stale"), forbidden: t("results.forbidden"),
              invalidAssignee: t("results.invalidAssignee"), invalid: t("results.invalid"),
            },
          }} />
      )}
    </main>
  );
}
