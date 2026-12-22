const thumbnailWidths = [256, 384, 512, 750, 1080] as const;

export function thumbnailUrl(src: string, width: number) {
  return `/api/storage-image?url=${encodeURIComponent(src)}&w=${width}`;
}

export function StorageThumbnail({ src, alt, sizes, loading }: { src: string; alt: string; sizes: string; loading?: "eager" | "lazy" }) {
  const srcSet = thumbnailWidths.map((width) => `${thumbnailUrl(src, width)} ${width}w`).join(", ");
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the custom /api/storage-image endpoint serves resized Cloudflare Images variants with a responsive srcSet.
    <img
      className="storage-thumbnail"
      src={thumbnailUrl(src, 750)}
      srcSet={srcSet}
      sizes={sizes}
      alt={alt}
      loading={loading}
      decoding="async"
    />
  );
}
