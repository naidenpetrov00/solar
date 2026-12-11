import { spawn } from "node:child_process";
import { open } from "node:fs/promises";

export function requiredSetting(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

// Copies of private project thumbnails and inquiry attachments use derived keys.
const referencedKeysSql = `
  SELECT coalesce(json_agg(key ORDER BY key), '[]'::json) FROM (
    SELECT object_key AS key FROM public.catalog_managed_asset WHERE state = 'ready'
    UNION SELECT object_key FROM public.solar_project_photo WHERE state = 'ready'
    UNION SELECT object_key || '.thumbnail.webp' FROM public.solar_project_photo WHERE state = 'ready'
    UNION SELECT 'inquiries/private/' || id::text FROM public.contact_inquiry_attachment WHERE inquiry_id IS NOT NULL
  ) AS referenced_files;
`;

export function postgresBackupTarget() {
  const project = requiredSetting("SOLAR_BACKUP_COMPOSE_PROJECT");
  const database = requiredSetting("SOLAR_BACKUP_DATABASE");
  const user = requiredSetting("SOLAR_BACKUP_DATABASE_USER");
  if (![database, user].every((name) => /^[a-z_][a-z0-9_]*$/u.test(name))) {
    throw new Error("Use plain PostgreSQL database and user names for backup and restore.");
  }
  const compose = ["compose", "--project-name", project, "--env-file",
    requiredSetting("SOLAR_BACKUP_COMPOSE_ENV"), "-f", "compose.production.yaml"];

  async function docker(args, { inputFile, outputFile, capture = false } = {}) {
    const input = inputFile ? await open(inputFile, "r") : undefined;
    let output;
    try {
      output = outputFile ? await open(outputFile, "wx", 0o600) : undefined;
      return await new Promise((resolve, reject) => {
        const child = spawn("docker", [...compose, ...args], {
          stdio: [input?.fd ?? "ignore", output?.fd ?? (capture ? "pipe" : "inherit"), "inherit"],
        });
        let captured = "";
        child.stdout?.setEncoding("utf8").on("data", (chunk) => { captured += chunk; });
        child.once("error", reject);
        child.once("close", (code, signal) => {
          if (code === 0) resolve(captured.trim());
          else reject(new Error(`Docker Compose ${args[0]} failed (${signal || code}).`));
        });
      });
    } finally {
      await Promise.all([input?.close(), output?.close()]);
    }
  }

  const exec = ["exec", "-T", "database"];
  const connection = ["-U", user, "-d", database];
  const query = (sql) => docker([...exec, "psql", "-X", "-At", "-v", "ON_ERROR_STOP=1", ...connection, "-c", sql], { capture: true });

  return {
    async requireStoppedWeb() {
      const running = await docker(["ps", "--quiet", "--status", "running", "web"], { capture: true });
      if (running) throw new Error(`Stop the web service in ${project} before capturing or restoring a backup.`);
    },
    async requireEmptyDatabase() {
      const occupied = await query(`SELECT EXISTS (
        SELECT 1 FROM pg_namespace WHERE nspname NOT IN ('public', 'information_schema') AND nspname !~ '^pg_'
        UNION ALL SELECT 1 FROM pg_class WHERE relnamespace = 'public'::regnamespace
        UNION ALL SELECT 1 FROM pg_proc WHERE pronamespace = 'public'::regnamespace
        UNION ALL SELECT 1 FROM pg_type WHERE typnamespace = 'public'::regnamespace
      );`);
      if (occupied !== "f") throw new Error("Restore requires a database with an empty public schema and no application schemas.");
    },
    async referencedKeys() {
      return JSON.parse(await query(referencedKeysSql));
    },
    dump: (outputFile) => docker([...exec, "pg_dump", ...connection, "-Fc"], { outputFile }),
    checkDump: (inputFile) => docker([...exec, "pg_restore", "--list"], { inputFile, capture: true }),
    restore: (inputFile) => docker([...exec, "pg_restore", ...connection, "--single-transaction", "--exit-on-error"], { inputFile }),
  };
}
