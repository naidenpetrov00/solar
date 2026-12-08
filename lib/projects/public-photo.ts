import "server-only";

import { and, eq } from "drizzle-orm";
import sharp from "sharp";
import { db } from "@/db";
import { solarProject, solarProjectPhoto } from "@/db/schema";
import { catalogImageMaxPixels } from "@/lib/catalog/catalog-asset-limits";
import { projectStorage } from "./photo-storage";
import { assertProjectId } from "./validation";

export async function readPublishedProjectPhoto(
  projectId: string, photoId: string, width: 640 | 1280,
) {
  assertProjectId(projectId);
  assertProjectId(photoId);
  const [photo] = await db.select({ objectKey: solarProjectPhoto.objectKey })
    .from(solarProjectPhoto)
    .innerJoin(solarProject, eq(solarProject.id, solarProjectPhoto.projectId))
    .where(and(
      eq(solarProject.id, projectId),
      eq(solarProject.status, "published"),
      eq(solarProjectPhoto.id, photoId),
      eq(solarProjectPhoto.state, "ready"),
    ))
    .limit(1);
  if (!photo) return null;

  const original = await projectStorage().readProjectOriginal(photo.objectKey);
  if (!original) return null;

  const image = await sharp(original, { limitInputPixels: catalogImageMaxPixels })
    .rotate()
    .resize({ width, height: width, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
  return Uint8Array.from(image);
}

