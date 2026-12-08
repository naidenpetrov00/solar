export function contactLabels(t: (key: string) => string) {
  return {
    title: t("form.title"), submit: t("form.submit"), retry: t("form.retry"), pending: t("form.pending"),
    successTitle: t("form.successTitle"), success: t("form.success"), disabled: t("form.disabled"),
    contactHint: t("form.contactHint"), chooseTopic: t("form.chooseTopic"), chooseOption: t("form.chooseOption"),
    privacy: t("form.privacy"),
    fields: {
      name: t("fields.name"), phone: t("fields.phone"), email: t("fields.email"), message: t("fields.message"),
      topic: t("fields.topic"), audience: t("fields.audience"), project: t("fields.project"),
      maintenanceService: t("fields.maintenanceService"), orderNumber: t("fields.orderNumber"),
    },
    topics: {
      installation: t("topics.installation"), "autonomous-power": t("topics.autonomous-power"),
      maintenance: t("topics.maintenance"), equipment: t("topics.equipment"),
      "order-question": t("topics.order-question"), other: t("topics.other"),
    },
    audiences: { home: t("audiences.home"), business: t("audiences.business") },
    projects: { "business-property": t("projects.business-property"), "investor-park": t("projects.investor-park") },
    services: {
      "panel-cleaning": t("services.panel-cleaning"), "grounds-care": t("services.grounds-care"),
      "technical-maintenance": t("services.technical-maintenance"),
    },
    files: {
      title: t("files.title"), hint: t("files.hint"), choose: t("files.choose"), remove: t("files.remove"),
      selected: t("files.selected"), uploaded: t("files.uploaded"), reupload: t("files.reupload"), reselect: t("files.reselect"),
    },
    stages: { checking: t("stages.checking"), uploading: t("stages.uploading"), sending: t("stages.sending") },
    errors: {
      invalid: t("errors.invalid"), unavailable: t("errors.unavailable"), origin: t("errors.unavailable"),
      challenge: t("errors.challenge"), rateLimited: t("errors.rateLimited"), expired: t("errors.expired"),
      conflict: t("errors.conflict"), storage: t("errors.storage"), attachmentInvalid: t("errors.attachmentInvalid"),
      fileSize: t("errors.fileSize"), fileType: t("errors.fileType"), fileCount: t("errors.fileCount"),
      fileMissing: t("errors.fileMissing"), uploadFailed: t("errors.uploadFailed"), unknownDelivery: t("errors.unknownDelivery"),
    },
    fieldErrors: {
      name: t("errors.name"), topic: t("errors.topic"), message: t("errors.message"), phone: t("errors.phone"),
      email: t("errors.email"), contact: t("errors.contact"), selection: t("errors.selection"),
      maintenanceService: t("errors.maintenanceService"), orderNumber: t("errors.orderNumber"),
    },
  };
}

export type ContactLabels = ReturnType<typeof contactLabels>;
