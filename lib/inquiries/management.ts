import "server-only";

import { and, asc, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { contactInquiry, contactInquiryAttachment } from "@/db/schema/inquiries";
import { isUuid } from "@/lib/catalog/model";
import { hasPermission } from "@/lib/permission-policy";
import { InquiryError } from "./errors";

export type InquiryOperator = { id: string; name: string; email: string };
export type InquiryChange = { kind: "claim" | "close" } | { kind: "transfer"; assigneeId: string };

export async function assertInquiryViewer(userId: string) {
  const [actor] = await db.select({ role: user.role, banned: user.banned }).from(user).where(eq(user.id, userId));
  if (!actor || actor.banned || !hasPermission(actor.role, "inquiries:view")) throw new InquiryError("forbidden");
  return actor;
}

const inquirySummary = {
  id: contactInquiry.id, createdAt: contactInquiry.createdAt, name: contactInquiry.name,
  topic: contactInquiry.topic, status: contactInquiry.status, assigneeName: user.name,
};

export async function listManagedInquiries(userId: string, page: number) {
  await assertInquiryViewer(userId);
  const pageSize = 30;
  const rows = await db.select(inquirySummary).from(contactInquiry)
    .leftJoin(user, eq(contactInquiry.assigneeId, user.id))
    .orderBy(desc(contactInquiry.createdAt), desc(contactInquiry.id))
    .offset((page - 1) * pageSize).limit(pageSize + 1);
  return { rows: rows.slice(0, pageSize), hasNext: rows.length > pageSize };
}

export async function readManagedInquiry(userId: string, inquiryId: string) {
  const actor = await assertInquiryViewer(userId);
  if (!isUuid(inquiryId)) throw new InquiryError("missing");
  const [inquiry] = await db.select({
    ...inquirySummary, assigneeId: contactInquiry.assigneeId, revision: contactInquiry.revision,
    message: contactInquiry.message, phone: contactInquiry.phone, email: contactInquiry.email,
    audience: contactInquiry.audience, project: contactInquiry.project,
    maintenanceService: contactInquiry.maintenanceService, orderNumber: contactInquiry.orderNumber,
  }).from(contactInquiry).leftJoin(user, eq(contactInquiry.assigneeId, user.id)).where(eq(contactInquiry.id, inquiryId));
  if (!inquiry) throw new InquiryError("missing");

  const canManage = hasPermission(actor.role, "inquiries:manage");
  const [attachments, eligible] = await Promise.all([
    db.select({ id: contactInquiryAttachment.id, filename: contactInquiryAttachment.originalFilename })
      .from(contactInquiryAttachment).where(eq(contactInquiryAttachment.inquiryId, inquiryId))
      .orderBy(asc(contactInquiryAttachment.position)),
    canManage && inquiry.status === "in-progress"
      ? db.select({ id: user.id, name: user.name, email: user.email, role: user.role }).from(user)
          .where(and(inArray(user.role, ["administrator", "admin"]), or(eq(user.banned, false), isNull(user.banned))))
          .orderBy(asc(user.name), asc(user.id))
      : [],
  ]);
  const operators: InquiryOperator[] = eligible.filter((operator) =>
    hasPermission(operator.role, "inquiries:manage") && operator.id !== inquiry.assigneeId)
    .map(({ id, name, email }) => ({ id, name, email }));
  return { ...inquiry, attachments, canManage, operators };
}

export async function changeInquiry(
  actorId: string, inquiryId: string, revision: number, change: InquiryChange,
) {
  if (!isUuid(inquiryId) || !Number.isSafeInteger(revision) || revision < 0 || revision > 2_147_483_646) {
    throw new InquiryError("invalid");
  }
  await db.transaction(async (transaction) => {
    const userIds = change.kind === "transfer" ? [actorId, change.assigneeId] : [actorId];
    const operators = await transaction.select({ id: user.id, role: user.role, banned: user.banned }).from(user)
      .where(inArray(user.id, userIds)).orderBy(asc(user.id)).for("share");
    const eligible = (id: string) => operators.some((operator) =>
      operator.id === id && !operator.banned && hasPermission(operator.role, "inquiries:manage"));
    if (!eligible(actorId)) throw new InquiryError("forbidden");
    if (change.kind === "transfer" && !eligible(change.assigneeId)) {
      throw new InquiryError("invalidAssignee");
    }

    const [updated] = await transaction.update(contactInquiry).set({
      revision: sql`${contactInquiry.revision} + 1`,
      status: change.kind === "close" ? "closed" : "in-progress",
      assigneeId: change.kind === "transfer" ? change.assigneeId : change.kind === "claim" ? actorId : undefined,
    }).where(and(
      eq(contactInquiry.id, inquiryId), eq(contactInquiry.revision, revision),
      eq(contactInquiry.status, change.kind === "claim" ? "new" : "in-progress"),
      change.kind === "claim" ? isNull(contactInquiry.assigneeId) : undefined,
      change.kind === "transfer" ? sql`${contactInquiry.assigneeId} IS DISTINCT FROM ${change.assigneeId}` : undefined,
    )).returning({ id: contactInquiry.id });
    if (!updated) throw new InquiryError("stale");
  });
}
