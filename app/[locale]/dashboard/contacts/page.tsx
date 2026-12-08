import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getT } from "@/i18n.server";
import { getCurrentUser } from "@/lib/authorization";
import { hasPermission } from "@/lib/permission-policy";
import { emptyContactValues } from "@/lib/public-contacts/model";
import { listManagedContacts } from "@/lib/public-contacts/repository";
import { localizedAuthPath } from "../../_lib/auth-routes";
import { safeAuthReturnPath } from "../../_lib/return-paths";
import { accessDeniedRouteSlug, dashboardContactsRouteSlug, localizedPath, supportedLocales } from "../../_lib/routes";
import { saveContactAction } from "./actions";
import { ContactEditor, type ContactEditorLabels } from "./_components/contact-editor";
import styles from "./contacts.module.css";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { t } = await getT("publicContacts", { lng: (await params).locale });
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function ContactsDashboard({ params }: Props) {
  const locale = (await params).locale;
  if (!supportedLocales.some((item) => item === locale)) notFound();
  const actor = await getCurrentUser();
  const path = localizedPath(locale, dashboardContactsRouteSlug);
  if (!actor) redirect(localizedAuthPath(locale, "sign-in", safeAuthReturnPath(path, locale)));
  if (actor.banned || !hasPermission(actor.role, "contacts:view")) redirect(localizedPath(locale, accessDeniedRouteSlug));
  const [{ t }, contacts] = await Promise.all([getT("publicContacts", { lng: locale }), listManagedContacts()]);
  const labels = t("editor", { returnObjects: true }) as ContactEditorLabels;
  const canManage = hasPermission(actor.role, "contacts:manage");
  return (
    <main id="main-content" className={`dashboard-main ${styles.workspace}`}>
      <header className="dashboard-introduction"><h1>{t("title")}</h1></header>
      {canManage && <ContactEditor labels={labels} creating values={emptyContactValues} action={saveContactAction.bind(null, locale, null, null)} />}
      {contacts.length === 0 && <p>{t("empty")}</p>}
      {contacts.map((contact) => canManage ? (
        <ContactEditor key={`${contact.id}:${contact.revision}`} labels={{ ...labels, edit: contact.name }} creating={false}
          values={{ name: contact.name, department: contact.department ?? "", phone: contact.phone ?? "", email: contact.email ?? "", visible: contact.visible }}
          action={saveContactAction.bind(null, locale, contact.id, contact.revision)} />
      ) : <section key={contact.id} className={styles.editor}><h2>{contact.name}</h2><p>{contact.department}</p><p>{contact.phone}</p><p>{contact.email}</p><p>{t(contact.visible ? "visible" : "hidden")}</p></section>)}
    </main>
  );
}
