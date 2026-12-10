import "server-only";
import { DeleteObjectCommand, GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import {
  catalogStorageProvider,
  CatalogStorageError,
  type CatalogAssetStorage,
} from "./catalog-asset-storage";
import { getCatalogStorageConfig } from "./catalog-storage-config";
import { inspectAndCopyUpload } from "./s3-upload-promotion";

const projectPendingPrefix = "catalog/pending/projects/";
const projectPhotoPrefix = "projects/private/";
const inquiryPendingPrefix = "catalog/pending/inquiries/";
const inquiryPrivatePrefix = "inquiries/private/";

export function inquiryAttachmentKeys(id: string) {
  return { temporaryKey: `${inquiryPendingPrefix}${id}`, finalKey: `${inquiryPrivatePrefix}${id}` };
}

function assertStorageKey(key: string, prefix: string) {
  if (!key.startsWith(prefix) || key.includes("..") || key.includes("\\")) {
    throw new CatalogStorageError("OBJECT_MISMATCH");
  }
}

function thumbnailKey(objectKey: string) {
  return `${objectKey}.thumbnail.webp`;
}

export function safeAttachmentFilename(value: string) {
  const normalized = value.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/gu, "-");
  const trimmed = normalized.replace(/^-+|-+$/gu, "").slice(0, 120);
  return trimmed.toLowerCase().endsWith(".pdf")
    ? trimmed || "document.pdf"
    : `${trimmed || "document"}.pdf`;
}

export class S3CatalogAssetStorage implements CatalogAssetStorage {
  readonly provider = catalogStorageProvider;
  private readonly config = getCatalogStorageConfig();
  private readonly client = new S3Client({
    endpoint: this.config.endpoint,
    region: this.config.region,
    forcePathStyle: this.config.forcePathStyle,
    credentials: {
      accessKeyId: this.config.accessKeyId,
      secretAccessKey: this.config.secretAccessKey,
    },
  });

  async createDirectUploadAuthorization(input: {
    uploadId: string;
    temporaryKey: string;
    mimeType: string;
    byteSize: number;
    disposition: string;
    expiresAt: Date;
  }) {
    assertStorageKey(input.temporaryKey, "catalog/pending/");
    const expires = Math.max(
      1,
      Math.floor((input.expiresAt.getTime() - Date.now()) / 1000),
    );
    try {
      const authorization = await createPresignedPost(this.client, {
        Bucket: this.config.bucket,
        Key: input.temporaryKey,
        Expires: expires,
        Fields: {
          "Content-Type": input.mimeType,
          "Content-Disposition": input.disposition,
          "x-amz-meta-upload-id": input.uploadId,
        },
        Conditions: [
          ["content-length-range", 1, input.byteSize],
          { "Content-Type": input.mimeType },
          { "Content-Disposition": input.disposition },
          { "x-amz-meta-upload-id": input.uploadId },
        ],
      });
      return {
        url: authorization.url,
        fields: authorization.fields,
        expiresAt: input.expiresAt.toISOString(),
      };
    } catch {
      throw new CatalogStorageError("STORAGE_FAILURE");
    }
  }

  authorizeProjectPhoto(input: Parameters<CatalogAssetStorage["createDirectUploadAuthorization"]>[0]) {
    assertStorageKey(input.temporaryKey, projectPendingPrefix);
    return this.createDirectUploadAuthorization(input);
  }

  finalizeProjectPhoto(input: Omit<Parameters<CatalogAssetStorage["inspectAndPromoteUpload"]>[0], "purpose">) {
    assertStorageKey(input.temporaryKey, projectPendingPrefix);
    assertStorageKey(input.finalKey, projectPhotoPrefix);
    return inspectAndCopyUpload(this.client, this.config.bucket, input, {
      kind: "project", thumbnailKey: thumbnailKey(input.finalKey),
    });
  }

