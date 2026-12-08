import "server-only";

import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { publicContact } from "@/db/schema/public-contacts";
import { AuthorizationError, hasPermission } from "@/lib/permission-policy";
import type { ContactFormValues } from "./model";

export class ContactStaleError extends Error {}

export async function listPublicContacts() {
  const rows = await db.select().from(publicContact).where(eq(publicContact.visible, true))
    .orderBy(asc(publicContact.createdAt), asc(publicContact.id));
  return rows.map(({ id, name, department, phone, email }) => ({
    id, name, department, phone, email,
    phoneHref: phone ? `tel:${phone.startsWith("+") ? "+" : ""}${phone.replace(/\D/gu, "")}` : undefined,
    emailHref: email ? `mailto:${encodeURIComponent(email.toWellFormed()).replace("%40", "@")}` : undefined,
  }));
}

export async function listManagedContacts() {
  return db.select().from(publicContact).orderBy(asc(publicContact.createdAt), asc(publicContact.id));
}

export async function saveManagedContact(actorId: string, values: ContactFormValues, identity?: { id: string; revision: number }) {
  await db.transaction(async (transaction) => {
    const [actor] = await transaction.select({ role: user.role, banned: user.banned }).from(user)
      .where(eq(user.id, actorId)).for("share");
    if (!actor || actor.banned || !hasPermission(actor.role, "contacts:manage")) {
      throw new AuthorizationError("PERMISSION_DENIED", 403);
    }
    const data = { ...values, department: values.department || null, phone: values.phone || null, email: values.email || null };
    if (!identity) {
      await transaction.insert(publicContact).values(data);
      return;
    }
    const [updated] = await transaction.update(publicContact)
      .set({ ...data, revision: sql`${publicContact.revision} + 1` })
      .where(and(eq(publicContact.id, identity.id), eq(publicContact.revision, identity.revision)))
      .returning({ id: publicContact.id });
    if (!updated) throw new ContactStaleError();
  });
}
