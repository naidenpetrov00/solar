import "server-only";

import { and, desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { solarProject, solarProjectTranslation } from "@/db/schema";
import { euroCentsToInput } from "@/lib/maintenance/validation";
import { projectLocales, projectPublicationErrors, projectTranslations, type ManagedProject } from "./model";
import { advanceProjectRevision, assertProjectActor, lockProject, readyProjectPhotos } from "./repository";
import { assertProjectId, ProjectError, validateProjectForm } from "./validation";

export async function listManagedProjects(actorId: string, locale: (typeof projectLocales)[number]) {
  await assertProjectActor(db, actorId, "projects:view");
  const english = alias(solarProjectTranslation, "english_translation");
  const bulgarian = alias(solarProjectTranslation, "bulgarian_translation");
  return db.select({
    id: solarProject.id,
    status: solarProject.status,
    type: solarProject.type,
    featured: solarProject.featured,
    title: solarProjectTranslation.title,
    englishTitle: english.title,
    bulgarianTitle: bulgarian.title,
  }).from(solarProject).leftJoin(solarProjectTranslation, and(
    eq(solarProjectTranslation.projectId, solarProject.id),
    eq(solarProjectTranslation.locale, locale),
  )).leftJoin(english, and(
    eq(english.projectId, solarProject.id), eq(english.locale, "en"),
  )).leftJoin(bulgarian, and(
    eq(bulgarian.projectId, solarProject.id), eq(bulgarian.locale, "bg"),
  )).orderBy(desc(solarProject.updatedAt), desc(solarProject.id)).then((rows) =>
    rows.map((row) => ({
      ...row,
      title: [row.title, row.englishTitle, row.bulgarianTitle]
        .find((title) => title?.trim()) ?? null,
    })),
  );
}

export async function getManagedProject(actorId: string, id: string): Promise<ManagedProject> {
  assertProjectId(id);
  return db.transaction(async (transaction) => {
    await assertProjectActor(transaction, actorId, "projects:view");
    const [row] = await transaction.select().from(solarProject)
      .where(eq(solarProject.id, id)).for("share");
    if (!row) throw new ProjectError("missing");
    const translations = await transaction.select().from(solarProjectTranslation)
      .where(eq(solarProjectTranslation.projectId, id));
    const photos = await readyProjectPhotos(transaction, id);
    const content = {
      type: row.type ?? "",
      locality: row.locality ?? "",
      featured: row.featured,
      translations: projectTranslations((locale) => {
        const translation = translations.find((item) => item.locale === locale);
        return { title: translation?.title ?? "", description: translation?.description ?? "" };
      }),
      cost: euroCentsToInput(row.costCents?.toString() ?? null),
      billBefore: euroCentsToInput(row.billBeforeCents?.toString() ?? null),
      billAfter: euroCentsToInput(row.billAfterCents?.toString() ?? null),
      comparableBills: row.comparableBills,
      revenue: euroCentsToInput(row.revenueCents?.toString() ?? null),
      revenueFrom: row.revenueFrom ?? "",
      revenueTo: row.revenueTo ?? "",
    } satisfies ManagedProject["content"];
    return { id, status: row.status, revision: row.revision, photos, content };
  });
}

export async function createProjectDraft(actorId: string) {
  return db.transaction(async (transaction) => {
    await assertProjectActor(transaction, actorId, "projects:manage", true);
    const [project] = await transaction.insert(solarProject).values({}).returning({ id: solarProject.id });
    return project.id;
  });
}

export async function saveProject(actorId: string, id: string, revision: number, form: FormData) {
  const intent = form.get("intent");
  if (intent !== "save" && intent !== "publish" && intent !== "hide") throw new ProjectError("invalid");

  return db.transaction(async (transaction) => {
    await assertProjectActor(transaction, actorId, "projects:manage", true);
    const project = await lockProject(transaction, id, revision);
    if (intent === "hide") {
      if (project.status !== "published") throw new ProjectError("invalid");
      const revision = await advanceProjectRevision(transaction, project, { status: "hidden" });
      return { status: "hidden" as const, revision };
    }

    const { content, values } = validateProjectForm(form);
    const status = intent === "publish" ? "published" : project.status;
    if (status === "published") {
      const photos = await readyProjectPhotos(transaction, id);
      const errors = projectPublicationErrors(content, photos.length);
      if (Object.keys(errors).length) throw new ProjectError("invalid", errors);
    }

    const updatedRevision = await advanceProjectRevision(transaction, project, {
      ...values,
      status,
      publishedAt: intent === "publish" && project.status !== "published" ? new Date() : project.publishedAt,
    });
    await transaction.delete(solarProjectTranslation).where(eq(solarProjectTranslation.projectId, id));
    const translations = projectLocales.flatMap((locale) => {
      const text = content.translations[locale];
      return text.title || text.description ? [{ projectId: id, locale, ...text }] : [];
    });
    if (translations.length) await transaction.insert(solarProjectTranslation).values(translations);
    return { content, status, revision: updatedRevision };
  });
}

