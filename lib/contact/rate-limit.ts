import "server-only";

import { createHmac } from "node:crypto";
import { asc, inArray, lt, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { contactRateLimit } from "@/db/schema/contact-rate-limits";

export type ContactOperation = "reserve_inquiry" | "submit_inquiry";

const windowSeconds = 600;
const windowMilliseconds = windowSeconds * 1000;
const ipLimits: Record<ContactOperation, number> = { reserve_inquiry: 12, submit_inquiry: 8 };

export class ContactRateError extends Error {
  constructor(readonly retryAfter: number, readonly replayed = false) {
    super(replayed ? "challenge" : "rateLimited");
  }
}

type LimitExecutor = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

function hashedKey(secret: string, value: string) {
  return createHmac("sha256", secret).update(value).digest("hex");
}

async function consumeWindow(executor: LimitExecutor, secret: string, scope: string, limit: number) {
  const now = Date.now();
  const end = (Math.floor(now / windowMilliseconds) + 1) * windowMilliseconds;
  const key = hashedKey(secret, `window:${end}:${scope}`);
  const [accepted] = await executor.insert(contactRateLimit).values({ key, count: 1, expiresAt: new Date(end) })
    .onConflictDoUpdate({
      target: contactRateLimit.key,
      set: { count: sql`${contactRateLimit.count} + 1` },
      setWhere: lt(contactRateLimit.count, limit),
    }).returning({ key: contactRateLimit.key });
  if (!accepted) throw new ContactRateError(Math.max(1, Math.ceil((end - now) / 1000)));
}

export function limitContactAddress(secret: string, operation: ContactOperation, ip: string) {
  return consumeWindow(db, secret, `${operation}:ip:${ip}`, ipLimits[operation]);
}

export async function redeemContactAttempt(secret: string, operation: ContactOperation, submissionKey: string, token: string) {
  await db.transaction(async (transaction) => {
    const [fresh] = await transaction.insert(contactRateLimit).values({
      key: hashedKey(secret, `token:${token}`), count: 1, expiresAt: new Date(Date.now() + windowMilliseconds),
    }).onConflictDoNothing().returning({ key: contactRateLimit.key });
    if (!fresh) throw new ContactRateError(0, true);
    await consumeWindow(transaction, secret, `${operation}:attempt:${submissionKey}`, 6);
  });
}

export async function cleanExpiredContactLimits() {
  const now = new Date();
  const due = db.select({ key: contactRateLimit.key }).from(contactRateLimit)
    .where(lte(contactRateLimit.expiresAt, now)).orderBy(asc(contactRateLimit.expiresAt)).limit(1000);
  await db.delete(contactRateLimit).where(inArray(contactRateLimit.key, due));
}
