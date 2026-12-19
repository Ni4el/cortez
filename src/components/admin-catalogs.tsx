"use client";

import { useMemo, useState } from "react";
import { AdminHoverImage } from "@/components/admin-hover-image";
import { revalidateArtworkCatalog } from "@/app/admin/actions";
import { parseArtworkDimensions } from "@/lib/catalog";
import { formatArtworkCount } from "@/lib/dimension-catalogs";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type AdminCatalogTag = { id: string; name: string };

type AdminCatalogArtwork = {
  id: string;
  slug: string;
  title?: string;
  size?: string;
  availability?: string;
  publicationStatus: string;
  thumbnail?: { src: string; alt: string; width: number; height: number };
};

type ArtworkTagLink = { artwork_id: string; tag_id: string; is_visible?: boolean };
type CatalogConfig = { id: string; tag_id: string | null; label: string | null; label_translations: Record<string, string> | null; sort_order: number };
type CatalogWorkLink = { catalog_id: string; artwork_id: string; is_visible: boolean };

type CatalogDraft = {
  catalogId: string;
  tagId: string | null;
  label: string;
  translations: Record<string, string>;
};

const catalogTranslationLanguages = [
  { code: "en", label: "Angielski" },
  { code: "de", label: "Niemiecki" },
  { code: "fr", label: "Francuski" },
] as const;

const searchResultLimit = 20;

type AdminCatalogsProps = {
  tags: AdminCatalogTag[];
  artworks: AdminCatalogArtwork[];
  artworkTags: ArtworkTagLink[];
  catalogConfigs: CatalogConfig[];
  catalogWorks: CatalogWorkLink[];
  onSaved: () => Promise<void> | void;
  onClearMessages: () => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
};

function displayName(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return trimmed.charAt(0).toLocaleUpperCase("pl") + trimmed.slice(1);
}

function visibleWorksLabel(count: number) {
  if (count === 1) return "1 widoczne dzieło";
  const lastDigit = count % 10;
  const lastTwoDigits = count % 100;
  if (lastDigit >= 2 && lastDigit <= 4 && (lastTwoDigits < 12 || lastTwoDigits > 14)) {
    return `${count} widoczne dzieła`;
  }
  return `${count} widocznych dzieł`;
}

function hiddenWorksLabel(count: number) {
  if (count === 1) return "1 niewidoczne dzieło";
  const lastDigit = count % 10;
  const lastTwoDigits = count % 100;
  if (lastDigit >= 2 && lastDigit <= 4 && (lastTwoDigits < 12 || lastTwoDigits > 14)) {
    return `${count} niewidoczne dzieła`;
  }
  return `${count} niewidocznych dzieł`;
}

function availableWorksLabel(count: number) {
  if (count === 1) return "1 dostępne dzieło";
  const lastDigit = count % 10;
  const lastTwoDigits = count % 100;
  if (lastDigit >= 2 && lastDigit <= 4 && (lastTwoDigits < 12 || lastTwoDigits > 14)) {
    return `${count} dostępne dzieła`;
  }
  return `${count} dostępnych dzieł`;
}

