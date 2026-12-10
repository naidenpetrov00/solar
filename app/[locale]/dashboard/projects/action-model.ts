import type { ManagedProject, ProjectErrorCode, ProjectFieldErrors } from "@/lib/projects/model";

export type ProjectActionError = { ok: false; code: ProjectErrorCode; fields?: ProjectFieldErrors };
export type ProjectActionResult<T> = { ok: true; data: T } | ProjectActionError;
export type SaveProjectResult = ProjectActionResult<
  Pick<ManagedProject, "status" | "revision"> & { content?: ManagedProject["content"] }
> | null;

