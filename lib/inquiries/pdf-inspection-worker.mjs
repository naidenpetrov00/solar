import { Buffer } from "node:buffer";

const invalidDocument = 2;
const parserUnavailable = 3;
const maximumBytes = 10 * 1024 * 1024;

async function inspectPdf() {
  const chunks = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    length += chunk.length;
    if (length > maximumBytes) return invalidDocument;
    chunks.push(chunk);
  }

  let library;
  try {
    const { PDFiumLibrary } = await import("@hyzyla/pdfium/inline");
    library = await PDFiumLibrary.init({ disableBase64Warning: true });
  } catch {
    return parserUnavailable;
  }

  try {
    const document = await library.loadDocument(Buffer.concat(chunks, length));
    try {
      const count = document.getPageCount();
      if (!Number.isSafeInteger(count) || count < 1) return invalidDocument;
      for (const page of document.pages()) {
        try {
          const { originalWidth: width, originalHeight: height } = page.getOriginalSize();
          if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0 ||
              page.getObjectCount() < 0) return invalidDocument;
        } finally {
          page.close();
        }
      }
      return 0;
    } finally {
      document.destroy();
    }
  } catch {
    return invalidDocument;
  } finally {
    library.destroy();
  }
}

process.exitCode = await inspectPdf().catch(() => parserUnavailable);
