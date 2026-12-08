import "server-only";

import { spawn } from "node:child_process";
import { join } from "node:path";
import { CatalogStorageError } from "@/lib/storage/catalog-asset-storage";

const pdfTimeoutMilliseconds = 5000;

export function inspectPdfInChildProcess(bytes: Uint8Array) {
  return new Promise<void>((resolve, reject) => {
    const worker = join(process.cwd(), "lib", "inquiries", "pdf-inspection-worker.mjs");
    const child = spawn(process.execPath, ["--max-old-space-size=96", worker], {
      stdio: ["pipe", "ignore", "ignore"], windowsHide: true,
      env: { NODE_ENV: "production", ...(process.platform === "win32" ? { SystemRoot: process.env.SystemRoot } : {}) },
    });
    let timedOut = false;
    let processFailed = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, pdfTimeoutMilliseconds);

    child.on("error", () => { processFailed = true; });
    // A worker that finishes early can close its input before the parent finishes writing.
    child.stdin.on("error", () => {});
    child.once("close", (code) => {
      clearTimeout(timer);
      if (timedOut || code === 2) reject(new CatalogStorageError("OBJECT_MISMATCH"));
      else if (processFailed || code !== 0) reject(new CatalogStorageError("STORAGE_FAILURE"));
      else resolve();
    });
    child.stdin.end(bytes);
  });
}
