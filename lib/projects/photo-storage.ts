import "server-only";

import { and, eq, lte, or } from "drizzle-orm";
import { db } from "@/db";
import { solarProjectPhoto } from "@/db/schema";
import { S3CatalogAssetStorage } from "@/lib/storage/s3-catalog-asset-storage";
import { ProjectError } from "./validation";

export function projectStorage() {
  try {
    return new S3CatalogAssetStorage();
  } catch {
    throw new ProjectError("storage");
  }
}

function cleanupDue(now: Date) {
  return and(
    or(eq(solarProjectPhoto.state, "pending"), eq(solarProjectPhoto.state, "delete_pending")),
    lte(solarProjectPhoto.expiresAt, now),
  );
}

export async function cleanupProjectPhoto(id: string) {
  await db.transaction(async (transaction) => {
    const [photo] = await transaction.select().from(solarProjectPhoto)
      .where(and(eq(solarProjectPhoto.id, id), cleanupDue(new Date()))).for("update");
    if (!photo) return;
    try {
      const storage = projectStorage();
      await storage.deleteProjectPhotoObject(photo.objectKey);
      await storage.deleteProjectPhotoObject(photo.temporaryKey);
    } catch (error) {
      console.warn("Project photo storage cleanup will retry", {
        photoId: id,
        error: error instanceof Error ? error.name : "UnknownError",
      });
      await transaction.update(solarProjectPhoto).set({
        state: "delete_pending", expiresAt: new Date(Date.now() + 5 * 60_000),
      })
        .where(eq(solarProjectPhoto.id, id));
      return;
    }
    await transaction.delete(solarProjectPhoto).where(eq(solarProjectPhoto.id, id));
  });
}

export async function cleanupProjectPhotos() {
  const due = await db.select({ id: solarProjectPhoto.id }).from(solarProjectPhoto)
    .where(cleanupDue(new Date())).orderBy(solarProjectPhoto.expiresAt).limit(4);
  for (const { id } of due) await cleanupProjectPhoto(id);
}

