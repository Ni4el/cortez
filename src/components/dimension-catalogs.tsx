"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Frame, LayoutGrid } from "lucide-react";
import { LandingBackButton } from "@/components/landing-back-button";
import { useLocale } from "@/components/locale-provider";
import { formatPrice, type Artwork } from "@/lib/catalog";
import { markCatalogEntry, track } from "@/lib/analytics";
import { localizedPath } from "@/lib/locale-routing";
import {
  packDimensionLayout,
  type DimensionArtwork,
  type DimensionCatalog,
  type DimensionCatalogView,
} from "@/lib/dimension-catalogs";

type DimensionCatalogsProps = {
  catalogs: DimensionCatalog[];
  activeSlug: string | null;
  initialView: DimensionCatalogView;
};

const fallbackContainerWidth = 1180;

export function DimensionCatalogs({ catalogs, activeSlug, initialView }: DimensionCatalogsProps) {
  const router = useRouter();
  const { t, language, currency, currencies } = useLocale();
  const [openingSlug, setOpeningSlug] = useState<string | null>(null);
  const [view, setView] = useState<DimensionCatalogView>(initialView);
  const navigationTimer = useRef<number | null>(null);
  const activeCatalog = catalogs.find((catalog) => catalog.slug === activeSlug) ?? null;
  const activeCatalogSlug = activeCatalog?.slug ?? null;
  const currencyFormat = currencies.find((item) => item.code === currency);

  useEffect(() => {
    if (!activeCatalogSlug) return;
    markCatalogEntry();
    track("catalog_view", { sort: "default", active_filter_count: 0 });
  }, [activeCatalogSlug]);

  function getValueLabel(artwork: Artwork): { text: string; isStatus: boolean } | null {
    if (artwork.availability === "sold" || artwork.availability === "gifted") {
      return { text: t(artwork.availability), isStatus: true };
    }
    if (typeof artwork.price === "number" && currencyFormat) {
      return { text: formatPrice(artwork.price, currency, currencyFormat), isStatus: false };
    }
    if (artwork.availability !== "available") {
      return { text: t(artwork.availability), isStatus: true };
    }
    return null;
  }

  useEffect(() => {
    return () => {
      if (navigationTimer.current) window.clearTimeout(navigationTimer.current);
    };
  }, []);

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
        try {
          sessionStorage.removeItem("artwork_scroll_restoration");
        } catch {}
      }, 260);
      return () => {
        window.clearTimeout(firstTimer);
        window.clearTimeout(finalTimer);
      };
    } catch {
      return;
    }
  }, []);

  function openArtwork(event: React.MouseEvent<HTMLAnchorElement>, artwork: Artwork) {
    if (openingSlug) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    event.preventDefault();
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

    const href = localizedPath(`/dziela/${artwork.slug}`, language.code);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      router.push(href);
      return;
    }

    setOpeningSlug(artwork.slug);
    navigationTimer.current = window.setTimeout(() => router.push(href), 380);
  }

  useEffect(() => {
    // The server URL is the source of truth after a soft navigation, e.g. browser back.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setView(initialView);
  }, [initialView]);

  function changeView(nextView: DimensionCatalogView) {
    setView(nextView);
    const url = new URL(window.location.href);
    if (nextView === "wall") url.searchParams.set("widok", "wall");
    else url.searchParams.delete("widok");
    router.replace(`${url.pathname}${url.search}`, { scroll: false });
  }

  if (!activeCatalog) {
    return <CatalogPicker catalogs={catalogs} view={view} />;
  }

  const backParams = new URLSearchParams();
  if (view === "wall") backParams.set("widok", "wall");
  const backHref = localizedPath(backParams.size ? `/katalogi?${backParams.toString()}` : "/katalogi", language.code);

  function backToCatalogList(event: React.MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    let openedFromList = false;
    try {
      const raw = sessionStorage.getItem("catalog_list_origin");
      if (raw) {
        const data = JSON.parse(raw);
        openedFromList = Boolean(data && Date.now() - (Number(data.timestamp) || 0) < 30 * 60 * 1000);
        sessionStorage.removeItem("catalog_list_origin");
      }
    } catch {}
    if (openedFromList) router.back();
    else router.push(backHref, { scroll: false });
  }

  return (
    <>
      <div className="about-header">
        <a href={backHref} onClick={backToCatalogList} className="back-arrow" aria-label={t("backToCatalogs")} title={t("backToCatalogs")}>
          <ArrowLeft size={16} strokeWidth={1.6} className="back-arrow-icon" />
        </a>
        <p className="eyebrow">{activeCatalog.eyebrow}</p>
      </div>

      <header className="dziela-v2-heading">
        <h1 id="dziela-v2-title">{activeCatalog.title}</h1>
        <div className="dziela-v2-view-switch" role="group" aria-label={t("viewMode")}>
          <button
            type="button"
            className={view === "compact" ? "is-active" : ""}
            aria-pressed={view === "compact"}
            onClick={() => changeView("compact")}
          >
            <LayoutGrid size={16} aria-hidden="true" />
            {t("viewCompact")}
          </button>
          <button
            type="button"
            className={view === "wall" ? "is-active" : ""}
            aria-pressed={view === "wall"}
            onClick={() => changeView("wall")}
          >
            <Frame size={16} aria-hidden="true" />
            {t("viewWall")}
          </button>
        </div>
      </header>

      {activeCatalog.items.length ? (
        view === "wall" ? (
          <WallGallery items={activeCatalog.items} openingSlug={openingSlug} onOpenArtwork={openArtwork} getValueLabel={getValueLabel} />
        ) : (
          <PackedGallery items={activeCatalog.items} openingSlug={openingSlug} onOpenArtwork={openArtwork} getValueLabel={getValueLabel} />
        )
      ) : (
        <p className="dziela-v2-empty">{t("catalogEmptyDimension")}</p>
      )}

      <div className={`dziela-v2-transition${openingSlug ? " is-active" : ""}`} aria-hidden="true" />
    </>
  );
}

