import "server-only";

import {
  CopyObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand,
  type GetObjectCommandInput, type S3Client,
} from "@aws-sdk/client-s3";
import { inspectInquiryAttachment } from "@/lib/inquiries/inspect-attachment";
import { CatalogStorageError, type CatalogAssetStorage } from "./catalog-asset-storage";
import { inspectUploadImage, storedImageMimeTypes } from "./inspect-upload-image";

type Upload = Omit<Parameters<CatalogAssetStorage["inspectAndPromoteUpload"]>[0], "purpose">;
type Destination = { kind: "catalog" | "inquiry" } | { kind: "project"; thumbnailKey: string };

async function readUploadBytes(client: S3Client, input: GetObjectCommandInput) {
  const response = await client.send(new GetObjectCommand(input));
  const body = await response.Body?.transformToByteArray();
  if (!body) throw new CatalogStorageError("OBJECT_MISMATCH");
  return body;
}

async function inspectPdfSignature(client: S3Client, source: GetObjectCommandInput) {
  const first = Buffer.from(await readUploadBytes(client, { ...source, Range: "bytes=0-1023" }));
  if (!first.subarray(0, 5).equals(Buffer.from("%PDF-"))) throw new CatalogStorageError("OBJECT_MISMATCH");
}

export async function inspectAndCopyUpload(client: S3Client, bucket: string, input: Upload, destination: Destination) {
  try {
    const source = { Bucket: bucket, Key: input.temporaryKey };
    const head = await client.send(new HeadObjectCommand(source));
    if (head.ContentLength !== input.byteSize || head.ContentType !== input.mimeType ||
        head.Metadata?.["upload-id"] !== input.uploadId || !head.ETag) {
      throw new CatalogStorageError("OBJECT_MISMATCH");
    }

    // The signed POST may be replayed. Inspect and promote the same object version.
    const readSource = destination.kind === "catalog" ? source : { ...source, IfMatch: head.ETag };
    let width: number | null = null;
    let height: number | null = null;
    let thumbnail: Buffer | undefined;
    if (destination.kind === "inquiry") {
      const body = await readUploadBytes(client, readSource);
      if (body.byteLength !== input.byteSize) throw new CatalogStorageError("OBJECT_MISMATCH");
      ({ width, height } = await inspectInquiryAttachment(body, input.mimeType));
    } else if (storedImageMimeTypes.has(input.mimeType)) {
      const body = await readUploadBytes(client, readSource);
      ({ width, height, thumbnail } = await inspectUploadImage(body, input.mimeType, destination.kind === "project"));
    } else if (input.mimeType === "application/pdf") {
      await inspectPdfSignature(client, readSource);
    } else {
      throw new CatalogStorageError("OBJECT_MISMATCH");
    }

    const cacheControl = destination.kind === "catalog" ? "public, max-age=31536000, immutable" : "private, no-store";
    const copySource = `${bucket}/${input.temporaryKey.split("/").map(encodeURIComponent).join("/")}`;
    await client.send(new CopyObjectCommand({
      Bucket: bucket, Key: input.finalKey, CopySource: copySource, CopySourceIfMatch: head.ETag,
      MetadataDirective: "REPLACE", ContentType: input.mimeType, ContentDisposition: input.disposition,
      CacheControl: cacheControl, Metadata: { "upload-id": input.uploadId },
    }));
    if (destination.kind === "project" && thumbnail) {
      await client.send(new PutObjectCommand({
        Bucket: bucket, Key: destination.thumbnailKey, Body: thumbnail, ContentType: "image/webp", CacheControl: cacheControl,
      }));
    }
    return { mimeType: input.mimeType, byteSize: input.byteSize, width, height };
  } catch (error) {
    if (error instanceof CatalogStorageError) throw error;
    if (destination.kind === "inquiry" && error instanceof Error) {
      if (["NoSuchKey", "NotFound"].includes(error.name)) throw new CatalogStorageError("OBJECT_NOT_FOUND");
      if (error.name === "PreconditionFailed") throw new CatalogStorageError("OBJECT_MISMATCH");
    }
    throw new CatalogStorageError("STORAGE_FAILURE");
  }
}
