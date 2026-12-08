"use client";

import Script from "next/script";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { Button } from "@/components/button";
import { inquiryAttachmentMimeTypes } from "@/lib/inquiries/model";
import type { MaintenanceServiceCode } from "@/lib/maintenance/model";
import styles from "../contact.module.css";
import { ContactFields } from "./contact-fields";
import type { ContactIntent } from "./contact-draft";
import type { ContactLabels } from "./contact-labels";
import { useContactChallenge } from "./use-contact-challenge";
import { useContactForm } from "./use-contact-form";

export function ContactForm({ intent, intentKey, activeServices, labels, locale, privacyHref, siteKey }: {
  intent?: ContactIntent; intentKey: string; activeServices: MaintenanceServiceCode[] | null; labels: ContactLabels;
  locale: string; privacyHref: string; siteKey: string | null;
}) {
  const { widget, getToken } = useContactChallenge(siteKey, locale);
  const { draft, ready, busy, stage, issue, available, success, updateField, removeFile, addFiles, submit } = useContactForm(intent, intentKey, activeServices, getToken);
  const picker = useRef<HTMLInputElement>(null);
  const section = useRef<HTMLElement>(null);
  const feedback = useRef<HTMLDivElement>(null);
  const confirmation = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (intent && !window.location.hash && window.scrollY < 10) section.current?.scrollIntoView();
  }, [intent]);
  useEffect(() => {
    if (success) confirmation.current?.focus();
    else if (issue) feedback.current?.focus();
  }, [issue, success]);

  const fieldMessage = issue?.code === "invalid" && issue.field
    ? Object.entries(labels.fieldErrors).find(([field]) => field === issue.field)?.[1] : undefined;
  const locked = !ready || busy || Boolean(draft.pending);
  const byteFormat = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });

  return (
    <section className={styles.formSection} id="inquiry-form" ref={section} tabIndex={-1} aria-labelledby="contact-form-heading">
      {success ? (
        <div className={styles.confirmation} role="status">
          <h2 id="contact-form-heading" tabIndex={-1} ref={confirmation}>{labels.successTitle}</h2>
          <p>{labels.success}</p>
        </div>
      ) : (
        <>
          <h2 id="contact-form-heading">{labels.title}</h2>
          {siteKey && <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" />}
          <form className={styles.form} noValidate onSubmit={(event) => { event.preventDefault(); if (siteKey) void submit(); }}>
            <fieldset disabled={locked} className={styles.fields} aria-labelledby="contact-form-heading">
              <ContactFields fields={draft.fields} labels={labels} activeServices={activeServices ?? []}
                invalidField={issue?.code === "invalid" ? issue.field : undefined} change={updateField} />
              <section className={styles.attachments} aria-labelledby="contact-files-heading">
                <h3 id="contact-files-heading">{labels.files.title}</h3>
                <p id="contact-files-hint" className={styles.help}>{labels.files.hint}</p>
                {draft.files.length > 0 && (
                  <ul className={styles.fileList}>
                    {draft.files.map((file) => (
                      <li key={file.localId} className={styles.fileRow}>
                        <div>
                          <span className={styles.fileName}>{file.filename}</span>
                          <p className={styles.help}>
                            {byteFormat.format(file.byteSize / (1024 * 1024))}{" MiB · "}
                            {file.uploaded ? labels.files.uploaded : !available.has(file.localId) ? labels.files.reselect
                              : file.reupload ? labels.files.reupload : labels.files.selected}
                          </p>
                        </div>
                        <Button type="button" variant="secondary" size="compact" aria-label={`${labels.files.remove} ${file.filename}`}
                          onClick={() => removeFile(file.localId)}>{labels.files.remove}</Button>
                      </li>
                    ))}
                  </ul>
                )}
                <input ref={picker} type="file" multiple accept={inquiryAttachmentMimeTypes.join(",")} hidden
                  onChange={(event) => {
                    const files = Array.from(event.currentTarget.files ?? []);
                    event.currentTarget.value = "";
                    if (files.length) void addFiles(files);
                  }} />
                <Button type="button" variant="secondary" onClick={() => picker.current?.click()} aria-describedby="contact-files-hint">
                  {labels.files.choose}
                </Button>
              </section>
            </fieldset>
            <div className={styles.submitArea}>
              <div ref={widget} />
              <div ref={feedback} tabIndex={-1}>
                <p className={styles.error} role="alert">
                  {issue && <>{issue.filename && <strong>{issue.filename}{" · "}</strong>}{fieldMessage ?? labels.errors[issue.code]}</>}
                </p>
                {!issue && draft.pending && !busy && <p className={styles.help}>{labels.pending}</p>}
              </div>
              <p className={styles.help} role="status">{busy ? labels.stages[stage] : !siteKey ? labels.disabled : ""}</p>
              <Button type="submit" disabled={!ready || busy || !siteKey}>{draft.pending ? labels.retry : labels.submit}</Button>
              <Link className={styles.privacy} href={privacyHref}>{labels.privacy}</Link>
            </div>
          </form>
        </>
      )}
    </section>
  );
}