  authorizeInquiryAttachment(input: Parameters<CatalogAssetStorage["createDirectUploadAuthorization"]>[0]) {
    assertStorageKey(input.temporaryKey, inquiryPendingPrefix);
    return this.createDirectUploadAuthorization(input);
  }

  finalizeInquiryAttachment(input: Omit<Parameters<CatalogAssetStorage["inspectAndPromoteUpload"]>[0], "purpose">) {
    assertStorageKey(input.temporaryKey, inquiryPendingPrefix);
    assertStorageKey(input.finalKey, inquiryPrivatePrefix);
    return inspectAndCopyUpload(this.client, this.config.bucket, input, { kind: "inquiry" });
  }

  async inspectAndPromoteUpload(input: {
    uploadId: string;
    temporaryKey: string;
    finalKey: string;
    mimeType: string;
    byteSize: number;
    disposition: string;
    purpose: "product_image" | "product_document" | "category_cover";
  }) {
    assertStorageKey(input.temporaryKey, "catalog/pending/");
    assertStorageKey(input.finalKey, "catalog/assets/");
    return inspectAndCopyUpload(this.client, this.config.bucket, input, { kind: "catalog" });
  }

  resolvePublicAssetUrl(objectKey: string) {
    assertStorageKey(objectKey, "catalog/assets/");
    return new URL(
      objectKey.split("/").map(encodeURIComponent).join("/"),
      this.config.publicBaseUrl,
    ).toString();
  }

  async readProjectThumbnail(objectKey: string) {
    assertStorageKey(objectKey, projectPhotoPrefix);
    const response = await this.client.send(new GetObjectCommand({
      Bucket: this.config.bucket,
      Key: thumbnailKey(objectKey),
    }));
    return { body: response.Body?.transformToWebStream() ?? null, byteSize: response.ContentLength };
  }

  async readProjectOriginal(objectKey: string) {
    assertStorageKey(objectKey, projectPhotoPrefix);
    const response = await this.client.send(new GetObjectCommand({
      Bucket: this.config.bucket,
      Key: objectKey,
    }));
    return response.Body?.transformToByteArray() ?? null;
  }

  async readInquiryAttachment(objectKey: string, signal: AbortSignal) {
    assertStorageKey(objectKey, inquiryPrivatePrefix);
    const response = await this.client.send(new GetObjectCommand({
      Bucket: this.config.bucket,
      Key: objectKey,
    }), { abortSignal: signal });
    return response.Body?.transformToWebStream() ?? null;
  }

  async deleteInquiryAttachment(objectKey: string) {
    const prefix = objectKey.startsWith(inquiryPendingPrefix) ? inquiryPendingPrefix : inquiryPrivatePrefix;
    assertStorageKey(objectKey, prefix);
    await this.deleteStorageObject(objectKey);
  }

  async deleteProjectPhotoObject(objectKey: string) {
    const prefix = objectKey.startsWith(projectPendingPrefix) ? projectPendingPrefix : projectPhotoPrefix;
    assertStorageKey(objectKey, prefix);
    await this.deleteStorageObject(objectKey);
    if (prefix === projectPhotoPrefix) await this.deleteStorageObject(thumbnailKey(objectKey));
  }

  async deleteObject(objectKey: string) {
    if (
      !objectKey.startsWith("catalog/pending/") &&
      !objectKey.startsWith("catalog/assets/")
    ) {
      throw new CatalogStorageError("OBJECT_MISMATCH");
    }
    if (objectKey.includes("..") || objectKey.includes("\\")) {
      throw new CatalogStorageError("OBJECT_MISMATCH");
    }
    await this.deleteStorageObject(objectKey);
  }

  private async deleteStorageObject(objectKey: string) {
    try {
      await this.client.send(
        new DeleteObjectCommand({
          Bucket: this.config.bucket,
          Key: objectKey,
        }),
      );
    } catch {
      throw new CatalogStorageError("STORAGE_FAILURE");
    }
  }
}
