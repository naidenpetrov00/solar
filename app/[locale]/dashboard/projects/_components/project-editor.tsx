"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/button";
import { projectPublicationErrors, type ManagedProject, type ProjectContent, type ProjectMedia } from "@/lib/projects/model";
import type { SupportedLocale } from "../../../_lib/routes";
import { useUnsavedChangesGuard } from "../../_components/use-unsaved-changes-guard";
import { saveProjectAction } from "../actions";
import type { SaveProjectResult } from "../action-model";
import type { ProjectLabels } from "./labels";
import { ProjectContentFields } from "./project-content-fields";
import { ProjectMoneyFields } from "./project-money-fields";
import { ProjectPhotos } from "./project-photos";
import { useProjectPhotos } from "./use-project-photos";

const leaveEditor = () => {};

export function ProjectEditor({ project, labels, locale }: {
  project: ManagedProject;
  labels: ProjectLabels["editorCopy"];
  locale: SupportedLocale;
}) {
  const [content, setContent] = useState(project.content);
  const [status, setStatus] = useState(project.status);
  const [media, setMedia] = useState<ProjectMedia>({ photos: project.photos, revision: project.revision });
  const [dirty, setDirty] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const gallery = useProjectPhotos(project.id, media, setMedia, labels);

  const [result, save, saving] = useActionState<SaveProjectResult, FormData>(async (_previous, form) => {
    let next: SaveProjectResult;
    try {
      next = await saveProjectAction(project.id, form);
    } catch {
      next = null;
    }
    if (next?.ok) {
      setStatus(next.data.status);
      setMedia((current) => ({ ...current, revision: next.data.revision }));
      if (next.data.content) {
        setContent(next.data.content);
        setDirty(false);
      }
    }
    setShowFeedback(true);
    return next;
  }, null);

  useUnsavedChangesGuard({
    hasUnsavedChanges: dirty || gallery.busy || gallery.queue.length > 0,
    message: labels.unsaved,
    onDiscard: leaveEditor,
  });

  function changeContent(next: ProjectContent) {
    setContent(next);
    setDirty(true);
    setShowFeedback(false);
  }

  const errors = showFeedback && result && !result.ok ? result.fields ?? {} : {};
  const requirements = projectPublicationErrors(content, media.photos.length);
  const missing = [
    requirements.type && labels.needType,
    (requirements["bg.title"] || requirements["bg.description"]) && labels.needBulgarian,
    (requirements["en.title"] || requirements["en.description"]) && labels.needEnglish,
    requirements.photos && labels.needPhoto,
  ].filter(Boolean);
  const pending = saving || gallery.busy;
  const published = status === "published";

  return (
    <form action={save} className="project-editor" noValidate>
      <input type="hidden" name="revision" value={media.revision} />
      <fieldset disabled={pending}>
        <ProjectContentFields content={content} labels={labels} errors={errors}
          interfaceLocale={locale} onChange={changeContent} />
        <ProjectPhotos projectId={project.id} media={media} gallery={gallery} labels={labels} saving={saving}
          error={errors.photos && !media.photos.length ? labels.needPhoto : undefined} />
        <ProjectMoneyFields content={content} labels={labels} errors={errors} onChange={changeContent} />
        <div className="project-publish">
          <h2>{labels.publication} <span className="project-status" data-status={status}>{labels.status[status]}</span></h2>
          {missing.length > 0 ? (
            <ul id="project-publish-hint">
              {missing.map((item) => item && <li key={item}>{item}</li>)}
            </ul>
          ) : <p id="project-publish-hint" className="project-muted">{published ? labels.publishedDetail : labels.ready}</p>}
          <div className="project-inline-actions">
            <Button type="submit" name="intent" value="save" variant={published ? "primary" : "secondary"}>
              {labels.save}
            </Button>
            {published ? (
              <Button type="submit" name="intent" value="hide" variant="secondary">{labels.hide}</Button>
            ) : (
              <Button type="submit" name="intent" value="publish" aria-describedby="project-publish-hint">
                {labels.publish}
              </Button>
            )}
          </div>
        </div>
      </fieldset>
      <p role="status" className={showFeedback && !result?.ok && !saving ? "project-error" : "project-muted"}>
        {saving ? labels.saving : showFeedback
          ? result?.ok
            ? result.data.content ? labels.saved : labels.hidden
            : labels.errors[result?.code ?? "network"]
          : null}
      </p>
    </form>
  );
}

