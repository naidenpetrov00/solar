"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/authorization";
import { AuthorizationError } from "@/lib/permission-policy";
import type { UploadDescriptor } from "@/lib/catalog/management-asset-types";
import { createProjectDraft, saveProject } from "@/lib/projects/management";
import { cleanupProjectPhoto, cleanupProjectPhotos } from "@/lib/projects/photo-storage";
import { abandonProjectUpload, authorizeProjectUpload, finalizeProjectUpload } from "@/lib/projects/photo-upload";
import { changeProjectPhotos } from "@/lib/projects/photos";
import { ProjectError } from "@/lib/projects/validation";
import { dashboardProjectRouteSlug, dashboardProjectsRouteSlug, localizedPath, supportedLocales } from "../../_lib/routes";
import type { ProjectActionResult, SaveProjectResult } from "./action-model";
import { projectPageError, projectPageLocale, requireProjectPageUser } from "./access";

function revalidateProjectList() {
  for (const locale of supportedLocales) {
    revalidatePath(localizedPath(locale, dashboardProjectsRouteSlug));
  }
  revalidatePath("/[locale]/dashboard/projects", "page");
}

async function managementAction<T>(run: (actorId: string) => Promise<T>): Promise<ProjectActionResult<T>> {
  try {
    const actor = await requirePermission("projects:manage");
    return { ok: true, data: await run(actor.id) };
  } catch (error) {
    if (error instanceof AuthorizationError) return { ok: false, code: "forbidden" };
    if (error instanceof ProjectError) return { ok: false, code: error.code, fields: error.fields };
    throw error;
  }
}

function schedulePhotoCleanup(photoId?: string) {
  after(async () => {
    try {
      if (photoId) await cleanupProjectPhoto(photoId);
      await cleanupProjectPhotos();
    } catch (error) {
      console.warn("Project photo cleanup could not complete", {
        error: error instanceof Error ? error.name : "UnknownError",
      });
    }
  });
}

export async function createProjectAction(localeParam: string) {
  const locale = projectPageLocale(localeParam);
  const user = await requireProjectPageUser(locale, dashboardProjectsRouteSlug);
  const id = await createProjectDraft(user.id).catch((error: unknown) => projectPageError(locale, error));
  revalidateProjectList();
  redirect(localizedPath(locale, dashboardProjectRouteSlug(id)));
}

export async function saveProjectAction(
  projectId: string, form: FormData,
): Promise<SaveProjectResult> {
  if (!(form instanceof FormData)) return { ok: false, code: "invalid" };
  const rawRevision = form.get("revision");
  if (typeof rawRevision !== "string" || !/^\d+$/u.test(rawRevision) || !Number.isSafeInteger(Number(rawRevision))) {
    return { ok: false, code: "invalid" };
  }
  return managementAction(async (actorId) => {
    const result = await saveProject(actorId, projectId, Number(rawRevision), form);
    revalidateProjectList();
    return result;
  });
}

export async function authorizeProjectUploadAction(
  projectId: string, photoId: string, revision: number, descriptor: UploadDescriptor,
) {
  return managementAction(async (actorId) => {
    schedulePhotoCleanup();
    return authorizeProjectUpload({ actorId, projectId, photoId, revision }, descriptor);
  });
}

export async function finalizeProjectUploadAction(projectId: string, photoId: string, revision: number) {
  return managementAction(async (actorId) => {
    const media = await finalizeProjectUpload({ actorId, projectId, photoId, revision });
    revalidateProjectList();
    schedulePhotoCleanup();
    return media;
  });
}

export async function abandonProjectUploadAction(projectId: string, photoId: string) {
  return managementAction(async (actorId) => {
    await abandonProjectUpload(actorId, projectId, photoId);
    schedulePhotoCleanup(photoId);
    return null;
  });
}

export async function changeProjectPhotosAction(
  projectId: string, photoId: string, revision: number, intent: "up" | "down" | "remove",
) {
  if (intent !== "up" && intent !== "down" && intent !== "remove") {
    return { ok: false, code: "invalid" } as const;
  }
  return managementAction(async (actorId) => {
    const media = await changeProjectPhotos({ actorId, projectId, photoId, revision, intent });
    revalidateProjectList();
    schedulePhotoCleanup(intent === "remove" ? photoId : undefined);
    return media;
  });
}

