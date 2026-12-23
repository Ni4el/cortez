import type { ImgHTMLAttributes } from "react";

const thumbnailWidths = [320, 480, 960, 1600] as const;

export function thumbnailUrl(src: string, width: number) {
  if (!/^https?:\/\//i.test(src)) return src;
  return `/api/storage-image?url=${encodeURIComponent(src)}&w=${width}`;
}

type StorageThumbnailProps = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "alt" | "sizes" | "srcSet" | "loading"> & {
  src: string;
  alt: string;
  sizes: string;
  loading?: "eager" | "lazy";
  layout?: "fill" | "intrinsic";
};

export function StorageThumbnail({
  src,
  alt,
  sizes,
  loading = "lazy",
  layout = "fill",
  className,
  ...rest
}: StorageThumbnailProps) {
  const isRemote = /^https?:\/\//i.test(src);
  const srcSet = isRemote ? thumbnailWidths.map((width) => `${thumbnailUrl(src, width)} ${width}w`).join(", ") : undefined;
  const resolvedSrc = isRemote ? thumbnailUrl(src, 960) : src;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- /api/storage-image serves resized Cloudflare Images variants with a responsive srcSet.
    <img
      {...rest}
      className={layout === "fill" ? `storage-thumbnail${className ? ` ${className}` : ""}` : className}
      src={resolvedSrc}
      srcSet={srcSet}
      sizes={isRemote ? sizes : undefined}
      alt={alt}
      loading={loading}
      decoding="async"
    />
  );
}
