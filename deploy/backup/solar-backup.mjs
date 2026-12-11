import { lstat, mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";

import { fingerprintFile, isPermanentKey, objectFile, s3BackupTarget } from "./objects.mjs";
import { postgresBackupTarget } from "./postgres.mjs";

const manifestName = "manifest.json";
const dumpName = "solar.dump";

function validFingerprint(value) {
  return value && Number.isSafeInteger(value.bytes) && value.bytes > 0 && /^[a-f0-9]{64}$/u.test(value.sha256);
}

async function checkFile(path, saved) {
  if (!(await lstat(path)).isFile()) throw new Error(`Expected a regular backup file: ${path}`);
  const actual = await fingerprintFile(path);
  if (actual.bytes !== saved.bytes || actual.sha256 !== saved.sha256) {
    throw new Error(`Backup file failed the checksum check: ${path}`);
  }
}

async function verify(folder) {
  const manifestPath = join(folder, manifestName);
  const objectsPath = join(folder, "objects");
  if (!(await lstat(manifestPath)).isFile() || !(await lstat(objectsPath)).isDirectory()) {
    throw new Error("Expected a regular backup manifest and objects directory.");
  }
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  if (manifest.version !== 1 || typeof manifest.sourceBucket !== "string" ||
      !validFingerprint(manifest.database) || !Array.isArray(manifest.objects)) {
    throw new Error("Invalid or incomplete Solar backup manifest.");
  }

  await checkFile(join(folder, dumpName), manifest.database);
  const keys = new Set();
  const expectedFiles = new Set();
  for (const object of manifest.objects) {
    if (!object || !isPermanentKey(object.key) || keys.has(object.key) ||
        !validFingerprint(object) || !object.headers || typeof object.headers !== "object" || Array.isArray(object.headers)) {
      throw new Error("Invalid or repeated S3 object in the backup manifest.");
    }
    keys.add(object.key);
    const path = objectFile(folder, object.key);
    expectedFiles.add(basename(path));
    await checkFile(path, object);
  }
  for (const entry of await readdir(objectsPath)) {
    if (!expectedFiles.has(entry)) throw new Error("The backup contains an object file outside the manifest.");
  }
  return manifest;
}

async function create(folder) {
  const db = postgresBackupTarget();
  const s3 = s3BackupTarget();
  try {
    await db.requireStoppedWeb();
    const keys = await db.referencedKeys();
    if (!keys.every(isPermanentKey)) throw new Error("Database references an unexpected S3 prefix.");

    await mkdir(folder, { mode: 0o700 });
    await mkdir(join(folder, "objects"), { mode: 0o700 });
    const dump = join(folder, dumpName);
    await db.dump(dump);
    await db.checkDump(dump);
    const database = await fingerprintFile(dump);

    const objects = [];
    for (const key of keys) objects.push(await s3.capture(folder, key));

    const manifest = { version: 1, createdAt: new Date().toISOString(), sourceBucket: s3.location, database, objects };
    const stagedManifest = join(folder, `${manifestName}.partial`);
    await writeFile(stagedManifest, JSON.stringify(manifest, null, 2), { flag: "wx", mode: 0o600 });
    await rename(stagedManifest, join(folder, manifestName));
    return manifest;
  } finally {
    s3.close();
  }
}

async function restore(folder) {
  const manifest = await verify(folder);
  const db = postgresBackupTarget();
  const s3 = s3BackupTarget();
  try {
    if (s3.location === manifest.sourceBucket) throw new Error("Use a separate S3 bucket for restore.");
    const dump = join(folder, dumpName);
    await db.requireStoppedWeb();
    await db.requireEmptyDatabase();
    await db.checkDump(dump);

    // Keep the database empty until every referenced file is present and verified.
    await s3.restore(folder, manifest.objects);
    await db.restore(dump);
    return manifest;
  } finally {
    s3.close();
  }
}

const operations = new Map([["create", create], ["verify", verify], ["restore", restore]]);
const [operation, directory, ...extra] = process.argv.slice(2);
try {
  const run = operations.get(operation);
  if (!run || !directory || extra.length) {
    throw new Error("Usage: node deploy/backup/solar-backup.mjs <create|verify|restore> <backup-directory>");
  }
  const folder = resolve(directory);
  const manifest = await run(folder);
  console.log(`Solar backup ${operation} OK: ${manifest.objects.length} S3 object(s), ${folder}`);
} catch (error) {
  console.error(`Solar backup ${operation ?? "command"} failed: ${error.message}`);
  process.exitCode = 1;
}
