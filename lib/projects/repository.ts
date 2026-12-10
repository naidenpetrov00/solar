import "server-only";

import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { solarProject, solarProjectPhoto, user } from "@/db/schema";
import { hasPermission } from "@/lib/permission-policy";
import { assertProjectId, ProjectError } from "./validation";

export type ProjectTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type ProjectExecutor = typeof db | ProjectTransaction;

export async function assertProjectActor(
  executor: ProjectExecutor,
  actorId: string,
  permission: "projects:view" | "projects:manage",
  lock = false,
) {
  const query = executor.select({ role: user.role, banned: user.banned })
    .from(user).where(eq(user.id, actorId)).limit(1);
  const [actor] = await (lock ? query.for("update") : query);
  if (!actor || actor.banned || !hasPermission(actor.role, permission)) {
    throw new ProjectError("forbidden");
  }
}

export async function lockProject(transaction: ProjectTransaction, id: string, revision?: number) {
  assertProjectId(id);
  const [project] = await transaction.select().from(solarProject)
    .where(eq(solarProject.id, id)).for("update");
  if (!project) throw new ProjectError("missing");
  if (revision !== undefined && project.revision !== revision) throw new ProjectError("stale");
  return project;
}

export function readyProjectPhotos(executor: ProjectExecutor, projectId: string) {
  return executor.select({ id: solarProjectPhoto.id, filename: solarProjectPhoto.originalFilename })
    .from(solarProjectPhoto)
    .where(and(eq(solarProjectPhoto.projectId, projectId), eq(solarProjectPhoto.state, "ready")))
    .orderBy(asc(solarProjectPhoto.position), asc(solarProjectPhoto.id));
}

export async function advanceProjectRevision(
  transaction: ProjectTransaction,
  project: { id: string; revision: number },
  changes: Partial<typeof solarProject.$inferInsert> = {},
) {
  const revision = project.revision + 1;
  await transaction.update(solarProject)
    .set({ ...changes, revision, updatedAt: new Date() })
    .where(eq(solarProject.id, project.id));
  return revision;
}
