import "server-only";

import sharp from "sharp";
import { catalogImageMaxEdge, catalogImageMaxPixels } from "@/lib/catalog/catalog-asset-limits";
import { CatalogStorageError } from "./catalog-asset-storage";

export const storedImageMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const imageFormats = new Set(["jpeg", "png", "webp"]);

export async function inspectUploadImage(bytes: Uint8Array, mimeType: string, createThumbnail: boolean) {
  try {
    const image = sharp(bytes, { limitInputPixels: catalogImageMaxPixels });
    const metadata = await image.metadata();
    const expectedMime = metadata.format === "jpeg" ? "image/jpeg" : `image/${metadata.format}`;
    if (
      !metadata.format || !imageFormats.has(metadata.format) || expectedMime !== mimeType ||
      !metadata.width || !metadata.height ||
      metadata.width > catalogImageMaxEdge || metadata.height > catalogImageMaxEdge ||
      metadata.width * metadata.height > catalogImageMaxPixels || (metadata.pages ?? 1) > 1
    ) {
      throw new CatalogStorageError("OBJECT_MISMATCH");
    }
    const thumbnail = createThumbnail
      ? await image.rotate().resize({ width: 240, height: 180, fit: "inside", withoutEnlargement: true })
        .webp().toBuffer()
      : undefined;
    return { width: metadata.width, height: metadata.height, thumbnail };
  } catch {
    throw new CatalogStorageError("OBJECT_MISMATCH");
  }
}

