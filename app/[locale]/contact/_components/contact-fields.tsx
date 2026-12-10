import type { ComponentProps } from "react";
import { businessProjectCodes } from "@/lib/inquiries/contact-intent";
import { inquiryTopics } from "@/lib/inquiries/model";
import type { MaintenanceServiceCode } from "@/lib/maintenance/model";
import type { ContactFields as Fields } from "./contact-draft";
import type { ContactLabels } from "./contact-labels";
import styles from "../contact.module.css";

type Props = {
  fields: Fields; labels: ContactLabels; activeServices: MaintenanceServiceCode[];
  invalidField?: string; change: (field: keyof Fields, value: string) => void;
};

export function ContactFields({ fields, labels, activeServices, invalidField, change }: Props) {
  function input(name: keyof Fields, props: ComponentProps<"input"> = {}) {
    return (
      <label className={styles.label}>
        {labels.fields[name]}
        <input {...props} className={styles.control} name={name} value={fields[name]} onChange={(event) => change(name, event.target.value)}
          aria-invalid={invalidField === name || (invalidField === "contact" && (name === "phone" || name === "email")) || undefined}
          aria-describedby={name === "phone" || name === "email" ? "contact-method-hint" : undefined} />
      </label>
    );
  }

  function select(name: keyof Fields, options: readonly string[], label: (option: string) => string, required = false) {
    return (
      <label className={styles.label}>
        {labels.fields[name]}
        <select className={styles.control} name={name} value={fields[name]} onChange={(event) => change(name, event.target.value)}
          required={required} aria-invalid={invalidField === name || (invalidField === "selection" && name !== "topic") || undefined}>
          <option value="">{required ? labels.chooseTopic : labels.chooseOption}</option>
          {options.map((option) => <option key={option} value={option}>{label(option)}</option>)}
        </select>
      </label>
    );
  }

  return (
    <>
      {input("name", { autoComplete: "name", required: true, maxLength: 100 })}
      <div className={styles.pair}>
        <p id="contact-method-hint" className={styles.help}>{labels.contactHint}</p>
        {input("phone", { type: "tel", autoComplete: "tel", maxLength: 80 })}
        {input("email", { type: "email", autoComplete: "email", maxLength: 320 })}
      </div>
      {select("topic", inquiryTopics, (option) => labels.topics[option as keyof typeof labels.topics], true)}
      {fields.topic === "installation" && select("audience", ["home", "business"], (option) => labels.audiences[option as "home" | "business"])}
      {fields.topic === "installation" && fields.audience === "business" &&
        select("project", businessProjectCodes, (option) => labels.projects[option as keyof typeof labels.projects])}
      {fields.topic === "maintenance" && activeServices.length > 0 &&
        select("maintenanceService", activeServices, (option) => labels.services[option as MaintenanceServiceCode])}
      {fields.topic === "order-question" && input("orderNumber", { maxLength: 80 })}
      <label className={styles.label}>
        {labels.fields.message}
        <textarea className={styles.control} name="message" required rows={5} maxLength={5000} value={fields.message}
          onChange={(event) => change("message", event.target.value)} aria-invalid={invalidField === "message" || undefined} />
      </label>
    </>
  );
}
