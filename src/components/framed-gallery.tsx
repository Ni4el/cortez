"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useLocale } from "@/components/locale-provider";
import { StorageThumbnail } from "@/components/storage-thumbnail";
import { formatPrice, getArtworkPrice, type Artwork } from "@/lib/catalog";
import { getArtworkDimensionsCm } from "@/lib/dimension-catalogs";
import { localizedPath } from "@/lib/locale-routing";

function aspectRatioFor(artwork: Artwork) {
  const dimensions = getArtworkDimensionsCm(artwork);
  if (dimensions) return dimensions.widthCm / dimensions.heightCm;
  const thumbnail = artwork.thumbnail;
  if (thumbnail && thumbnail.width > 0 && thumbnail.height > 0) return thumbnail.width / thumbnail.height;
  return 4 / 5;
}

export function FramedGallery({ artworks }: { artworks: Artwork[] }) {
  const { t, language, currency, currencies } = useLocale();
  const currencyFormat = currencies.find((item) => item.code === currency);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("artwork_scroll_restoration");
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!data || typeof data.url !== "string") return;
      if (data.url.split(/[?#]/)[0] !== window.location.pathname) return;
      if (Date.now() - (Number(data.timestamp) || 0) > 30 * 60 * 1000) {
        sessionStorage.removeItem("artwork_scroll_restoration");
        return;
      }
      if (typeof data.scrollY !== "number") return;
      const restore = () => window.scrollTo({ top: data.scrollY, behavior: "instant" });
      const firstTimer = window.setTimeout(restore, 60);
      const finalTimer = window.setTimeout(() => {
        restore();
        try { sessionStorage.removeItem("artwork_scroll_restoration"); } catch {}
      }, 260);
      return () => {
        window.clearTimeout(firstTimer);
        window.clearTimeout(finalTimer);
      };
    } catch {
      return;
    }
  }, []);

  function valueLabel(artwork: Artwork) {
    if (artwork.availability === "sold" || artwork.availability === "gifted") {
      return { text: t(artwork.availability), isStatus: true };
    }
    const price = getArtworkPrice(artwork, currency);
    if (typeof price === "number" && currencyFormat) {
      return { text: formatPrice(price, currency, currencyFormat), isStatus: false };
    }
    if (artwork.availability !== "available") {
      return { text: t(artwork.availability), isStatus: true };
    }
    return null;
  }

  return (
    <div className="dziela-v2-wall framed-wall">
      {artworks.map((artwork, index) => {
        const label = valueLabel(artwork);
        return (
          <Link
            key={artwork.id}
            href={localizedPath(`/dziela/${artwork.slug}`, language.code)}
            id={`artwork-${artwork.slug}`}
            className="dziela-v2-wall-item"
            onClick={() => {
              try {
                sessionStorage.setItem(
                  "artwork_scroll_restoration",
                  JSON.stringify({
                    url: window.location.pathname + window.location.search,
                    scrollY: window.scrollY,
                    artworkId: `artwork-${artwork.slug}`,
                    timestamp: Date.now(),
                  }),
                );
              } catch {}
            }}
            aria-label={artwork.size ? `${artwork.title}, ${artwork.size}` : artwork.title}
          >
            <span className="dziela-v2-wall-frame">
              <span className="dziela-v2-wall-image" style={{ aspectRatio: String(aspectRatioFor(artwork)) }}>
                {artwork.thumbnail ? (
                  <StorageThumbnail
                    src={artwork.thumbnail.src}
                    alt={artwork.thumbnail.alt}
                    sizes="(max-width: 640px) 100vw, (max-width: 1000px) 45vw, 30vw"
                    loading={index < 4 ? "eager" : "lazy"}
                  />
                ) : null}
              </span>
            </span>
            <span className="dziela-v2-wall-copy">
              <span className="dziela-v2-wall-title-row">
                <span className="dziela-v2-wall-title">{artwork.title}</span>
                {label ? <span className={`dziela-v2-wall-price${label.isStatus ? " is-status" : ""}`}>{label.text}</span> : null}
              </span>
              <span className="dziela-v2-wall-size">{artwork.size}</span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}
