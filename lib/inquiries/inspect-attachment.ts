import "server-only";

import sharp from "sharp";
import { CatalogStorageError } from "@/lib/storage/catalog-asset-storage";
import { inspectPdfInChildProcess } from "./pdf-inspection";

const maximumImagePixels = 32_000_000;
const maximumImageEdge = 8192;
const maximumImageDecodeSeconds = 5;

async function decodeInquiryImage(bytes: Uint8Array, mimeType: string) {
  try {
    const image = sharp(bytes, {
      failOn: "warning", limitInputPixels: maximumImagePixels, limitInputChannels: 4,
    });
    const { format, width, height, pages = 1 } = await image.metadata();
    if (`image/${format}` !== mimeType || !width || !height || pages !== 1 ||
        width > maximumImageEdge || height > maximumImageEdge || width * height > maximumImagePixels) {
      throw new CatalogStorageError("OBJECT_MISMATCH");
    }

    // Read every pixel and discard the result. Inspecting metadata alone accepts truncated images.
    await image.raw({ depth: "uchar" }).timeout({ seconds: maximumImageDecodeSeconds }).toBuffer();
    return { width, height };
  } catch {
    throw new CatalogStorageError("OBJECT_MISMATCH");
  }
}

async function readInquiryPdf(bytes: Uint8Array) {
  const header = Buffer.from(bytes.subarray(0, 8)).toString("latin1");
  const trailer = Buffer.from(bytes.subarray(-1024)).toString("latin1");
  if (!/^%PDF-[12]\.\d$/u.test(header) || !trailer.trimEnd().endsWith("%%EOF")) {
    throw new CatalogStorageError("OBJECT_MISMATCH");
  }

  await inspectPdfInChildProcess(bytes);
}

export async function inspectInquiryAttachment(bytes: Uint8Array, mimeType: string) {
  if (mimeType !== "application/pdf") return decodeInquiryImage(bytes, mimeType);
  await readInquiryPdf(bytes);
  return { width: null, height: null };
}
