import { normalizeCustomerName, validateCustomerName, validateEmail } from "@/lib/auth-validation";
import type { ContactActionResult, ContactFormValues } from "./model";

export function validateContact(values: ContactFormValues): {
  values: ContactFormValues; field?: ContactActionResult["field"];
} {
  const normalized = {
    ...values, name: normalizeCustomerName(values.name), department: values.department.trim(),
    phone: values.phone.trim(), email: values.email.trim(),
  };
  const { name, department, phone, email } = normalized;
  if (validateCustomerName(name) || /\p{Cc}/u.test(name)) return { values: normalized, field: "name" };
  if (Array.from(department).length > 120 || /\p{Cc}/u.test(department)) return { values: normalized, field: "department" };
  if (!phone && !email) return { values: normalized, field: "contact" };
  if (phone && (phone.length > 80 || !/^\+?[0-9().\- ]+$/u.test(phone) || !/^\d{7,20}$/u.test(phone.replace(/\D/gu, "")))) {
    return { values: normalized, field: "phone" };
  }
  if (email && (validateEmail(email) || /[,;<>"\p{Cc}]/u.test(email))) return { values: normalized, field: "email" };
  return { values: normalized };
}
