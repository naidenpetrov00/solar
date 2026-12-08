"use client";

import { useEffect, useRef, useState } from "react";
import {
  createCatalogClientId, prepareCatalogImage, uploadCatalogFile, type PreparedCatalogFile,
} from "../../catalog/_components/catalog-upload-client";
import type { ProjectMedia } from "@/lib/projects/model";
import {
  abandonProjectUploadAction, authorizeProjectUploadAction, changeProjectPhotosAction, finalizeProjectUploadAction,
} from "../actions";
import type { ProjectLabels } from "./labels";

type Labels = ProjectLabels["editorCopy"];

type QueuedPhoto = {
  id: string;
  file: File;
  prepared?: PreparedCatalogFile;
  uploaded?: boolean;
  progress: number;
  error?: string;
};

export function useProjectPhotos(
  projectId: string,
  media: ProjectMedia,
  onChange: (media: ProjectMedia) => void,
  labels: Labels,
) {
  const running = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [queue, setQueue] = useState<QueuedPhoto[]>([]);
  const [feedback, setFeedback] = useState<{ message: string; error: boolean } | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  function update(id: string, changes: Partial<QueuedPhoto>) {
    setQueue((current) => current.map((item) => item.id === id ? { ...item, ...changes } : item));
  }

  function discard(id: string) {
    setQueue((current) => current.filter((item) => item.id !== id));
  }

  async function run(task: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      await task();
    } catch {
      setFeedback({ message: labels.errors.network, error: true });
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  async function upload(items: QueuedPhoto[], revision: number) {
    let currentRevision = revision;
    for (const item of items) {
      update(item.id, { error: undefined });
      let prepared = item.prepared;
      if (!prepared) {
        try {
          prepared = await prepareCatalogImage(item.file);
          update(item.id, { prepared });
        } catch {
          update(item.id, { error: labels.photoFormatError });
          continue;
        }
      }

      const activeUpload = new AbortController();
      controller.current = activeUpload;
      try {
        if (!item.uploaded) {
          const authorization = await authorizeProjectUploadAction(projectId, item.id, currentRevision, {
            originalFilename: item.file.name,
            uploadFilename: prepared.upload.name,
            mimeType: prepared.upload.type,
            byteSize: prepared.upload.size,
          });
          if (!authorization.ok) {
            update(item.id, { error: labels.errors[authorization.code] });
            continue;
          }
          if (activeUpload.signal.aborted) return;
          await uploadCatalogFile(authorization.data, prepared.upload, activeUpload.signal, (progress) => {
            update(item.id, { progress });
          });
          update(item.id, { uploaded: true });
        }
        if (activeUpload.signal.aborted) return;
        const result = await finalizeProjectUploadAction(projectId, item.id, currentRevision);
        if (!result.ok) {
          update(item.id, { error: labels.errors[result.code] });
          continue;
        }
        currentRevision = result.data.revision;
        onChange(result.data);
        discard(item.id);
        setFeedback({ message: labels.photoAdded, error: false });
      } catch {
        update(item.id, { error: labels.errors.network });
      } finally {
        controller.current = null;
      }
    }
  }

  function add(files: File[]) {
    const items = files.map((file) => ({ id: createCatalogClientId(), file, progress: 0 }));
    return run(async () => {
      setQueue((current) => [...current, ...items]);
      await upload(items, media.revision);
    });
  }

  function retry(item: QueuedPhoto) {
    return run(() => upload([item], media.revision));
  }

  function removeQueued(item: QueuedPhoto) {
    return run(async () => {
      if (item.prepared) {
        const result = await abandonProjectUploadAction(projectId, item.id);
        if (!result.ok) {
          setFeedback({ message: labels.errors[result.code], error: true });
          return;
        }
      }
      discard(item.id);
    });
  }

  function change(photoId: string, intent: "up" | "down" | "remove") {
    return run(async () => {
      const result = await changeProjectPhotosAction(projectId, photoId, media.revision, intent);
      if (result.ok) {
        onChange(result.data);
        setFeedback({ message: intent === "remove" ? labels.photoRemoved : labels.photoMoved, error: false });
      } else {
        setFeedback({ message: labels.errors[result.code], error: true });
      }
    });
  }

  return { busy, queue, feedback, add, retry, removeQueued, change };
}

