import { ButtonLink } from "@/components/button";
import { getT } from "@/i18n.server";
import { getContactFormConfig } from "@/lib/contact/config";
import { listPublicContacts } from "@/lib/public-contacts/repository";
import { readContactInquiryIntent } from "@/lib/inquiries/contact-intent";
import { maintenanceServiceCodes } from "@/lib/maintenance/model";
import { listPublicMaintenanceServices } from "@/lib/maintenance/public";
import { getPageMetadata } from "../_lib/metadata";
import { localizedPath } from "../_lib/routes";
import { contactDraftIntentKey } from "./_components/contact-draft";
import { ContactForm } from "./_components/contact-form";
import { contactLabels } from "./_components/contact-labels";
import styles from "./contact.module.css";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  return getPageMetadata(locale, "contact", "contact");
}

export default async function ContactPage({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ locale }, search] = await Promise.all([params, searchParams]);
  const [translations, services, contacts] = await Promise.all([
    getT("contact", { lng: locale }),
    listPublicMaintenanceServices().catch(() => {
      console.warn({ event: "contact_maintenance_options_unavailable" });
      return null;
    }),
    listPublicContacts().catch(() => {
      console.warn({ event: "public_contacts_unavailable" });
      return [];
    }),
  ]);
  const paramsForIntent = new URLSearchParams();
  for (const [key, values] of Object.entries(search)) {
    for (const value of typeof values === "string" ? [values] : values ?? []) paramsForIntent.append(key, value);
  }
  const activeServices = services?.map(({ code }) => code) ?? null;
  const intent = readContactInquiryIntent(paramsForIntent, activeServices ?? []);
  // The same link identifies the same draft even when a service is deactivated.
  const intentKey = contactDraftIntentKey(readContactInquiryIntent(paramsForIntent, maintenanceServiceCodes));
  const { t } = translations;
  const formConfig = getContactFormConfig();

  return (
    <main id="main-content" className={styles.page}>
      <h1 className={styles.title}>{t("title")}</h1>
      {formConfig && <ButtonLink className={styles.formJump} href="#inquiry-form" variant="secondary">{t("formJump")}</ButtonLink>}
      <div className={styles.layout}>
        {contacts.length > 0 && (
          <div className={styles.contactColumn}>
            <div className={styles.contacts}>
              {contacts.map(({ id, department, name, phone, phoneHref, email, emailHref }) => (
                <section key={id} className={styles.person} aria-labelledby={`contact-${id}`}>
                  <h2 id={`contact-${id}`}>{name}</h2>
                  {department && <p>{department}</p>}
                  {phoneHref && (
                    <a href={phoneHref}>
                      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.1-8.6A2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 2.8a2 2 0 0 1-.6 1.8L7.7 9.6a16 16 0 0 0 6.7 6.7l1.3-1.3a2 2 0 0 1 1.8-.6l2.8.5a2 2 0 0 1 1.7 2Z" />
                      </svg>
                      <span>{phone}</span>
                    </a>
                  )}
                  {emailHref && (
                    <a href={emailHref}>
                      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="5" width="18" height="14" rx="2" />
                        <path d="m4 7 8 6 8-6" />
                      </svg>
                      <span>{email}</span>
                    </a>
                  )}
                </section>
              ))}
            </div>
            <div className={styles.photo} aria-hidden="true" />
          </div>
        )}
        <ContactForm key={`${locale}:${intentKey}`} intent={intent} intentKey={intentKey} activeServices={activeServices}
          locale={locale} privacyHref={localizedPath(locale, "privacy")} siteKey={formConfig?.siteKey ?? null}
          labels={contactLabels(t)} />
      </div>
    </main>
  );
}
