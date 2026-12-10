import "server-only";

import { and, eq, gt, or } from "drizzle-orm";
import { db } from "@/db";
import { solarProjectPhoto } from "@/db/schema";
import { validateUploadDescriptor } from "@/lib/catalog/management-asset-validation";
import type { UploadDescriptor } from "@/lib/catalog/management-asset-types";
import { projectPhotoLimit, type ProjectMedia } from "./model";
import { advanceProjectRevision, assertProjectActor, lockProject, readyProjectPhotos } from "./repository";
import { projectStorage } from "./photo-storage";
import { assertProjectId, ProjectError } from "./validation";

const authorizationDuration = 10 * 60_000;
const reservationDuration = 24 * 60 * 60_000;

type UploadInput = {
  actorId: string;
  projectId: string;
  photoId: string;
  revision: number;
};

export async function authorizeProjectUpload(input: UploadInput, descriptor: UploadDescriptor) {
  const { actorId, projectId, photoId, revision } = input;
  assertProjectId(photoId);
  let normalized;
  try {
    normalized = validateUploadDescriptor("product_image", descriptor);
  } catch {
    throw new ProjectError("invalid");
  }
  const storage = projectStorage();
  const now = new Date();
  const row = await db.transaction(async (transaction) => {
    await assertProjectActor(transaction, actorId, "projects:manage", true);
    await lockProject(transaction, projectId, revision);
    const [existing] = await transaction.select().from(solarProjectPhoto)
      .where(eq(solarProjectPhoto.id, photoId)).for("update");
    if (existing) {
      if (existing.actorId !== actorId || existing.projectId !== projectId) throw new ProjectError("missing");
      if (existing.state !== "pending" || existing.expiresAt <= now) throw new ProjectError("expired");
      if (existing.mimeType !== descriptor.mimeType || existing.byteSize !== descriptor.byteSize ||
          existing.originalFilename !== normalized.originalFilename) throw new ProjectError("invalid");
      return existing;
    }

    const reserved = await transaction.select({ id: solarProjectPhoto.id }).from(solarProjectPhoto)
      .where(and(eq(solarProjectPhoto.projectId, projectId), or(
        eq(solarProjectPhoto.state, "ready"),
        and(eq(solarProjectPhoto.state, "pending"), gt(solarProjectPhoto.expiresAt, now)),
      )));
    if (reserved.length >= projectPhotoLimit) throw new ProjectError("photoLimit");
    const filename = `${photoId}.${normalized.extension}`;
    const [photo] = await transaction.insert(solarProjectPhoto).values({
      id: photoId,
      projectId,
      actorId,
      objectKey: `projects/private/${filename}`,
      temporaryKey: `catalog/pending/projects/${filename}`,
      originalFilename: normalized.originalFilename,
      mimeType: descriptor.mimeType,
      byteSize: descriptor.byteSize,
      expiresAt: new Date(now.getTime() + reservationDuration),
    }).returning();
    return photo;
  });

  try {
    return await storage.authorizeProjectPhoto({
      uploadId: row.id,
      temporaryKey: row.temporaryKey,
      mimeType: row.mimeType,
      byteSize: row.byteSize,
      disposition: "inline",
      expiresAt: new Date(Math.min(row.expiresAt.getTime(), now.getTime() + authorizationDuration)),
    });
  } catch {
    throw new ProjectError("storage");
  }
}

export async function finalizeProjectUpload(input: UploadInput): Promise<ProjectMedia> {
  const { actorId, projectId, photoId } = input;
  assertProjectId(photoId);
  const result = await db.transaction(async (transaction) => {
    await assertProjectActor(transaction, actorId, "projects:manage", true);
    const project = await lockProject(transaction, projectId);
    const [photo] = await transaction.select().from(solarProjectPhoto)
      .where(and(eq(solarProjectPhoto.id, photoId), eq(solarProjectPhoto.projectId, projectId))).for("update");
    if (!photo || photo.actorId !== actorId) throw new ProjectError("missing");
    if (photo.state === "delete_pending") throw new ProjectError("expired");
    const photos = await readyProjectPhotos(transaction, projectId);
    // A replay may acknowledge only the revision produced by the original upload.
    if (photo.state === "ready") {
      if (photo.attachedRevision !== input.revision + 1 || project.revision !== photo.attachedRevision) {
        throw new ProjectError("stale");
      }
      return { media: { revision: project.revision, photos }, temporaryKey: photo.temporaryKey };
    }
    if (photo.expiresAt <= new Date()) throw new ProjectError("expired");
    if (project.revision !== input.revision) throw new ProjectError("stale");
    if (photos.length >= projectPhotoLimit) throw new ProjectError("photoLimit");

    let stored;
    try {
      stored = await projectStorage().finalizeProjectPhoto({
        uploadId: photo.id,
        temporaryKey: photo.temporaryKey,
        finalKey: photo.objectKey,
        mimeType: photo.mimeType,
        byteSize: photo.byteSize,
        disposition: "inline",
      });
    } catch {
      throw new ProjectError("storage");
    }

    const revision = await advanceProjectRevision(transaction, project);
    await transaction.update(solarProjectPhoto).set({
      state: "ready", attachedRevision: revision, position: photos.length,
      width: stored.width, height: stored.height,
    }).where(eq(solarProjectPhoto.id, photoId));
    return {
      media: { revision, photos: [...photos, { id: photo.id, filename: photo.originalFilename }] },
      temporaryKey: photo.temporaryKey,
    };
  });

  try {
    await projectStorage().deleteProjectPhotoObject(result.temporaryKey);
  } catch {
    // The pending-prefix lifecycle rule also covers a failed delete or a replayed signed POST.
  }
  return result.media;
}

export async function abandonProjectUpload(actorId: string, projectId: string, photoId: string) {
  assertProjectId(photoId);
  await db.transaction(async (transaction) => {
    await assertProjectActor(transaction, actorId, "projects:manage", true);
    await lockProject(transaction, projectId);
    await transaction.update(solarProjectPhoto).set({ state: "delete_pending", expiresAt: new Date() })
      .where(and(
        eq(solarProjectPhoto.id, photoId), eq(solarProjectPhoto.projectId, projectId),
        eq(solarProjectPhoto.actorId, actorId), eq(solarProjectPhoto.state, "pending"),
      ));
  });
}

