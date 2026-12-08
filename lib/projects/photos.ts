import "server-only";

import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { solarProjectPhoto } from "@/db/schema";
import { advanceProjectRevision, assertProjectActor, lockProject, readyProjectPhotos } from "./repository";
import { projectStorage } from "./photo-storage";
import { assertProjectId, ProjectError } from "./validation";

type PhotoEdit = {
  actorId: string;
  projectId: string;
  photoId: string;
  revision: number;
  intent: "up" | "down" | "remove";
};

export async function changeProjectPhotos({ actorId, projectId, photoId, revision, intent }: PhotoEdit) {
  assertProjectId(photoId);
  return db.transaction(async (transaction) => {
    await assertProjectActor(transaction, actorId, "projects:manage", true);
    const project = await lockProject(transaction, projectId, revision);
    const photos = await readyProjectPhotos(transaction, projectId);
    const index = photos.findIndex((photo) => photo.id === photoId);
    if (index < 0) throw new ProjectError("missing");

    if (intent === "remove") {
      if (photos.length === 1 && project.status === "published") throw new ProjectError("lastPhoto");
      photos.splice(index, 1);
      await transaction.update(solarProjectPhoto)
        .set({ state: "delete_pending", position: null, expiresAt: new Date() })
        .where(eq(solarProjectPhoto.id, photoId));
    } else {
      const target = index + (intent === "up" ? -1 : 1);
      if (target < 0 || target >= photos.length) throw new ProjectError("invalid");
      [photos[index], photos[target]] = [photos[target], photos[index]];
    }
    for (const [position, photo] of photos.entries()) {
      await transaction.update(solarProjectPhoto).set({ position })
        .where(eq(solarProjectPhoto.id, photo.id));
    }
    return { photos, revision: await advanceProjectRevision(transaction, project) };
  });
}

export async function readManagedProjectPhoto(actorId: string, projectId: string, photoId: string) {
  assertProjectId(projectId);
  assertProjectId(photoId);
  await assertProjectActor(db, actorId, "projects:view");
  const [photo] = await db.select({
    objectKey: solarProjectPhoto.objectKey,
  }).from(solarProjectPhoto).where(and(
    eq(solarProjectPhoto.id, photoId),
    eq(solarProjectPhoto.projectId, projectId),
    eq(solarProjectPhoto.state, "ready"),
  ));
  if (!photo) throw new ProjectError("missing");
  return projectStorage().readProjectThumbnail(photo.objectKey);
}

