"use client";

import Image from "next/image";
import { useState } from "react";
import { createPortal } from "react-dom";

type AdminHoverImageProps = {
  src: string;
  alt: string;
  width: number;
  height: number;
  className?: string;
  sizes?: string;
};

export function AdminHoverImage({ src, alt, width, height, className, sizes }: AdminHoverImageProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <span
        className={`admin-hover-image${className ? ` ${className}` : ""}`}
        role="img"
        tabIndex={0}
        aria-label={alt}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      >
        <Image src={src} alt="" width={width} height={height} sizes={sizes} unoptimized />
      </span>
      {open && typeof document !== "undefined"
        ? createPortal(
            <span className="admin-hover-image-lightbox" aria-hidden="true">
              <Image src={src} alt="" width={width} height={height} unoptimized className="admin-hover-image-full" />
            </span>,
            document.body,
          )
        : null}
    </>
  );
}
