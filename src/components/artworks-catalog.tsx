"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDownUp, SlidersHorizontal } from "lucide-react";
import { ArtworkCard } from "@/components/artwork-card";
import { useLocale } from "@/components/locale-provider";
import { availabilityLabels, sortArtworks, type Artwork, type ArtworkSort } from "@/lib/catalog";
import { artworkFilterTextKeys, emptyArtworkFilters, filterArtworks, getArtworkFilterOptions } from "@/lib/artwork-filters";
import { markCatalogEntry, track } from "@/lib/analytics";

const sortOptions: { value: ArtworkSort; label: string }[] = [
  { value: "order-desc", label: "sortDefault" },
  { value: "newest", label: "sortNewest" },
  { value: "year-desc", label: "sortYearDesc" },
  { value: "year-asc", label: "sortYearAsc" },
  { value: "price-asc", label: "sortPriceAsc" },
  { value: "price-desc", label: "sortPriceDesc" },
];

export function ArtworksCatalog({ initialArtworks }: { initialArtworks: Artwork[] }) {
  const { t, currency } = useLocale();
  const [searchQuery, setSearchQuery] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [filters, setFilters] = useState(emptyArtworkFilters);
  const [sort, setSort] = useState<ArtworkSort>("order-desc");
  const [restorationReady, setRestorationReady] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const filtersInitialized = useRef(false);

  useEffect(() => {
    markCatalogEntry();
    track("catalog_view", {
      sort: "order-desc",
      active_filter_count: 0,
    });
  }, []);

  useEffect(() => {
    if (!filtersInitialized.current) {
      filtersInitialized.current = true;
      return;
    }
    track("filter_change", {
      active_filter_count: artworkFilterTextKeys.filter((key) => Boolean(filters[key])).length + filters.tags.length,
    });
  }, [filters]);

  useLayoutEffect(() => {
    try {
      const raw = sessionStorage.getItem("artwork_catalog_filters");
      if (raw) {
        sessionStorage.removeItem("artwork_catalog_filters");
        const saved = JSON.parse(raw);
        // Restore the list before painting or restoring its scroll position.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (typeof saved.searchQuery === "string") setSearchQuery(saved.searchQuery);
        if (sortOptions.some((option) => option.value === saved.sort)) setSort(saved.sort);
        if (saved.filters && typeof saved.filters === "object") {
          const restored = { ...emptyArtworkFilters };
          for (const key of artworkFilterTextKeys) {
            if (typeof saved.filters[key] === "string") restored[key] = saved.filters[key];
          }
          if (Array.isArray(saved.filters.tags)) restored.tags = saved.filters.tags.filter((tag: unknown): tag is string => typeof tag === "string");
          setFilters(restored);
        }
      }
    } catch {}
    setRestorationReady(true);
  }, []);

  useLayoutEffect(() => {
    if (!restorationReady) return;
    try {
      const raw = sessionStorage.getItem("artwork_scroll_restoration");
      if (!raw) return;
      const data = JSON.parse(raw);
      if (typeof data.url !== "string" || data.url.split(/[?#]/)[0] !== "/dziela") return;
      sessionStorage.removeItem("artwork_scroll_restoration");
      if (Date.now() - (data.timestamp || 0) <= 30 * 60 * 1000 && typeof data.scrollY === "number") {
        window.scrollTo({ top: data.scrollY, behavior: "instant" });
      }
    } catch {} finally {
      if ("scrollRestoration" in window.history) window.history.scrollRestoration = "auto";
    }
  }, [restorationReady]);

  useEffect(() => {
    if (!filterOpen) return;
    function handlePointerDown(event: PointerEvent) {
      if (!filterRef.current?.contains(event.target as Node)) setFilterOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setFilterOpen(false);
        toggleRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [filterOpen]);

  const filteredArtworks = useMemo(() => {
    return sortArtworks(filterArtworks(initialArtworks, searchQuery, filters), sort);
  }, [initialArtworks, searchQuery, filters, sort]);

  const filterOptions = getArtworkFilterOptions(initialArtworks);
  const years = [...filterOptions.years].reverse();
  const { methods, sizes, tags } = filterOptions;
  const activeFilterCount = artworkFilterTextKeys.filter((key) => Boolean(filters[key])).length + filters.tags.length;

  return (
    <>
      <div className="catalog-header">
        <h1 id="artworks-title">{t("works")}</h1>
        <div className="catalog-tools">
          <div className="search-input-wrap">
            <svg className="search-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <circle cx="11" cy="11" r="7" /><line x1="16.5" y1="16.5" x2="22" y2="22" />
            </svg>
            <input type="search" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder={t("search")} aria-label={t("searchLabel")} className="search-input" />
            {searchQuery && <button type="button" data-analytics="catalog_clear_search" onClick={() => setSearchQuery("")} className="search-clear" aria-label={t("clearSearch")}>✕</button>}
          </div>
          <div className="catalog-filter" ref={filterRef}>
          <button ref={toggleRef} type="button" className="filter-toggle" data-analytics="catalog_filter_open" onClick={() => setFilterOpen((open) => !open)} aria-expanded={filterOpen} aria-controls="artwork-filters" aria-label={activeFilterCount ? `${t("filterWorks")}, ${t("activeFilters")}: ${activeFilterCount}` : t("filterWorks")}>
            <SlidersHorizontal size={20} aria-hidden="true" />
            {activeFilterCount > 0 && <span className="filter-count">{activeFilterCount}</span>}
          </button>
          {filterOpen && <div className="filter-popup" id="artwork-filters" role="region" aria-labelledby="filter-title">
            <h2 id="filter-title">{t("filterWorks")}</h2>
            <div className="filter-grid">
              <label className="filter-field">{t("saleStatus")}
                <select value={filters.availability} onChange={(event) => setFilters({ ...filters, availability: event.target.value })}>
                  <option value="">{t("all")}</option>
                  {Object.keys(availabilityLabels).map((value) => <option key={value} value={value}>{t(value)}</option>)}
                </select>
              </label>
              <label className="filter-field">{t("yearPainted")}
                <select value={filters.year} onChange={(event) => setFilters({ ...filters, year: event.target.value })}>
                  <option value="">{t("all")}</option>{years.map((year) => <option key={year} value={year}>{year}</option>)}
                </select>
              </label>
              <label className="filter-field">{t("technique")}
                <select value={filters.method} onChange={(event) => setFilters({ ...filters, method: event.target.value })}>
                  <option value="">{t("all")}</option>{methods.map((method) => <option key={method} value={method}>{t(method)}</option>)}
                </select>
              </label>
              <label className="filter-field">{t("priceMax")} ({currency})
                <input type="number" min="0" value={filters.priceMax} onChange={(event) => setFilters({ ...filters, priceMax: event.target.value })} placeholder="np. 5000" />
              </label>
              <label className="filter-field">{t("frame")}
                <select value={filters.frame} onChange={(event) => setFilters({ ...filters, frame: event.target.value })}>
                  <option value="">{t("all")}</option><option value="yes">{t("framed")}</option><option value="no">{t("unframed")}</option>
                </select>
              </label>
              <label className="filter-field">{t("orientation")}
                <select value={filters.orientation} onChange={(event) => setFilters({ ...filters, orientation: event.target.value })}>
                  <option value="">{t("all")}</option><option value="vertical">{t("vertical")}</option><option value="horizontal">{t("horizontal")}</option>
                </select>
              </label>
              <label className="filter-field">{t("sizeCategory")}
                <select value={filters.sizeCategory} onChange={(event) => setFilters({ ...filters, sizeCategory: event.target.value })}>
                  <option value="">{t("all")}</option><option value="small">{t("small")}</option><option value="medium">{t("medium")}</option><option value="large">{t("large")}</option>
                </select>
              </label>
              <label className="filter-field">{t("dimensions")}
                <select value={filters.size} onChange={(event) => setFilters({ ...filters, size: event.target.value })}>
                  <option value="">{t("all")}</option>{sizes.map((size) => <option key={size} value={size}>{size}</option>)}
                </select>
              </label>
              {tags.length > 0 && <details className="filter-tags-details">
                <summary>{t("tags")}{filters.tags.length ? ` (${filters.tags.length})` : ""}</summary>
                <div className="admin-tag-picker filter-tags">{tags.map((tag) => <label key={tag.id}><input type="checkbox" checked={filters.tags.includes(tag.id)} onChange={(event) => setFilters({ ...filters, tags: event.target.checked ? [...filters.tags, tag.id] : filters.tags.filter((id) => id !== tag.id) })} /> {tag.name}</label>)}</div>
              </details>}
            </div>
            <div className="filter-actions">
              <button type="button" className="button button-secondary" data-analytics="catalog_clear_filters" onClick={() => setFilters(emptyArtworkFilters)}>{t("clearFilters")}</button>
              <button type="button" className="button" data-analytics="catalog_filter_close" onClick={() => { setFilterOpen(false); toggleRef.current?.focus(); }}>{t("close")}</button>
            </div>
          </div>}
          </div>
          <label className="catalog-sort">
            <ArrowDownUp className="catalog-sort-icon" size={17} aria-hidden="true" />
            <select aria-label={t("sort")} value={sort} onChange={(event) => { const value = event.target.value as ArtworkSort; track("filter_change", { filter_name: "sort", filter_value: value }); setSort(value); }}>
              {sortOptions.map((option) => <option key={option.value} value={option.value}>{t(option.label)}</option>)}
            </select>
          </label>
        </div>
      </div>
      {filteredArtworks.length > 0 ? <div className="artwork-grid" onClickCapture={(event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const link = (event.target as Element).closest("a");
        if (!link || !/^\/dziela\/[^/]+\/?$/.test(link.pathname)) return;
        try {
          sessionStorage.setItem("artwork_catalog_filters", JSON.stringify({ searchQuery, filters, sort }));
          if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
        } catch {}
      }}>
        {filteredArtworks.map((artwork) => <ArtworkCard key={artwork.id} artwork={artwork} />)}
      </div> : <div className="catalog-empty-search" role="status">
        <p>{t("noResults")}</p>
        <button type="button" className="button button-secondary" data-analytics="catalog_clear_search_filters" onClick={() => { setSearchQuery(""); setFilters(emptyArtworkFilters); }}>{t("clearSearchFilters")}</button>
      </div>}
    </>
  );
}
