"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/button";

type GalleryPhoto = { src: string; alt: string };
type GalleryLabels = { previous: string; next: string; unavailable: string };

function ProjectPhoto({ photo, unavailable }: { photo: GalleryPhoto; unavailable: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) return <p className="public-project-photo-error" role="status">{unavailable}</p>;

  return (
    // The browser negotiates the width directly with the publication-checked route.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={photo.src} alt={photo.alt} loading="lazy"
      decoding="async" draggable={false} onError={() => setFailed(true)} />
  );
}

function Arrow({ direction }: { direction: "previous" | "next" }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d={direction === "previous" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}
        fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ProjectGallery({ photos, labels, titleId }: {
  photos: GalleryPhoto[];
  labels: GalleryLabels;
  titleId: string;
}) {
  const [active, setActive] = useState(0);
  const gesture = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const index = Math.min(active, photos.length - 1);
  const photo = photos[index];
  if (!photo) return null;

  const interactive = photos.length > 1;
  const move = (offset: number) => setActive((current) =>
    Math.min(photos.length - 1, Math.max(0, current + offset)),
  );

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      move(event.key === "ArrowLeft" ? -1 : 1);
    }
  }

  return (
    <div className="public-project-gallery" role={interactive ? "group" : undefined}
      aria-labelledby={interactive ? titleId : undefined} onKeyDown={interactive ? navigate : undefined}>
      <div className="public-project-frame" data-swipe={interactive || undefined}
        onPointerDown={(event) => {
          if (interactive && event.isPrimary && event.pointerType !== "mouse") {
            gesture.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
          }
        }}
        onPointerUp={(event) => {
          const start = gesture.current;
          if (!start || start.pointerId !== event.pointerId) return;
          gesture.current = null;
          const horizontal = event.clientX - start.x;
          const vertical = event.clientY - start.y;
          if (Math.abs(horizontal) >= 48 && Math.abs(horizontal) > Math.abs(vertical)) {
            move(horizontal < 0 ? 1 : -1);
          }
        }}
        onPointerCancel={() => { gesture.current = null; }}>
        <ProjectPhoto key={photo.src} photo={photo} unavailable={labels.unavailable} />
      </div>
      {interactive && (
        <div className="public-project-gallery-controls">
          <p aria-live="polite" aria-atomic="true">{photo.alt}</p>
          <div className="public-project-gallery-buttons">
            <Button type="button" variant="secondary" size="icon" aria-label={labels.previous}
              aria-disabled={index === 0} onClick={() => move(-1)}>
              <Arrow direction="previous" />
            </Button>
            <Button type="button" variant="secondary" size="icon" aria-label={labels.next}
              aria-disabled={index === photos.length - 1} onClick={() => move(1)}>
              <Arrow direction="next" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

