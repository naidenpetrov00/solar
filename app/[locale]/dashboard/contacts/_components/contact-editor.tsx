"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { Button } from "@/components/button";
import type { ContactActionResult, ContactFormValues } from "@/lib/public-contacts/model";
import styles from "../contacts.module.css";

export type ContactEditorLabels = {
  add: string; edit: string; name: string; department: string; phone: string; email: string; visible: string;
  save: string; saving: string; contactHint: string; reload: string;
  results: Record<"saved" | "invalid" | "stale" | "forbidden", string>;
  errors: Record<"name" | "department" | "phone" | "email" | "contact", string>;
};

export function ContactEditor({ labels, values, creating, action }: {
  labels: ContactEditorLabels; values: ContactFormValues; creating: boolean;
  action: (previous: ContactActionResult, data: FormData) => Promise<ContactActionResult>;
}) {
  const [result, submit, pending] = useActionState(action, { status: "idle" });
  const feedback = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const prefix = useId();
  useEffect(() => {
    if (result.status !== "idle") {
      feedback.current?.focus();
      if (result.status === "success" && creating) form.current?.reset();
    }
  }, [result, creating]);
  const shown = result.values ?? values;
  const input = (field: "name" | "department" | "phone" | "email", type = "text", maxLength = 100) => (
    <label className={styles.label}>
      {labels[field]}
      <input className={styles.input} name={field} type={type} maxLength={maxLength} defaultValue={shown[field]}
        required={field === "name"} aria-invalid={result.field === field || (result.field === "contact" && (field === "phone" || field === "email")) || undefined}
        aria-describedby={result.field === field || (result.field === "contact" && (field === "phone" || field === "email")) ? `${prefix}-error` : undefined} />
    </label>
  );

  return (
    <section className={styles.editor}>
      <h2>{creating ? labels.add : labels.edit}</h2>
      <form ref={form} action={submit} className={styles.form} noValidate>
        <fieldset disabled={pending} className={styles.fields}>
          {input("name")}
          {input("department", "text", 120)}
          <p className={styles.hint}>{labels.contactHint}</p>
          {input("phone", "tel", 80)}
          {input("email", "email", 320)}
          <label className={styles.checkbox}><input type="checkbox" name="visible" defaultChecked={shown.visible} />{labels.visible}</label>
          <div ref={feedback} tabIndex={-1}>
            <p id={`${prefix}-error`} role={result.status === "error" ? "alert" : "status"}>
              {result.code && (result.field ? labels.errors[result.field] : labels.results[result.code])}
            </p>
            {result.code === "stale" && <Button type="button" variant="secondary" onClick={() => window.location.reload()}>{labels.reload}</Button>}
          </div>
          <Button type="submit" disabled={pending}>{pending ? labels.saving : labels.save}</Button>
        </fieldset>
      </form>
    </section>
  );
}
