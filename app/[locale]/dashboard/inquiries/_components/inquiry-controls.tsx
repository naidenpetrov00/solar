"use client";

import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/button";
import type { InquiryOperator } from "@/lib/inquiries/management";
import { DashboardSelect } from "../../_components/dashboard-select";
import type { InquiryActionResult } from "../actions";

type Labels = {
  claim: string; close: string; transfer: string; pending: string;
  selectAssignee: string; assignee: string;
  results: Record<NonNullable<InquiryActionResult>, string>;
};

export function InquiryControls({ status, operators, labels, change }: {
  status: "new" | "in-progress" | "closed";
  operators: InquiryOperator[];
  labels: Labels;
  change: (previous: InquiryActionResult, formData: FormData) => Promise<InquiryActionResult>;
}) {
  const [result, action, pending] = useActionState(change, null);
  const feedback = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!pending && result) feedback.current?.focus();
  }, [pending, result]);
  return (
    <div>
      <div ref={feedback} tabIndex={-1} className={pending || result ? "mb-4" : undefined}>
        <p role="status" aria-atomic="true">{pending ? labels.pending : result === "saved" ? labels.results.saved : ""}</p>
        <p role="alert" aria-atomic="true">{!pending && result && result !== "saved" ? labels.results[result] : ""}</p>
      </div>
      {status === "new" && (
        <form action={action}>
          <input type="hidden" name="intent" value="claim" />
          <Button type="submit" disabled={pending}>{labels.claim}</Button>
        </form>
      )}
      {status === "in-progress" && (
        <div className="flex flex-wrap items-end gap-4">
          {operators.length > 0 && (
            <form action={action} className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="intent" value="transfer" />
              <label className="grid min-w-0 gap-1">
                <span>{labels.assignee}</span>
                <DashboardSelect name="assigneeId" required defaultValue="" disabled={pending}>
                  <option value="" disabled>{labels.selectAssignee}</option>
                  {operators.map(({ id, name, email }) => <option key={id} value={id}>{name} ({email})</option>)}
                </DashboardSelect>
              </label>
              <Button type="submit" variant="secondary" disabled={pending}>{labels.transfer}</Button>
            </form>
          )}
          <form action={action}>
            <input type="hidden" name="intent" value="close" />
            <Button type="submit" disabled={pending}>{labels.close}</Button>
          </form>
        </div>
      )}
    </div>
  );
}
