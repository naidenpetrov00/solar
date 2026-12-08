export class InquiryError extends Error {
  constructor(
    readonly code: "invalid" | "conflict" | "expired" | "attachmentInvalid" | "storage" |
      "forbidden" | "missing" | "stale" | "invalidAssignee",
    readonly field?: string,
  ) {
    super(code);
    this.name = "InquiryError";
  }
}