function CatalogPicker({
  catalogs,
  view,
}: {
  catalogs: DimensionCatalog[];
  view: DimensionCatalogView;
}) {
  const { t, language } = useLocale();
  const viewSuffix = view === "wall" ? "&widok=wall" : "";

  return (
    <>
      <header className="dziela-v2-intro">
        <div className="about-header">
          <LandingBackButton defaultHash="#dziela" />
          <p className="eyebrow">{t("catalogsEyebrow")}</p>
        </div>
        <h1 id="dziela-v2-title">{t("catalogsHeading")}</h1>
      </header>

      <div className="dziela-v2-catalogs">
        {!catalogs.length ? <p className="dziela-v2-empty">{t("catalogsEmpty")}</p> : null}
        {catalogs.map((catalog) => (
          <Link
            key={catalog.slug}
            href={localizedPath(`/katalogi?katalog=${catalog.slug}${viewSuffix}`, language.code)}
            className="dziela-v2-catalog-card"
            onClick={() => {
              try {
                sessionStorage.setItem("catalog_list_origin", JSON.stringify({ timestamp: Date.now() }));
              } catch {}
            }}
          >
            <span className="dziela-v2-catalog-preview" aria-hidden="true">
              {catalog.items.slice(0, 3).map((item, index) => (
                <span key={item.artwork.id} className={`dziela-v2-catalog-preview-cell is-${index + 1}`}>
                  <Image
                    src={item.thumbnail.src}
                    alt=""
                    fill
                    sizes="(max-width: 700px) 45vw, 22vw"
                    unoptimized
                  />
                </span>
              ))}
              {catalog.items.length === 0 ? <span className="dziela-v2-catalog-preview-empty" /> : null}
            </span>

            <span className="dziela-v2-catalog-copy">
              <span className="eyebrow">{catalog.eyebrow}</span>
              <span className="dziela-v2-catalog-title">{catalog.title}</span>
              <span className="dziela-v2-catalog-open">{t("catalogOpen")}</span>
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}

function PackedGallery({
  items,
  openingSlug,
  onOpenArtwork,
  getValueLabel,
}: {
  items: DimensionArtwork[];
  openingSlug: string | null;
  onOpenArtwork: (event: React.MouseEvent<HTMLAnchorElement>, artwork: Artwork) => void;
  getValueLabel: (artwork: Artwork) => { text: string; isStatus: boolean } | null;
}) {
  const { language } = useLocale();
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(0);

  useLayoutEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const updateWidth = () => setContainerWidth(element.getBoundingClientRect().width);
    updateWidth();

    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateWidth);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const layout = useMemo(
    () => packDimensionLayout(items, containerWidth || fallbackContainerWidth),
    [items, containerWidth],
  );

  return (
    <div ref={containerRef} className={`dziela-v2-gallery${openingSlug ? " is-leaving" : ""}`}>
      <div
        className="dziela-v2-grid"
        style={{
          gridTemplateColumns: `repeat(${layout.columns}, ${layout.cellSize}px)`,
          gridAutoRows: `${layout.cellSize}px`,
          gap: `${layout.gap}px`,
        }}
      >
        {layout.items.map((item, index) => {
          const tileWidth = item.columnSpan * layout.cellSize + (item.columnSpan - 1) * layout.gap;
          const tileHeight = item.rowSpan * layout.cellSize + (item.rowSpan - 1) * layout.gap;
          const hasCaption = tileWidth >= 150 && tileHeight >= 110;
          const valueLabel = getValueLabel(item.artwork);
          const isOpening = openingSlug === item.artwork.slug;
          return (
            <Link
              key={item.artwork.id}
              href={localizedPath(`/dziela/${item.artwork.slug}`, language.code)}
              id={`artwork-${item.artwork.slug}`}
              className={`dziela-v2-tile${hasCaption ? " has-caption" : ""}${isOpening ? " is-opening" : ""}`}
              style={{
                gridColumn: `${item.columnStart + 1} / ${item.columnStart + item.columnSpan + 1}`,
                gridRow: `${item.rowStart + 1} / ${item.rowStart + item.rowSpan + 1}`,
              }}
              onClick={(event) => onOpenArtwork(event, item.artwork)}
              aria-label={item.artwork.size ? `${item.artwork.title}, ${item.artwork.size}` : item.artwork.title}
            >
              <Image
                src={item.thumbnail.src}
                alt={item.thumbnail.alt}
                fill
                sizes="(max-width: 700px) 45vw, 25vw"
                loading={index < 8 ? "eager" : "lazy"}
                unoptimized
              />
              <span className="dziela-v2-tile-caption">
                <span className="dziela-v2-tile-title-row">
                  <span className="dziela-v2-tile-title">{item.artwork.title}</span>
                  {valueLabel ? <span className={`dziela-v2-tile-price${valueLabel.isStatus ? " is-status" : ""}`}>{valueLabel.text}</span> : null}
                </span>
                <span className="dziela-v2-tile-size">{item.artwork.size}</span>
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function WallGallery({
  items,
  openingSlug,
  onOpenArtwork,
  getValueLabel,
}: {
  items: DimensionArtwork[];
  openingSlug: string | null;
  onOpenArtwork: (event: React.MouseEvent<HTMLAnchorElement>, artwork: Artwork) => void;
  getValueLabel: (artwork: Artwork) => { text: string; isStatus: boolean } | null;
}) {
  const { language } = useLocale();
  return (
    <div className={`dziela-v2-gallery dziela-v2-wall${openingSlug ? " is-leaving" : ""}`}>
      {items.map((item, index) => {
        const valueLabel = getValueLabel(item.artwork);
        const isOpening = openingSlug === item.artwork.slug;
        return (
          <Link
            key={item.artwork.id}
            href={localizedPath(`/dziela/${item.artwork.slug}`, language.code)}
            id={`artwork-${item.artwork.slug}`}
            className={`dziela-v2-wall-item${isOpening ? " is-opening" : ""}`}
            onClick={(event) => onOpenArtwork(event, item.artwork)}
            aria-label={item.artwork.size ? `${item.artwork.title}, ${item.artwork.size}` : item.artwork.title}
          >
            <span className="dziela-v2-wall-frame">
              <span className="dziela-v2-wall-image" style={{ aspectRatio: `${item.widthCm} / ${item.heightCm}` }}>
                <Image
                  src={item.thumbnail.src}
                  alt={item.thumbnail.alt}
                  fill
                  sizes="(max-width: 640px) 100vw, (max-width: 1000px) 45vw, 30vw"
                  loading={index < 6 ? "eager" : "lazy"}
                  unoptimized
                />
              </span>
            </span>
            <span className="dziela-v2-wall-copy">
              <span className="dziela-v2-wall-title-row">
                <span className="dziela-v2-wall-title">{item.artwork.title}</span>
                {valueLabel ? <span className={`dziela-v2-wall-price${valueLabel.isStatus ? " is-status" : ""}`}>{valueLabel.text}</span> : null}
              </span>
              <span className="dziela-v2-wall-size">{item.artwork.size}</span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}
