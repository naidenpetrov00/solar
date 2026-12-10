"use client";

import Image from "next/image";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/button";
import { projectPhotoLimit, type ProjectMedia } from "@/lib/projects/model";
import type { useProjectPhotos } from "./use-project-photos";
import type { ProjectLabels } from "./labels";

type Props = {
  projectId: string;
  media: ProjectMedia;
  gallery: ReturnType<typeof useProjectPhotos>;
  labels: ProjectLabels["editorCopy"];
  error?: string;
  saving: boolean;
};

export function ProjectPhotos({ projectId, media, gallery, labels, error, saving }: Props) {
  const uploadId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [limitExceeded, setLimitExceeded] = useState(false);
  const disabled = gallery.busy || saving;
  const slots = Math.max(0, projectPhotoLimit - media.photos.length - gallery.queue.length);

  return (
    <section className="project-section" aria-labelledby="project-photos-title">
      <h2 id="project-photos-title">{labels.photos}</h2>
      <p className="project-muted" id={`${uploadId}-help`}>{labels.photoHelp}</p>
      <div className="project-upload">
        <Button type="button" variant="secondary" disabled={disabled || slots === 0}
          aria-describedby={`${uploadId}-help`} onClick={() => fileInput.current?.click()}>
          {labels.addPhotos}
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          multiple
          hidden
          aria-label={labels.addPhotos}
          disabled={disabled || slots === 0}
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            setLimitExceeded(files.length > slots);
            if (files.length && files.length <= slots) void gallery.add(files);
          }}
        />
        {limitExceeded && <p className="project-error" role="status">{labels.errors.photoLimit}</p>}
      </div>
      {error && <p className="project-error">{error}</p>}
      <p role="status" className={gallery.feedback?.error ? "project-error" : "project-muted"}>
        {gallery.feedback?.message}
      </p>
      {gallery.queue.length > 0 && (
        <ul className="project-photo-list">
          {gallery.queue.map((item) => (
            <li key={item.id}>
              <div>
                <span className="project-filename">{item.file.name}</span>
                {item.error ? <p className="project-error" role="status">{item.error}</p> : (
                  <progress aria-label={labels.uploadProgress} value={item.progress} max={100} />
                )}
              </div>
              {item.error && <div className="project-inline-actions">
                <Button type="button" variant="secondary" disabled={disabled} onClick={() => void gallery.retry(item)}>
                  {labels.retry}
                </Button>
                <Button type="button" variant="informational" disabled={disabled} onClick={() => void gallery.removeQueued(item)}>
                  {labels.dismiss}
                </Button>
              </div>}
            </li>
          ))}
        </ul>
      )}
      <ol className="project-photo-list">
        {media.photos.map((photo, index) => (
          <li key={photo.id}>
            <div className="project-photo-label">
              <Image
                src={`/api/dashboard/projects/${projectId}/photos/${photo.id}`}
                alt=""
                unoptimized
                width={88}
                height={62}
              />
              <div>
                <span className="project-filename">{photo.filename}</span>
                {index === 0 && <p className="project-muted">{labels.cover}</p>}
              </div>
            </div>
            <div className="project-inline-actions" role="group" aria-label={photo.filename}>
              <Button type="button" size="compact" variant="secondary" disabled={disabled || index === 0}
                onClick={() => void gallery.change(photo.id, "up")}>{labels.moveUp}</Button>
              <Button type="button" size="compact" variant="secondary" disabled={disabled || index === media.photos.length - 1}
                onClick={() => void gallery.change(photo.id, "down")}>{labels.moveDown}</Button>
              <Button type="button" size="compact" variant="informational" tone="danger" disabled={disabled}
                onClick={() => {
                  if (window.confirm(labels.removeConfirm)) void gallery.change(photo.id, "remove");
                }}>{labels.remove}</Button>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

