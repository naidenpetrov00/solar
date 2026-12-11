import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { isDeepStrictEqual } from "node:util";
import { GetObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

import { requiredSetting } from "./postgres.mjs";

const permanentPrefixes = ["catalog/assets/", "projects/private/", "inquiries/private/"];
const savedHeaders = ["ContentType", "ContentDisposition", "CacheControl", "ContentEncoding", "ContentLanguage", "Metadata"];

export function isPermanentKey(key) {
  return typeof key === "string" && permanentPrefixes.some((prefix) => key.startsWith(prefix) && key.length > prefix.length);
}

export function objectFile(folder, key) {
  return join(folder, "objects", createHash("sha256").update(key).digest("hex"));
}

export async function fingerprint(stream) {
  const hash = createHash("sha256");
  let bytes = 0;
  for await (const chunk of stream) {
    bytes += chunk.length;
    hash.update(chunk);
  }
  return { bytes, sha256: hash.digest("hex") };
}

export function fingerprintFile(path) {
  return fingerprint(createReadStream(path));
}

function objectHeaders(object) {
  const headers = {};
  for (const name of savedHeaders) {
    if (object[name] !== undefined) headers[name] = object[name];
  }
  return headers;
}

export function s3BackupTarget() {
  const endpoint = new URL(requiredSetting("SOLAR_BACKUP_S3_ENDPOINT"));
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(endpoint.hostname);
  if (!(endpoint.protocol === "https:" || (local && endpoint.protocol === "http:")) ||
      endpoint.username || endpoint.password || endpoint.pathname !== "/" || endpoint.search || endpoint.hash) {
    throw new Error("The backup S3 endpoint must be an HTTPS origin or a loopback HTTP origin.");
  }
  const Bucket = requiredSetting("SOLAR_BACKUP_S3_BUCKET");
  const client = new S3Client({
    endpoint: endpoint.origin,
    region: requiredSetting("SOLAR_BACKUP_S3_REGION"),
    forcePathStyle: local,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: {
      accessKeyId: requiredSetting("SOLAR_BACKUP_S3_ACCESS_KEY_ID"),
      secretAccessKey: requiredSetting("SOLAR_BACKUP_S3_SECRET_ACCESS_KEY"),
    },
  });

  async function get(Key) {
    return client.send(new GetObjectCommand({ Bucket, Key }));
  }

  async function verifyRemote(record) {
    const object = await get(record.key);
    const actual = await fingerprint(object.Body);
    if (actual.bytes !== record.bytes || actual.sha256 !== record.sha256 ||
        !isDeepStrictEqual(objectHeaders(object), record.headers)) {
      throw new Error(`Target S3 object does not match the backup: ${record.key}`);
    }
  }

  return {
    location: `${endpoint.origin}/${Bucket}`,
    close: () => client.destroy(),
    async capture(folder, key) {
      const object = await get(key);
      const path = objectFile(folder, key);
      await pipeline(object.Body, createWriteStream(path, { flags: "wx", mode: 0o600 }));
      const info = await fingerprintFile(path);
      if (info.bytes !== object.ContentLength) throw new Error(`Incomplete S3 object: ${key}`);
      return { key, ...info, headers: objectHeaders(object) };
    },
    async restore(folder, records) {
      const byKey = new Map(records.map((record) => [record.key, record]));
      const existing = new Set();
      let ContinuationToken;
      do {
        const page = await client.send(new ListObjectsV2Command({ Bucket, ContinuationToken }));
        for (const { Key } of page.Contents ?? []) {
          const record = byKey.get(Key);
          if (!record) throw new Error("The target bucket contains an object outside this backup.");
          await verifyRemote(record);
          existing.add(Key);
        }
        ContinuationToken = page.NextContinuationToken;
      } while (ContinuationToken);

      for (const record of records) {
        if (existing.has(record.key)) continue;
        const Body = createReadStream(objectFile(folder, record.key));
        try {
          await client.send(new PutObjectCommand({ Bucket, Key: record.key, Body,
            ContentLength: record.bytes, IfNoneMatch: "*", ...objectHeaders(record.headers) }));
        } finally {
          Body.destroy();
        }
        await verifyRemote(record);
      }
    },
  };
}
