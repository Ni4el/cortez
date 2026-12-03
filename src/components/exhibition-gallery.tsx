"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { MediaAsset } from "@/lib/catalog";
import { useLocale } from "@/components/locale-provider";

export function ExhibitionGallery({ images }: { images: MediaAsset[] }) {
  const { t } = useLocale();
  const [active, setActive] = useState<number | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const current = active === null ? null : images[active] ?? images[0];

  useEffect(() => {
    if (active === null) return;
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActive(null);
      if (event.key === "ArrowLeft") setActive((index) => index === null ? index : (index - 1 + images.length) % images.length);
      if (event.key === "ArrowRight") setActive((index) => index === null ? index : (index + 1) % images.length);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [active, images.length]);

  if (!images.length) return null;

  return <>
    <div className="exhibition-gallery" aria-label={t("exhibitionImages")}>
      {images.map((image, index) => <button
        className="exhibition-thumb"
        type="button"
        key={image.src}
        onClick={() => setActive(index)}
        aria-label={`${t("zoomExhibitionImage")} ${index + 1}`}
      >
        <Image src={image.src} alt={image.alt} width={image.width} height={image.height} unoptimized />
      </button>)}
    </div>
    {current && active !== null ? <div className="image-modal" role="dialog" aria-modal="true" aria-label={t("exhibitionImages")} onClick={() => setActive(null)}>
      <button ref={closeButtonRef} className="image-modal-close" type="button" onClick={() => setActive(null)} aria-label={t("closeZoom")}>×</button>
      {images.length > 1 ? <>
        <button className="image-modal-nav image-modal-prev" type="button" onClick={(event) => { event.stopPropagation(); setActive((index) => index === null ? index : (index - 1 + images.length) % images.length); }} aria-label={t("previousImage")}>‹</button>
        <span className="image-modal-counter" aria-live="polite">{active + 1} / {images.length}</span>
        <button className="image-modal-nav image-modal-next" type="button" onClick={(event) => { event.stopPropagation(); setActive((index) => index === null ? index : (index + 1) % images.length); }} aria-label={t("nextImage")}>›</button>
      </> : null}
      <Image className="image-modal-content" src={current.src} alt={current.alt} width={current.width} height={current.height} sizes="96vw" onClick={(event) => event.stopPropagation()} unoptimized />
    </div> : null}
  </>;
}
