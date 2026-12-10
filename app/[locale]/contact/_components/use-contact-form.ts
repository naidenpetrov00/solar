"use client";

import { useEffect, useRef, useState } from "react";
import { InquiryError } from "@/lib/inquiries/errors";
import { inquiryAttachmentLimit } from "@/lib/inquiries/model";
import { normalizeInquiry } from "@/lib/inquiries/validation";
import type { MaintenanceServiceCode } from "@/lib/maintenance/model";
import {
  changeContactField, changeContactFiles, describeContactFile, newContactDraft, resetContactAttempt,
  restoreContactDraft, sameContactFile, storeContactDraft,
  type ContactDraft, type ContactFields, type ContactIntent, type SubmissionSnapshot,
} from "./contact-draft";
import { ContactRequestError, reserveContactFiles, sendContactSnapshot, uploadContactFile, type ContactIssue } from "./contact-http";

type GetToken = (operation: "reserve_inquiry" | "submit_inquiry") => Promise<string>;

function contactIssue(error: unknown): ContactIssue {
  if (error instanceof ContactRequestError) return error.issue;
  if (error instanceof InquiryError) return { code: "invalid", field: error.field };
  return { code: "unavailable" };
}

export function useContactForm(
  intent: ContactIntent | undefined, intentKey: string, activeServices: readonly MaintenanceServiceCode[] | null, getToken: GetToken,
) {
  const [draft, setDraft] = useState(() => newContactDraft(intent, intentKey));
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(false);
  const [stage, setStage] = useState<"checking" | "uploading" | "sending">("checking");
  const [issue, setIssue] = useState<ContactIssue>();
  const [available, setAvailable] = useState<ReadonlySet<string>>(() => new Set());
  const filesInBrowser = useRef(new Map<string, File>());
  const running = useRef(false);
  const current = useRef(draft);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const restored = restoreContactDraft(intent, intentKey, activeServices);
      current.current = restored;
      setDraft(restored);
      setReady(true);
    }, 0);
    return () => clearTimeout(timer);
  }, [intent, intentKey, activeServices]);

  function save(next: ContactDraft) {
    current.current = next;
    storeContactDraft(next);
    setDraft(next);
    return next;
  }

  function updateField(field: keyof ContactFields, value: string) {
    if (running.current || current.current.pending) return;
    save({ ...current.current, fields: changeContactField(current.current.fields, field, value) });
    setIssue(undefined);
  }

  function updateAvailable() {
    setAvailable(new Set(filesInBrowser.current.keys()));
  }

  function removeFile(localId: string) {
    if (running.current || current.current.pending) return;
    const draft = current.current;
    filesInBrowser.current.delete(localId);
    save(changeContactFiles(draft, draft.files.filter((file) => file.localId !== localId)));
    updateAvailable();
    setIssue(undefined);
  }

  async function addFiles(chosen: File[]) {
    if (running.current || current.current.pending) return;
    running.current = true;
    setStage("checking");
    setBusy(true);
    setIssue(undefined);
    const draft = current.current;
    const files = [...draft.files];
    try {
      if (chosen.length > inquiryAttachmentLimit) setIssue({ code: "fileCount" });
      for (const file of chosen.slice(0, inquiryAttachmentLimit)) {
        try {
          const entry = await describeContactFile(file);
          const match = files.find((existing) => sameContactFile(existing, entry));
          if (match) filesInBrowser.current.set(match.localId, file);
          else if (files.length === inquiryAttachmentLimit) setIssue({ code: "fileCount", filename: file.name });
          else {
            files.push(entry);
            filesInBrowser.current.set(entry.localId, file);
          }
        } catch (error) {
          const code = error instanceof Error ? error.message : "";
          setIssue({ code: code === "fileSize" || code === "fileType" ? code : "invalid", filename: file.name });
        }
      }
      if (files.length !== draft.files.length) save(changeContactFiles(draft, files));
      updateAvailable();
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  async function stageFiles(submissionKey: string) {
    let draft = current.current;
    const missing = draft.files.find((file) => !file.uploaded && !filesInBrowser.current.has(file.localId));
    if (missing) throw new ContactRequestError({ code: "fileMissing", filename: missing.filename });
    if (draft.files.every((file) => file.uploaded && file.attachmentId)) return;
    const token = await getToken("reserve_inquiry");
    draft = save({ ...draft, reservationStarted: true });
    const uploads = await reserveContactFiles(submissionKey, draft.files, token);
    draft = save({ ...draft, files: draft.files.map((file, index) => ({
      ...file, attachmentId: uploads[index].attachmentId,
      uploaded: file.uploaded && file.attachmentId === uploads[index].attachmentId,
      reupload: file.reupload || Boolean(file.attachmentId && file.attachmentId !== uploads[index].attachmentId),
    })) });

    setStage("uploading");
    for (const [index, file] of draft.files.entries()) {
      if (file.uploaded) continue;
      const source = filesInBrowser.current.get(file.localId);
      if (!source) throw new ContactRequestError({ code: "fileMissing", filename: file.filename });
      try { await uploadContactFile(uploads[index], source); }
      catch { throw new ContactRequestError({ code: "uploadFailed", filename: file.filename }); }
      draft = save({ ...draft, files: draft.files.map((entry) => entry.localId === file.localId
        ? { ...entry, uploaded: true, reupload: false } : entry) });
    }
  }

  function handleAttemptFailure(error: unknown, sent: boolean, recovering: boolean) {
    const problem = contactIssue(error);
    const draft = current.current;
    const index = /^file:(\d+)$/u.exec(problem.field ?? "");
    const attachment = index ? draft.files[Number(index[1])] : draft.files.find((file) => file.attachmentId === problem.field);
    if (problem.code === "expired" && (!draft.pending || problem.notRecorded)) save(resetContactAttempt(draft));
    else if (problem.notRecorded && problem.code === "invalid" && problem.field === "maintenanceService") {
      save({ ...draft, pending: undefined, fields: { ...draft.fields, maintenanceService: "" } });
    } else if ((!draft.pending || problem.notRecorded) && (problem.code === "attachmentInvalid" || problem.code === "storage" || problem.code === "invalid")) {
      save({ ...draft, pending: undefined, files: problem.code === "attachmentInvalid" && attachment
        ? draft.files.map((file) => file === attachment ? { ...file, uploaded: false, reupload: true } : file)
        : draft.files });
    } else if (sent && !recovering && ["challenge", "origin", "rateLimited"].includes(problem.code)) {
      save({ ...draft, pending: undefined });
    }
    const unknownDelivery = current.current.pending && (problem.code === "unavailable" || problem.code === "conflict");
    setIssue(unknownDelivery ? { code: "unknownDelivery" } : { ...problem, filename: problem.filename ?? attachment?.filename });
  }

  async function submit() {
    if (running.current || !ready || success) return;
    running.current = true;
    setBusy(true);
    setStage("checking");
    setIssue(undefined);
    const original = current.current.pending;
    let sent = false;
    try {
      let snapshot: SubmissionSnapshot;
      if (original) snapshot = original;
      else {
        const submissionKey = current.current.submissionKey ?? crypto.randomUUID();
        normalizeInquiry({ ...current.current.fields, submissionKey });
        save({ ...current.current, submissionKey });
        await stageFiles(submissionKey);
        const { fields, files } = current.current;
        snapshot = { ...fields, submissionKey, attachmentIds: files.map((file) => file.attachmentId ?? "") };
      }
      setStage("checking");
      const token = await getToken("submit_inquiry");
      save({ ...current.current, pending: snapshot });
      setStage("sending");
      sent = true;
      await sendContactSnapshot(snapshot, token);
      storeContactDraft();
      filesInBrowser.current.clear();
      setSuccess(true);
    } catch (error) {
      handleAttemptFailure(error, sent, Boolean(original));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  return { draft, ready, busy, stage, issue, available, success, updateField, removeFile, addFiles, submit };
}
