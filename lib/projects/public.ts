import "server-only";

import { and, asc, desc, eq, inArray, or } from "drizzle-orm";
import { db } from "@/db";
import { solarProject, solarProjectPhoto, solarProjectTranslation } from "@/db/schema";
import type { SupportedLocale } from "@/app/[locale]/_lib/routes";
import { hasProjectTranslation, type ProjectText, type ProjectType } from "./model";

export type ProjectDestination = "projects" | "home" | "for-home" | "for-business";
type Photo = { id: string; width: number; height: number };
type Money = { currency: "EUR"; costCents: string | null } & (
  | { kind: "bills"; comparison: { beforeCents: string; afterCents: string } | null }
  | { kind: "revenue"; revenue: { cents: string; from: string; to: string } | null }
);

export type PublicProject = ProjectText & {
  id: string;
  type: ProjectType;
  locality: string | null;
  textLocale: SupportedLocale;
  photos: Photo[];
  money: Money;
};

export async function listPublishedProjects(locale: SupportedLocale, destination: ProjectDestination) {
  const destinationFilter = {
    projects: undefined,
    home: eq(solarProject.featured, true),
    "for-home": eq(solarProject.type, "home"),
    "for-business": inArray(solarProject.type, ["business", "investor_park"]),
  }[destination];

  const rows = await db.select({
    project: solarProject,
    text: { locale: solarProjectTranslation.locale, title: solarProjectTranslation.title, description: solarProjectTranslation.description },
    photo: { id: solarProjectPhoto.id, width: solarProjectPhoto.width, height: solarProjectPhoto.height },
  }).from(solarProject)
    .innerJoin(solarProjectTranslation, and(
      eq(solarProjectTranslation.projectId, solarProject.id),
      or(eq(solarProjectTranslation.locale, locale), eq(solarProjectTranslation.locale, "en")),
    ))
    .innerJoin(solarProjectPhoto, and(
      eq(solarProjectPhoto.projectId, solarProject.id),
      eq(solarProjectPhoto.state, "ready"),
    ))
    .where(and(eq(solarProject.status, "published"), destinationFilter))
    .orderBy(desc(solarProject.publishedAt), desc(solarProject.id), asc(solarProjectPhoto.position), asc(solarProjectPhoto.id));

  const projects = new Map<string, PublicProject>();
  for (const { project, text, photo } of rows) {
    if (!project.type || !hasProjectTranslation(text) || photo.width === null || photo.height === null) continue;
    const entry = projects.get(project.id) ?? {
      id: project.id,
      type: project.type,
      locality: project.locality,
      title: text.title,
      description: text.description,
      textLocale: text.locale,
      photos: [],
      money: projectMoney(project),
    };
    if (text.locale === locale) {
      entry.title = text.title;
      entry.description = text.description;
      entry.textLocale = locale;
    }
    if (!entry.photos.some((existing) => existing.id === photo.id)) {
      entry.photos.push({ id: photo.id, width: photo.width, height: photo.height });
    }
    projects.set(project.id, entry);
  }
  return [...projects.values()];
}

function projectMoney(project: typeof solarProject.$inferSelect): Money {
  const base = { currency: "EUR" as const, costCents: project.costCents?.toString() ?? null };
  if (project.type === "investor_park") {
    return {
      ...base,
      kind: "revenue",
      revenue: project.revenueCents !== null && project.revenueFrom && project.revenueTo
        ? { cents: project.revenueCents.toString(), from: project.revenueFrom, to: project.revenueTo }
        : null,
    };
  }
  return {
    ...base,
    kind: "bills",
    comparison: project.comparableBills && project.billBeforeCents !== null && project.billAfterCents !== null
      ? { beforeCents: project.billBeforeCents.toString(), afterCents: project.billAfterCents.toString() }
      : null,
  };
}

