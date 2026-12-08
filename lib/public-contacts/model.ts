export type ContactFormValues = {
  name: string; department: string; phone: string; email: string; visible: boolean;
};

export type ContactActionResult = {
  status: "idle" | "success" | "error";
  code?: "saved" | "invalid" | "stale" | "forbidden";
  field?: "name" | "department" | "phone" | "email" | "contact";
  values?: ContactFormValues;
};

export const emptyContactValues: ContactFormValues = {
  name: "", department: "", phone: "", email: "", visible: true,
};
