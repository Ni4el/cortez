"use client";

import Image from "next/image";
import { ZoomIn } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocale } from "@/components/locale-provider";

type OrderImageProps = {
  src: string;
  width: number;
  height: number;
  label: string;
  priority?: boolean;
  fullHeight?: boolean;
  zoomable?: boolean;
};

export function OrderImage({ src, width, height, label, priority = false, fullHeight = false, zoomable = false }: OrderImageProps) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const className = `order-section-media${fullHeight ? " is-full-height" : ""}${zoomable ? " is-zoomable" : ""}`;
  const frameStyle = { maxWidth: `${Math.round((width / height) * 600)}px` };
  const media = (
    <span className="order-media-frame" style={frameStyle}>
      <Image src={src} alt="" width={width} height={height} sizes="(max-width: 800px) 100vw, 42vw" priority={priority} unoptimized />
      {zoomable ? <span className="order-media-zoom" aria-hidden="true"><span className="order-media-zoom-icon"><ZoomIn size={20} strokeWidth={1.8} /></span></span> : null}
    </span>
  );

  if (!zoomable) return <figure className={className}>{media}</figure>;

  return (
    <>
      <button className={className} type="button" onClick={() => setOpen(true)} aria-label={`${t("zoom")}: ${label}`}>
        {media}
      </button>
      {open ? (
        <div className="image-modal" role="dialog" aria-modal="true" aria-label={label} onClick={() => setOpen(false)}>
          <button ref={closeButtonRef} className="image-modal-close" type="button" onClick={() => setOpen(false)} aria-label={t("closeZoom")}>×</button>
          <Image className="image-modal-content" src={src} alt="" width={width} height={height} sizes="96vw" onClick={(event) => event.stopPropagation()} unoptimized />
        </div>
      ) : null}
    </>
  );
}
