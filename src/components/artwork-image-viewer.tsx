"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { StorageThumbnail, thumbnailUrl } from "@/components/storage-thumbnail";
import type { MediaAsset } from "@/lib/catalog";
import { useLocale } from "@/components/locale-provider";
import { track } from "@/lib/analytics";

type LoupeState = {
  x: number;
  y: number;
  size: number;
  backgroundWidth: number;
  backgroundHeight: number;
  backgroundX: number;
  backgroundY: number;
};

const LOUPE_ZOOM = 2.6;

export function ArtworkImageViewer({ images, artworkSlug }: { images: MediaAsset[]; artworkSlug?: string }) {
  const { t } = useLocale();
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loupe, setLoupe] = useState<LoupeState | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const image = images[activeIndex] ?? images[0];
  const hasMultipleImages = images.length > 1;

  const showPrevious = useCallback(() => {
    setLoupe(null);
    setActiveIndex((index) => (index - 1 + images.length) % images.length);
  }, [images.length]);

  const showNext = useCallback(() => {
    setLoupe(null);
    setActiveIndex((index) => (index + 1) % images.length);
  }, [images.length]);

  const closeModal = useCallback(() => {
    setIsOpen(false);
    setLoupe(null);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    closeButtonRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeModal();
      if (event.key === "ArrowLeft" && hasMultipleImages) showPrevious();
      if (event.key === "ArrowRight" && hasMultipleImages) showNext();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, hasMultipleImages, showNext, showPrevious, closeModal]);

  function updateLoupe(event: React.PointerEvent<HTMLImageElement>) {
    if (event.pointerType === "touch") {
      setLoupe(null);
      return;
    }
    const element = event.currentTarget;
    const rect = element.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (rect.width <= 0 || rect.height <= 0 || x < 0 || y < 0 || x > rect.width || y > rect.height) {
      setLoupe(null);
      return;
    }
    const shortestSide = Math.min(rect.width, rect.height);
    const size = Math.max(1, Math.min(220, Math.max(96, shortestSide * 0.42), shortestSide));
    const half = size / 2;
    const centerX = Math.min(Math.max(event.clientX, rect.left + half), rect.right - half);
    const centerY = Math.min(Math.max(event.clientY, rect.top + half), rect.bottom - half);
    const backgroundWidth = rect.width * LOUPE_ZOOM;
    const backgroundHeight = rect.height * LOUPE_ZOOM;
    const maxBackgroundX = Math.max(0, backgroundWidth - size);
    const maxBackgroundY = Math.max(0, backgroundHeight - size);
    const backgroundX = Math.min(Math.max(x * LOUPE_ZOOM - half, 0), maxBackgroundX);
    const backgroundY = Math.min(Math.max(y * LOUPE_ZOOM - half, 0), maxBackgroundY);
    setLoupe({ x: centerX - half, y: centerY - half, size, backgroundWidth, backgroundHeight, backgroundX, backgroundY });
  }

  if (!image) return null;

  return (
    <div className="artwork-viewer">
      <button className="artwork-image-trigger" type="button" onClick={() => { track("artwork_zoom", artworkSlug ? { artwork_slug: artworkSlug } : {}); setLoupe(null); setIsOpen(true); }} aria-label={t("zoomArtwork")}>
        <StorageThumbnail
          src={image.src}
          alt={image.alt}
          sizes="(max-width: 1100px) 100vw, 60vw"
          loading="eager"
          fetchPriority="high"
        />
        <span className="zoom-hint" aria-hidden="true">
          <svg viewBox="0 0 24 24" focusable="false"><circle cx="10.5" cy="10.5" r="5.5" /><path d="m15 15 5 5" /></svg>
          <span>{t("zoom")}</span>
        </span>
      </button>
      {hasMultipleImages ? <div className="artwork-image-controls" aria-label={t("artworkImages")}>
        <button type="button" data-analytics="artwork_image_previous" onClick={showPrevious} aria-label={t("previousImage")}>‹</button>
        <span>{activeIndex + 1} / {images.length}</span>
        <button type="button" data-analytics="artwork_image_next" onClick={showNext} aria-label={t("nextImage")}>›</button>
      </div> : null}

      {isOpen && typeof document !== "undefined" ? createPortal(
        <div className="image-modal" role="dialog" aria-modal="true" aria-label={t("zoomedArtwork")} onClick={closeModal}>
          <button ref={closeButtonRef} className="image-modal-close" type="button" onClick={closeModal} aria-label={t("closeZoom")}>×</button>
          {hasMultipleImages ? <>
            <button className="image-modal-nav image-modal-prev" type="button" data-analytics="artwork_zoom_previous" onClick={(event) => { event.stopPropagation(); showPrevious(); }} aria-label={t("previousImage")}>‹</button>
            <span className="image-modal-counter" aria-live="polite">{activeIndex + 1} / {images.length}</span>
            <button className="image-modal-nav image-modal-next" type="button" data-analytics="artwork_zoom_next" onClick={(event) => { event.stopPropagation(); showNext(); }} aria-label={t("nextImage")}>›</button>
          </> : null}
          <StorageThumbnail
            className={`image-modal-content${loupe ? " is-loupe-active" : ""}`}
            layout="intrinsic"
            src={image.src}
            alt={image.alt}
            sizes="96vw"
            loading="eager"
            onClick={(event) => event.stopPropagation()}
            onPointerEnter={updateLoupe}
            onPointerMove={updateLoupe}
            onPointerLeave={() => setLoupe(null)}
          />
          {loupe ? (
            <div
              className="artwork-loupe"
              aria-hidden="true"
              style={{
                left: loupe.x,
                top: loupe.y,
                width: loupe.size,
                height: loupe.size,
                backgroundImage: `url("${thumbnailUrl(image.src, 1600)}")`,
                backgroundSize: `${loupe.backgroundWidth}px ${loupe.backgroundHeight}px`,
                backgroundPosition: `-${loupe.backgroundX}px -${loupe.backgroundY}px`,
              }}
            />
          ) : null}
        </div>,
        document.body,
      ) : null}
    </div>
  );
}