function newCatalogId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `catalog-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function AdminCatalogs({
  tags,
  artworks,
  artworkTags,
  catalogConfigs,
  catalogWorks,
  onSaved,
  onClearMessages,
  onNotice,
  onError,
}: AdminCatalogsProps) {
  const supabase = createSupabaseBrowserClient();
  const [busy, setBusy] = useState(false);
  const tagById = useMemo(() => new Map(tags.map((tag) => [tag.id, tag])), [tags]);
  const [draft, setDraft] = useState<CatalogDraft[]>(() =>
    [...catalogConfigs]
      .sort((first, second) => first.sort_order - second.sort_order)
      .map((config) => ({
        catalogId: config.id,
        tagId: config.tag_id,
        label: config.label ?? displayName(tagById.get(config.tag_id ?? "")?.name ?? ""),
        translations: config.label_translations ?? {},
      })),
  );
  const [tagLinks, setTagLinks] = useState<ArtworkTagLink[]>(() =>
    artworkTags.map((link) => ({ ...link, is_visible: link.is_visible !== false })),
  );
  const [workLinks, setWorkLinks] = useState<CatalogWorkLink[]>(() =>
    catalogWorks.map((link) => ({ ...link, is_visible: link.is_visible !== false })),
  );
  const [expandedTags, setExpandedTags] = useState<Set<string>>(() => new Set());
  const [catalogSearches, setCatalogSearches] = useState<Record<string, string>>({});
  const [outsideOpen, setOutsideOpen] = useState(false);
  const [manualCatalogName, setManualCatalogName] = useState("");
  const [manualSearch, setManualSearch] = useState("");
  const [manualSelectedIds, setManualSelectedIds] = useState<Set<string>>(() => new Set());

  const sortedArtworks = useMemo(
    () => [...artworks].sort((first, second) => (first.title || first.slug).localeCompare(second.title || second.slug, "pl", { sensitivity: "base", numeric: true })),
    [artworks],
  );

  const tagsByArtwork = useMemo(() => {
    const result = new Map<string, { id: string; name: string }[]>();
    for (const link of tagLinks) {
      const tag = tagById.get(link.tag_id);
      if (!tag) continue;
      result.set(link.artwork_id, [...(result.get(link.artwork_id) ?? []), { id: tag.id, name: tag.name }]);
    }
    for (const list of result.values()) list.sort((first, second) => first.name.localeCompare(second.name, "pl", { sensitivity: "base", numeric: true }));
    return result;
  }, [tagLinks, tagById]);

  const tagArtworkCounts = useMemo(() => {
    const artworkIds = new Set(artworks.map((artwork) => artwork.id));
    const counts = new Map<string, number>();
    for (const link of tagLinks) {
      if (!artworkIds.has(link.artwork_id)) continue;
      counts.set(link.tag_id, (counts.get(link.tag_id) ?? 0) + 1);
    }
    return counts;
  }, [tagLinks, artworks]);

  const availableTagsToAdd = useMemo(
    () => tags
      .filter((tag) => !draft.some((catalog) => catalog.tagId === tag.id))
      .sort((first, second) => first.name.localeCompare(second.name, "pl", { sensitivity: "base", numeric: true })),
    [tags, draft],
  );

  const artworksByCatalog = useMemo(() => {
    const result = new Map<string, AdminCatalogArtwork[]>();
    for (const catalog of draft) {
      const artworkIds = catalog.tagId
        ? new Set(tagLinks.filter((link) => link.tag_id === catalog.tagId).map((link) => link.artwork_id))
        : new Set(workLinks.filter((link) => link.catalog_id === catalog.catalogId).map((link) => link.artwork_id));
      result.set(
        catalog.catalogId,
        sortedArtworks.filter((artwork) => artworkIds.has(artwork.id)),
      );
    }
    return result;
  }, [draft, tagLinks, workLinks, sortedArtworks]);

  const outsideCatalogArtworks = useMemo(() => {
    const selectedTagIds = new Set(draft.map((catalog) => catalog.tagId).filter((tagId): tagId is string => Boolean(tagId)));
    const selectedCatalogIds = new Set(draft.map((catalog) => catalog.catalogId));
    const directArtworkIds = new Set(
      workLinks.filter((link) => selectedCatalogIds.has(link.catalog_id)).map((link) => link.artwork_id),
    );
    return sortedArtworks.filter((artwork) => {
      if (artwork.publicationStatus !== "published" || artwork.availability !== "available") return false;
      const artworkTagIds = tagLinks.filter((link) => link.artwork_id === artwork.id).map((link) => link.tag_id);
      if (artworkTagIds.some((tagId) => selectedTagIds.has(tagId))) return false;
      return !directArtworkIds.has(artwork.id);
    });
  }, [sortedArtworks, tagLinks, workLinks, draft]);

  function moveTag(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= draft.length) return;
    setDraft((current) => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function removeTag(catalogId: string) {
    setDraft((current) => current.filter((catalog) => catalog.catalogId !== catalogId));
  }

  function toggleExpanded(catalogId: string) {
    setExpandedTags((current) => {
      const next = new Set(current);
      if (next.has(catalogId)) next.delete(catalogId);
      else next.add(catalogId);
      return next;
    });
  }

  function setLabel(catalogId: string, label: string) {
    setDraft((current) => current.map((catalog) => catalog.catalogId === catalogId ? { ...catalog, label } : catalog));
  }

  function setTranslation(catalogId: string, languageCode: string, value: string) {
    setDraft((current) => current.map((catalog) => catalog.catalogId === catalogId
      ? { ...catalog, translations: { ...catalog.translations, [languageCode]: value } }
      : catalog));
  }

  function addCatalogFromTag(tagId: string) {
    const tag = tagById.get(tagId);
    if (!tag || draft.some((catalog) => catalog.tagId === tagId)) return;
    const existingConfig = catalogConfigs.find((config) => config.tag_id === tagId && !draft.some((catalog) => catalog.catalogId === config.id));
    setDraft((current) => [
      ...current,
      {
        catalogId: existingConfig?.id ?? newCatalogId(),
        tagId,
        label: existingConfig?.label ?? displayName(tag.name),
        translations: existingConfig?.label_translations ?? {},
      },
    ]);
  }

  function isVisibleInCatalog(catalog: CatalogDraft, artworkId: string) {
    if (catalog.tagId) {
      return tagLinks.find((link) => link.tag_id === catalog.tagId && link.artwork_id === artworkId)?.is_visible !== false;
    }
    return workLinks.find((link) => link.catalog_id === catalog.catalogId && link.artwork_id === artworkId)?.is_visible !== false;
  }

  function toggleVisibility(catalog: CatalogDraft, artworkId: string) {
    if (catalog.tagId) {
      setTagLinks((current) => current.map((link) => (
        link.tag_id === catalog.tagId && link.artwork_id === artworkId
          ? { ...link, is_visible: link.is_visible === false }
          : link
      )));
      return;
    }
    setWorkLinks((current) => current.map((link) => (
      link.catalog_id === catalog.catalogId && link.artwork_id === artworkId
        ? { ...link, is_visible: !link.is_visible }
        : link
    )));
  }

  async function persistCatalogs(
    nextDraft: CatalogDraft[],
    nextTagLinks: ArtworkTagLink[] = tagLinks,
    nextWorkLinks: CatalogWorkLink[] = workLinks,
    successMessage = "Katalogi zapisano.",
  ) {
    onClearMessages();
    if (!supabase) {
      onError("Brak konfiguracji Supabase.");
      return;
    }

    setBusy(true);
    try {
      const currentCatalogIds = new Set(nextDraft.map((catalog) => catalog.catalogId));
      const removedCatalogIds = catalogConfigs
        .map((config) => config.id)
        .filter((id) => !currentCatalogIds.has(id));

      if (nextDraft.length) {
        const rows = nextDraft.map((catalog, index) => ({
          id: catalog.catalogId,
          tag_id: catalog.tagId,
          label: catalog.label.trim() || null,
          label_translations: catalog.translations,
          sort_order: index,
        }));
        let { error } = await supabase.from("catalogs").upsert(rows, { onConflict: "id" });
        if (error) {
          // Save the base catalogue data even when the translation migration has
          // not been applied yet.
          ({ error } = await supabase.from("catalogs").upsert(
            rows.map(({ id, tag_id, label, sort_order }) => ({ id, tag_id, label, sort_order })),
            { onConflict: "id" },
          ));
        }
        if (error) throw error;
      }

      if (removedCatalogIds.length) {
        const { error } = await supabase.from("catalogs").delete().in("id", removedCatalogIds);
        if (error) throw error;
      }

      const selectedTagIds = new Set(nextDraft.map((catalog) => catalog.tagId).filter((tagId): tagId is string => Boolean(tagId)));
      const visibilityRows = nextTagLinks
        .filter((link) => selectedTagIds.has(link.tag_id))
        .map((link) => ({
          artwork_id: link.artwork_id,
          tag_id: link.tag_id,
          is_visible: link.is_visible !== false,
        }));
      if (visibilityRows.length) {
        const { error } = await supabase.from("artwork_tags").upsert(visibilityRows, { onConflict: "artwork_id,tag_id" });
        if (error) throw error;
      }

      const workRows = nextWorkLinks
        .filter((link) => currentCatalogIds.has(link.catalog_id))
        .map((link) => ({
          catalog_id: link.catalog_id,
          artwork_id: link.artwork_id,
          is_visible: link.is_visible !== false,
        }));
      if (workRows.length) {
        const { error } = await supabase.from("catalog_artworks").upsert(workRows, { onConflict: "catalog_id,artwork_id" });
        if (error) throw error;
      }

      const { data: sessionData } = await supabase.auth.getSession();
      await revalidateArtworkCatalog(sessionData.session?.access_token);
      onNotice(successMessage);
      await onSaved();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : "Nie udało się zapisać katalogów.");
    } finally {
      setBusy(false);
    }
  }

  function saveCatalogs() {
    void persistCatalogs(draft, tagLinks, workLinks);
  }

  const visibleCatalogArtworkIds = new Set<string>();
  for (const catalog of draft) {
    const catalogArtworks = artworksByCatalog.get(catalog.catalogId) ?? [];
    for (const artwork of catalogArtworks) {
      if (!isVisibleInCatalog(catalog, artwork.id)) continue;
      const dimensions = parseArtworkDimensions(artwork.size);
      if (dimensions.width <= 0 || dimensions.height <= 0) continue;
      if (artwork.publicationStatus !== "published" || !artwork.title || !artwork.thumbnail) continue;
      visibleCatalogArtworkIds.add(artwork.id);
    }
  }
  const publishedArtworkCount = artworks.filter((artwork) => artwork.publicationStatus === "published").length;
  const manualQuery = manualSearch.trim().toLocaleLowerCase("pl");
  const manualMatchingArtworks = manualQuery
    ? sortedArtworks.filter((artwork) => `${artwork.title ?? ""} ${artwork.slug}`.toLocaleLowerCase("pl").includes(manualQuery))
    : [];
  const manualSearchResults = manualMatchingArtworks.slice(0, searchResultLimit);
  const selectedManualArtworks = sortedArtworks.filter((artwork) => manualSelectedIds.has(artwork.id));

  function toggleManualSelection(artworkId: string) {
    setManualSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(artworkId)) next.delete(artworkId);
      else next.add(artworkId);
      return next;
    });
  }

  async function createCatalogFromSelectedWorks() {
    const name = manualCatalogName.trim();
    const selectedIds = sortedArtworks.filter((artwork) => manualSelectedIds.has(artwork.id)).map((artwork) => artwork.id);
    if (!name || !selectedIds.length || busy) return;
    if (!supabase) {
      onError("Brak konfiguracji Supabase.");
      return;
    }

    onClearMessages();
    const normalizedName = name.toLocaleLowerCase("pl");
    if (draft.some((catalog) => catalog.label.trim().toLocaleLowerCase("pl") === normalizedName)) {
      onError("Katalog o tej nazwie już istnieje.");
      return;
    }

    const catalogId = newCatalogId();
    const nextDraft = [...draft, { catalogId, tagId: null, label: name, translations: {} }];
    const nextWorkLinks = [
      ...workLinks,
      ...selectedIds.map((artwork_id) => ({ catalog_id: catalogId, artwork_id, is_visible: true })),
    ];
    setDraft(nextDraft);
    setWorkLinks(nextWorkLinks);
    setManualCatalogName("");
    setManualSearch("");
    setManualSelectedIds(new Set());
    await persistCatalogs(nextDraft, tagLinks, nextWorkLinks, "Katalog utworzono z wybranych dzieł.");
  }

  async function addArtworkToCatalog(catalog: CatalogDraft, artwork: AdminCatalogArtwork) {
    if (busy) return;
    let nextTagLinks = tagLinks;
    let nextWorkLinks = workLinks;
    if (catalog.tagId) {
      if (tagLinks.some((link) => link.tag_id === catalog.tagId && link.artwork_id === artwork.id)) return;
      nextTagLinks = [...tagLinks, { artwork_id: artwork.id, tag_id: catalog.tagId, is_visible: true }];
      setTagLinks(nextTagLinks);
    } else {
      if (workLinks.some((link) => link.catalog_id === catalog.catalogId && link.artwork_id === artwork.id)) return;
      nextWorkLinks = [...workLinks, { catalog_id: catalog.catalogId, artwork_id: artwork.id, is_visible: true }];
      setWorkLinks(nextWorkLinks);
    }
    setCatalogSearches((current) => ({ ...current, [catalog.catalogId]: "" }));
    await persistCatalogs(draft, nextTagLinks, nextWorkLinks, "Dodano dzieło do katalogu.");
  }

  return (
    <section className="admin-catalogs">
      <div className="admin-section-title">
        <div className="admin-catalog-summary">
          <h2>Katalogi publiczne</h2>
          <span className="admin-catalog-count" title="Widoczne w katalogach / opublikowane dzieła">{visibleCatalogArtworkIds.size}/{publishedArtworkCount}</span>
        </div>
        <button className="button" type="button" disabled={busy} onClick={() => void saveCatalogs()}>
          {busy ? "Zapisuję…" : "Zapisz katalogi"}
        </button>
      </div>
      <p className="admin-help">
        Możesz dodać katalog z istniejącego tagu albo utworzyć katalog ręczny z wybranych dzieł — bez tworzenia nowego tagu. W każdym katalogu wyszukasz dzieło po nazwie i dodasz je bezpośrednio do katalogu. Dzieła bez wymiaru są pomijane i oznaczone jako wyszarzone.
      </p>

      <section className="admin-catalog-block">
        <header className="admin-catalog-block-header">
          <div className="admin-catalog-heading">
            <span className="eyebrow">Nowy katalog</span>
            <span className="admin-catalog-name">Dodaj katalog</span>
          </div>
        </header>
        <div className="admin-catalog-create-grid">
          <div className="admin-catalog-create-option">
            <h3>Dodaj katalog z tagu</h3>
            <label className="admin-field">Wybierz tag
              <select
                value=""
                disabled={busy || !availableTagsToAdd.length}
                onChange={(event) => {
                  const tagId = event.target.value;
                  if (tagId) addCatalogFromTag(tagId);
                }}
              >
                <option value="">{availableTagsToAdd.length ? "— wybierz tag —" : "Wszystkie tagi mają już katalog"}</option>
                {availableTagsToAdd.map((tag) => <option key={tag.id} value={tag.id}>{tag.name} — {formatArtworkCount(tagArtworkCounts.get(tag.id) ?? 0)}</option>)}
              </select>
            </label>
            <p className="admin-help">Katalog będzie automatycznie korzystał z dzieł oznaczonych wybranym tagiem. Zapisz katalogi, aby go opublikować.</p>
          </div>

          <div className="admin-catalog-create-option">
            <h3>Dodaj katalog z dzieł</h3>
            <label className="admin-field">Nazwa katalogu
              <input value={manualCatalogName} disabled={busy} onChange={(event) => setManualCatalogName(event.target.value)} placeholder="np. Kolekcja" />
            </label>
            <label className="admin-field">Wybierz dzieła po nazwie
              <input type="search" value={manualSearch} disabled={busy} onChange={(event) => setManualSearch(event.target.value)} placeholder="Szukaj po nazwie dzieła" />
            </label>
            {manualQuery ? <div className="admin-catalog-works">
              {manualSearchResults.length ? manualSearchResults.map((artwork) => {
                const title = artwork.title || artwork.slug;
                const artworkTagsForWork = tagsByArtwork.get(artwork.id) ?? [];
                return (
                  <article className="admin-catalog-work" key={artwork.id}>
                    {artwork.thumbnail ? (
                      <AdminHoverImage
                        src={artwork.thumbnail.src}
                        alt={`Podgląd: ${title}`}
                        width={artwork.thumbnail.width}
                        height={artwork.thumbnail.height}
                        sizes="56px"
                        className="admin-catalog-work-thumb"
                      />
                    ) : (
                      <span className="admin-catalog-work-thumb admin-catalog-work-noimage">Brak zdjęcia</span>
                    )}
                    <div className="admin-catalog-work-copy">
                      <strong title={title}>{title}</strong>
                      <small>{artwork.size || "Brak wymiaru"}{artwork.publicationStatus !== "published" ? " · nieopublikowane" : ""}</small>
                      <small className="admin-catalog-work-tags">Tagi: {artworkTagsForWork.length ? artworkTagsForWork.map((tag) => tag.name).join(", ") : "Brak tagu"}</small>
                    </div>
                    <label className="admin-check admin-catalog-visibility">
                      <input
                        type="checkbox"
                        checked={manualSelectedIds.has(artwork.id)}
                        disabled={busy}
                        onChange={() => toggleManualSelection(artwork.id)}
                      />
                      Wybierz
                    </label>
                  </article>
                );
              }) : <p className="admin-help">Brak dzieł pasujących do wyszukiwania.</p>}
              {manualMatchingArtworks.length > manualSearchResults.length ? <p className="admin-help">Pokazano pierwsze {manualSearchResults.length} z {manualMatchingArtworks.length} wyników — doprecyzuj wyszukiwanie.</p> : null}
            </div> : <p className="admin-help">Wpisz nazwę dzieła, aby je wyszukać i wybrać do nowego katalogu.</p>}
            {selectedManualArtworks.length ? <div className="admin-catalog-selected">
              <span>Wybrane dzieła ({selectedManualArtworks.length}):</span>
              <div className="admin-catalog-selected-items">
                {selectedManualArtworks.map((artwork) => (
                  <button type="button" key={artwork.id} className="admin-button" disabled={busy} onClick={() => toggleManualSelection(artwork.id)} title="Usuń z wybranych">
                    {artwork.title || artwork.slug} ×
                  </button>
                ))}
              </div>
            </div> : null}
            <div className="admin-form-actions">
              <button
                className="button"
                type="button"
                disabled={busy || !manualCatalogName.trim() || selectedManualArtworks.length === 0}
                onClick={() => void createCatalogFromSelectedWorks()}
              >
                Dodaj katalog z dzieł
              </button>
              {(manualCatalogName || manualSearch || selectedManualArtworks.length > 0) ? (
                <button
                  className="admin-button"
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setManualCatalogName("");
                    setManualSearch("");
                    setManualSelectedIds(new Set());
                  }}
                >
                  Anuluj
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <section className="admin-catalog-block">
        <header className="admin-catalog-block-header">
          <button
            type="button"
            className="admin-catalog-toggle"
            aria-expanded={outsideOpen}
            aria-controls="catalog-outside-panel"
            onClick={() => setOutsideOpen((open) => !open)}
          >
            <span className="admin-catalog-chevron" aria-hidden="true">{outsideOpen ? "▾" : "▸"}</span>
            <span className="admin-catalog-heading">
              <span className="eyebrow">Poza katalogami</span>
              <span className="admin-catalog-name">Dostępne dzieła</span>
              <span className="admin-catalog-count">{availableWorksLabel(outsideCatalogArtworks.length)}</span>
            </span>
          </button>
        </header>
        <div id="catalog-outside-panel" className="admin-catalog-panel">
          {outsideOpen ? (
            <div className="admin-catalog-works">
              <p className="admin-help">Opublikowane, dostępne dzieła, których nie obejmuje żaden z wybranych katalogów.</p>
              {outsideCatalogArtworks.length ? outsideCatalogArtworks.map((artwork) => {
                const title = artwork.title || artwork.slug;
                const artworkTagsForWork = tagsByArtwork.get(artwork.id) ?? [];
                return (
                  <article className="admin-catalog-work" key={artwork.id}>
                    {artwork.thumbnail ? (
                      <AdminHoverImage
                        src={artwork.thumbnail.src}
                        alt={`Podgląd: ${title}`}
                        width={artwork.thumbnail.width}
                        height={artwork.thumbnail.height}
                        sizes="56px"
                        className="admin-catalog-work-thumb"
                      />
                    ) : (
                      <span className="admin-catalog-work-thumb admin-catalog-work-noimage">Brak zdjęcia</span>
                    )}
                    <div className="admin-catalog-work-copy">
                      <strong title={title}>{title}</strong>
                      <small>{artwork.size || "Brak wymiaru"}</small>
                      <small className="admin-catalog-work-tags">Tagi: {artworkTagsForWork.length ? artworkTagsForWork.map((tag) => tag.name).join(", ") : "Brak tagu"}</small>
                    </div>
                  </article>
                );
              }) : <p className="admin-help">Wszystkie dostępne dzieła są uwzględnione w katalogach.</p>}
            </div>
          ) : null}
        </div>
      </section>

      {draft.length ? draft.map((catalog, index) => {
        const tag = catalog.tagId ? tagById.get(catalog.tagId) : undefined;
        const catalogArtworks = artworksByCatalog.get(catalog.catalogId) ?? [];
        const visibleCount = catalogArtworks.filter((artwork) => {
          const visible = isVisibleInCatalog(catalog, artwork.id);
          const dimensions = parseArtworkDimensions(artwork.size);
          const hasDimensions = dimensions.width > 0 && dimensions.height > 0;
          return visible
            && hasDimensions
            && artwork.publicationStatus === "published"
            && Boolean(artwork.title)
            && Boolean(artwork.thumbnail);
        }).length;
        const hiddenCount = catalogArtworks.length - visibleCount;
        const isOpen = expandedTags.has(catalog.catalogId);
        const taggedIds = new Set(catalogArtworks.map((artwork) => artwork.id));
        const searchQuery = (catalogSearches[catalog.catalogId] ?? "").trim().toLocaleLowerCase("pl");
        const matchingArtworks = searchQuery
          ? sortedArtworks.filter((artwork) => {
              if (taggedIds.has(artwork.id)) return false;
              const haystack = `${artwork.title ?? ""} ${artwork.slug}`.toLocaleLowerCase("pl");
              return haystack.includes(searchQuery);
            })
          : [];
        const searchResults = matchingArtworks.slice(0, searchResultLimit);
        return (
          <section className="admin-catalog-block" key={catalog.catalogId}>
            <header className="admin-catalog-block-header">
              <div className="admin-catalog-heading-wrap">
                <button
                  type="button"
                  className="admin-catalog-chevron-button"
                  aria-expanded={isOpen}
                  aria-controls={`catalog-panel-${catalog.catalogId}`}
                  onClick={() => toggleExpanded(catalog.catalogId)}
                  aria-label={isOpen ? `Zwiń katalog ${index + 1}` : `Rozwiń katalog ${index + 1}`}
                >
                  <span className="admin-catalog-chevron" aria-hidden="true">{isOpen ? "▾" : "▸"}</span>
                </button>
                <div className="admin-catalog-heading">
                  <span className="eyebrow">Katalog {index + 1}{catalog.tagId ? ` · tag: ${tag?.name ?? ""}` : " · ręczny"}</span>
                  <input
                    className="admin-catalog-name-input"
                    value={catalog.label}
                    onChange={(event) => setLabel(catalog.catalogId, event.target.value)}
                    placeholder={displayName(tag?.name ?? catalog.label)}
                    aria-label={`Nazwa katalogu ${index + 1}`}
                  />
                  <span className="admin-catalog-count">{visibleWorksLabel(visibleCount)} · {hiddenWorksLabel(hiddenCount)}</span>
                  <div className="admin-catalog-translations">
                    {catalogTranslationLanguages.map((language) => (
                      <label key={language.code}>
                        <span>Nazwa ({language.label})</span>
                        <input
                          value={catalog.translations[language.code] ?? ""}
                          onChange={(event) => setTranslation(catalog.catalogId, language.code, event.target.value)}
                          placeholder={catalog.label || displayName(tag?.name ?? "")}
                          aria-label={`Nazwa katalogu ${index + 1} — ${language.label}`}
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </div>
              <div className="admin-catalog-actions">
                <button className="admin-button" type="button" disabled={busy || index === 0} onClick={() => moveTag(index, -1)} aria-label={`Przenieś katalog ${index + 1} wyżej`}>↑</button>
                <button className="admin-button" type="button" disabled={busy || index === draft.length - 1} onClick={() => moveTag(index, 1)} aria-label={`Przenieś katalog ${index + 1} niżej`}>↓</button>
                <button className="admin-button admin-danger" type="button" disabled={busy} onClick={() => removeTag(catalog.catalogId)}>Usuń katalog</button>
              </div>
            </header>
            <div id={`catalog-panel-${catalog.catalogId}`} className="admin-catalog-panel">
              {isOpen ? <>
                <div className="admin-catalog-search">
                  <label className="admin-field">Dodaj dzieło do katalogu
                    <input
                      type="search"
                      value={catalogSearches[catalog.catalogId] ?? ""}
                      disabled={busy}
                      onChange={(event) => setCatalogSearches((current) => ({ ...current, [catalog.catalogId]: event.target.value }))}
                      placeholder="Szukaj po nazwie dzieła"
                    />
                  </label>
                  {searchQuery ? <div className="admin-catalog-works">
                    {searchResults.length ? searchResults.map((artwork) => {
                      const title = artwork.title || artwork.slug;
                      const artworkTagsForWork = tagsByArtwork.get(artwork.id) ?? [];
                      return (
                        <article className="admin-catalog-work" key={artwork.id}>
                          {artwork.thumbnail ? (
                            <AdminHoverImage
                              src={artwork.thumbnail.src}
                              alt={`Podgląd: ${title}`}
                              width={artwork.thumbnail.width}
                              height={artwork.thumbnail.height}
                              sizes="56px"
                              className="admin-catalog-work-thumb"
                            />
                          ) : (
                            <span className="admin-catalog-work-thumb admin-catalog-work-noimage">Brak zdjęcia</span>
                          )}
                          <div className="admin-catalog-work-copy">
                            <strong title={title}>{title}</strong>
                            <small>{artwork.size || "Brak wymiaru"}{artwork.publicationStatus !== "published" ? " · nieopublikowane" : ""}</small>
                            <small className="admin-catalog-work-tags">Tagi: {artworkTagsForWork.length ? artworkTagsForWork.map((item) => item.name).join(", ") : "Brak tagu"}</small>
                          </div>
                          <button className="admin-button" type="button" disabled={busy} onClick={() => void addArtworkToCatalog(catalog, artwork)}>Dodaj</button>
                        </article>
                      );
                    }) : <p className="admin-help">Brak dzieł pasujących do wyszukiwania poza tym katalogiem.</p>}
                    {matchingArtworks.length > searchResults.length ? <p className="admin-help">Pokazano pierwsze {searchResults.length} z {matchingArtworks.length} wyników — doprecyzuj wyszukiwanie.</p> : null}
                  </div> : null}
                </div>
                <div className="admin-catalog-works">
                  {catalogArtworks.length ? catalogArtworks.map((artwork) => {
                    const visible = isVisibleInCatalog(catalog, artwork.id);
                    const dimensions = parseArtworkDimensions(artwork.size);
                    const missingSize = dimensions.width <= 0 || dimensions.height <= 0;
                    const published = artwork.publicationStatus === "published";
                    const title = artwork.title || artwork.slug;
                    return (
                      <article className={`admin-catalog-work${missingSize ? " is-disabled" : ""}`} key={artwork.id}>
                        {artwork.thumbnail ? (
                          <AdminHoverImage
                            src={artwork.thumbnail.src}
                            alt={`Podgląd: ${title}`}
                            width={artwork.thumbnail.width}
                            height={artwork.thumbnail.height}
                            sizes="56px"
                            className="admin-catalog-work-thumb"
                          />
                        ) : (
                          <span className="admin-catalog-work-thumb admin-catalog-work-noimage">Brak zdjęcia</span>
                        )}
                        <div className="admin-catalog-work-copy">
                          <strong title={title}>{title}</strong>
                          <small>{artwork.size || "Brak wymiaru"}</small>
                        </div>
                        {!published ? <span className="admin-catalog-badge">Nieopublikowane — pominięte</span> : null}
                        {missingSize ? <span className="admin-catalog-badge">Brak wymiaru — pominięte</span> : null}
                        <label className="admin-check admin-catalog-visibility">
                          <input
                            type="checkbox"
                            checked={visible}
                            disabled={busy || missingSize}
                            onChange={() => toggleVisibility(catalog, artwork.id)}
                          />
                          Widoczne
                        </label>
                      </article>
                    );
                  }) : <p className="admin-help">Brak dzieł w tym katalogu.</p>}
                </div>
              </> : null}
            </div>
          </section>
        );
      }) : <p className="admin-help">Nie wybrano żadnego katalogu. Strona /katalogi nie będzie pokazywać katalogów.</p>}

      {draft.length ? <div className="admin-form-actions">
        <button className="button" type="button" disabled={busy} onClick={() => void saveCatalogs()}>
          {busy ? "Zapisuję…" : "Zapisz katalogi"}
        </button>
      </div> : null}
    </section>
  );
}
