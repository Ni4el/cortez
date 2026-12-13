"use client";

import { useMemo, useState } from "react";
import { AdminHoverImage } from "@/components/admin-hover-image";
import { revalidateArtworkCatalog } from "@/app/admin/actions";
import { parseArtworkDimensions } from "@/lib/catalog";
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
type CatalogConfig = { tag_id: string; label: string | null; sort_order: number };

type CatalogDraft = {
  tagId: string;
  label: string;
};

type AdminCatalogsProps = {
  tags: AdminCatalogTag[];
  artworks: AdminCatalogArtwork[];
  artworkTags: ArtworkTagLink[];
  catalogConfigs: CatalogConfig[];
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

function visibilityKey(artworkId: string, tagId: string) {
  return `${artworkId}:${tagId}`;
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

function availableWorksLabel(count: number) {
  if (count === 1) return "1 dostępne dzieło";
  const lastDigit = count % 10;
  const lastTwoDigits = count % 100;
  if (lastDigit >= 2 && lastDigit <= 4 && (lastTwoDigits < 12 || lastTwoDigits > 14)) {
    return `${count} dostępne dzieła`;
  }
  return `${count} dostępnych dzieł`;
}

export function AdminCatalogs({
  tags,
  artworks,
  artworkTags,
  catalogConfigs,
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
        tagId: config.tag_id,
        label: config.label ?? displayName(tagById.get(config.tag_id)?.name ?? ""),
      })),
  );
  const [visibility, setVisibility] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(artworkTags.map((link) => [visibilityKey(link.artwork_id, link.tag_id), link.is_visible !== false])),
  );
  const [expandedTags, setExpandedTags] = useState<Set<string>>(() => new Set());
  const [outsideOpen, setOutsideOpen] = useState(false);
  const [creatingCatalog, setCreatingCatalog] = useState(false);
  const [newCatalogName, setNewCatalogName] = useState("");
  const [selectedOutsideIds, setSelectedOutsideIds] = useState<Set<string>>(() => new Set());

  const tagsByArtwork = useMemo(() => {
    const result = new Map<string, { id: string; name: string }[]>();
    for (const link of artworkTags) {
      const tag = tagById.get(link.tag_id);
      if (!tag) continue;
      result.set(link.artwork_id, [...(result.get(link.artwork_id) ?? []), { id: tag.id, name: tag.name }]);
    }
    for (const list of result.values()) list.sort((first, second) => first.name.localeCompare(second.name, "pl", { sensitivity: "base", numeric: true }));
    return result;
  }, [artworkTags, tagById]);
  const existingTagNames = useMemo(() => new Set(tags.map((tag) => tag.name.toLocaleLowerCase("pl"))), [tags]);

  const artworksByTag = useMemo(() => {
    const result = new Map<string, AdminCatalogArtwork[]>();
    for (const catalog of draft) {
      const artworkIds = new Set(artworkTags.filter((link) => link.tag_id === catalog.tagId).map((link) => link.artwork_id));
      result.set(
        catalog.tagId,
        artworks
          .filter((artwork) => artworkIds.has(artwork.id))
          .sort((first, second) => (first.title || first.slug).localeCompare(second.title || second.slug, "pl", { sensitivity: "base", numeric: true })),
      );
    }
    return result;
  }, [draft, artworkTags, artworks]);

  const outsideCatalogArtworks = useMemo(() => {
    const selected = new Set(draft.map((catalog) => catalog.tagId));
    return artworks
      .filter((artwork) => {
        if (artwork.publicationStatus !== "published" || artwork.availability !== "available") return false;
        const artworkTagIds = artworkTags.filter((link) => link.artwork_id === artwork.id).map((link) => link.tag_id);
        return !artworkTagIds.some((tagId) => selected.has(tagId));
      })
      .sort((first, second) => (first.title || first.slug).localeCompare(second.title || second.slug, "pl", { sensitivity: "base", numeric: true }));
  }, [artworks, artworkTags, draft]);

  function moveTag(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= draft.length) return;
    setDraft((current) => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function removeTag(tagId: string) {
    setDraft((current) => current.filter((catalog) => catalog.tagId !== tagId));
  }

  function toggleExpanded(tagId: string) {
    setExpandedTags((current) => {
      const next = new Set(current);
      if (next.has(tagId)) next.delete(tagId);
      else next.add(tagId);
      return next;
    });
  }

  function setLabel(tagId: string, label: string) {
    setDraft((current) => current.map((catalog) => catalog.tagId === tagId ? { ...catalog, label } : catalog));
  }

  function toggleVisibility(artworkId: string, tagId: string) {
    const key = visibilityKey(artworkId, tagId);
    setVisibility((current) => ({ ...current, [key]: current[key] === false }));
  }

  async function persistCatalogs(nextDraft: CatalogDraft[]) {
    onClearMessages();
    if (!supabase) {
      onError("Brak konfiguracji Supabase.");
      return;
    }

    setBusy(true);
    try {
      const currentTagIds = nextDraft.map((catalog) => catalog.tagId);
      const removedTagIds = catalogConfigs
        .map((config) => config.tag_id)
        .filter((tagId) => !currentTagIds.includes(tagId));

      if (nextDraft.length) {
        const { error } = await supabase.from("catalog_tags").upsert(
          nextDraft.map((catalog, index) => ({
            tag_id: catalog.tagId,
            label: catalog.label.trim() || null,
            sort_order: index,
          })),
          { onConflict: "tag_id" },
        );
        if (error) throw error;
      }

      if (removedTagIds.length) {
        const { error } = await supabase.from("catalog_tags").delete().in("tag_id", removedTagIds);
        if (error) throw error;
      }

      const selected = new Set(currentTagIds);
      const visibilityRows = artworkTags
        .filter((link) => selected.has(link.tag_id))
        .map((link) => ({
          artwork_id: link.artwork_id,
          tag_id: link.tag_id,
          is_visible: visibility[visibilityKey(link.artwork_id, link.tag_id)] !== false,
        }));

      if (visibilityRows.length) {
        const { error } = await supabase.from("artwork_tags").upsert(visibilityRows, { onConflict: "artwork_id,tag_id" });
        if (error) throw error;
      }

      await revalidateArtworkCatalog();
      onNotice("Katalogi zapisano.");
      await onSaved();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : "Nie udało się zapisać katalogów.");
    } finally {
      setBusy(false);
    }
  }

  function saveCatalogs() {
    void persistCatalogs(draft);
  }

  function uniqueTagName(base: string) {
    const trimmed = base.trim() || "Katalog";
    let candidate = trimmed;
    let suffix = 2;
    while (existingTagNames.has(candidate.toLocaleLowerCase("pl"))) {
      candidate = `${trimmed} (${suffix})`;
      suffix += 1;
    }
    return candidate;
  }

  function beginCreateCatalog() {
    setOutsideOpen(true);
    setCreatingCatalog(true);
    setNewCatalogName("");
    setSelectedOutsideIds(new Set(outsideCatalogArtworks.map((artwork) => artwork.id)));
  }

  function cancelCreateCatalog() {
    setCreatingCatalog(false);
    setNewCatalogName("");
    setSelectedOutsideIds(new Set());
  }

  function toggleOutsideSelection(artworkId: string) {
    setSelectedOutsideIds((current) => {
      const next = new Set(current);
      if (next.has(artworkId)) next.delete(artworkId);
      else next.add(artworkId);
      return next;
    });
  }

  async function createCatalogFromSelectedWorks() {
    const name = newCatalogName.trim();
    const selectedIds = outsideCatalogArtworks.filter((artwork) => selectedOutsideIds.has(artwork.id)).map((artwork) => artwork.id);
    if (!name || !selectedIds.length) return;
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
    setBusy(true);
    try {
      const tagName = uniqueTagName(name);
      const { data: createdTag, error: tagError } = await supabase
        .from("tags")
        .insert({ name: tagName })
        .select("id")
        .single();
      if (tagError) throw tagError;

      const tagId = String(createdTag.id);
      const { error: linkError } = await supabase.from("artwork_tags").insert(
        selectedIds.map((artwork_id) => ({ artwork_id, tag_id: tagId, is_visible: true })),
      );
      if (linkError) {
        await supabase.from("tags").delete().eq("id", tagId);
        throw linkError;
      }

      const nextDraft = [...draft, { tagId, label: name }];
      setDraft(nextDraft);
      setCreatingCatalog(false);
      setNewCatalogName("");
      setSelectedOutsideIds(new Set());
      await persistCatalogs(nextDraft);
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : "Nie udało się utworzyć katalogu.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="admin-catalogs">
      <div className="admin-section-title">
        <h2>Katalogi publiczne</h2>
        <button className="button" type="button" disabled={busy} onClick={() => void saveCatalogs()}>
          {busy ? "Zapisuję…" : "Zapisz katalogi"}
        </button>
      </div>
      <p className="admin-help">
        Katalogi publiczne tworzysz z dostępnych dzieł spoza katalogów. Wybierz dzieła, podaj nazwę katalogu i zapisz. Domyślnie wszystkie dzieła w katalogu są widoczne — możesz ukryć pojedyncze prace. Dzieła bez wymiaru są pomijane i oznaczone jako wyszarzone.
      </p>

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
          {!creatingCatalog ? (
            <div className="admin-catalog-actions">
              <button
                className="admin-button"
                type="button"
                disabled={busy || !outsideCatalogArtworks.length}
                title={!outsideCatalogArtworks.length ? "Brak dostępnych dzieł poza katalogami" : undefined}
                onClick={beginCreateCatalog}
              >
                Utwórz katalog
              </button>
            </div>
          ) : null}
        </header>
        <div id="catalog-outside-panel" className="admin-catalog-panel">
          {outsideOpen ? (
            <div className="admin-catalog-works">
              {creatingCatalog ? (
                <div className="admin-catalog-create">
                  <label className="admin-field">Nazwa katalogu
                    <input required value={newCatalogName} disabled={busy} onChange={(event) => setNewCatalogName(event.target.value)} placeholder="np. Pejzaż" />
                  </label>
                  <p className="admin-help">Zaznacz dzieła, które mają wejść do katalogu. Wszystkie są zaznaczone domyślnie.</p>
                  <div className="admin-form-actions">
                    <button className="button" type="button" disabled={busy || !newCatalogName.trim() || selectedOutsideIds.size === 0} onClick={() => void createCatalogFromSelectedWorks()}>Utwórz katalog</button>
                    <button className="admin-button" type="button" disabled={busy} onClick={cancelCreateCatalog}>Anuluj</button>
                  </div>
                </div>
              ) : (
                <p className="admin-help">Dostępne, opublikowane dzieła, których żaden z wybranych tagów nie obejmuje.</p>
              )}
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
                    {creatingCatalog ? (
                      <label className="admin-check admin-catalog-visibility">
                        <input
                          type="checkbox"
                          checked={selectedOutsideIds.has(artwork.id)}
                          disabled={busy}
                          onChange={() => toggleOutsideSelection(artwork.id)}
                        />
                        Dodaj
                      </label>
                    ) : null}
                  </article>
                );
              }) : <p className="admin-help">Wszystkie dostępne dzieła są uwzględnione w katalogach.</p>}
            </div>
          ) : null}
        </div>
      </section>

      {draft.length ? draft.map((catalog, index) => {
        const tag = tagById.get(catalog.tagId);
        const taggedArtworks = artworksByTag.get(catalog.tagId) ?? [];
        const visibleCount = taggedArtworks.filter((artwork) => {
          const visible = visibility[visibilityKey(artwork.id, catalog.tagId)] !== false;
          const dimensions = parseArtworkDimensions(artwork.size);
          const hasDimensions = dimensions.width > 0 && dimensions.height > 0;
          return visible
            && hasDimensions
            && artwork.publicationStatus === "published"
            && Boolean(artwork.title)
            && Boolean(artwork.thumbnail);
        }).length;
        const isOpen = expandedTags.has(catalog.tagId);
        return (
          <section className="admin-catalog-block" key={catalog.tagId}>
            <header className="admin-catalog-block-header">
              <div className="admin-catalog-heading-wrap">
                <button
                  type="button"
                  className="admin-catalog-chevron-button"
                  aria-expanded={isOpen}
                  aria-controls={`catalog-panel-${catalog.tagId}`}
                  onClick={() => toggleExpanded(catalog.tagId)}
                  aria-label={isOpen ? `Zwiń katalog ${index + 1}` : `Rozwiń katalog ${index + 1}`}
                >
                  <span className="admin-catalog-chevron" aria-hidden="true">{isOpen ? "▾" : "▸"}</span>
                </button>
                <div className="admin-catalog-heading">
                  <span className="eyebrow">Katalog {index + 1}</span>
                  <input
                    className="admin-catalog-name-input"
                    value={catalog.label}
                    onChange={(event) => setLabel(catalog.tagId, event.target.value)}
                    placeholder={displayName(tag?.name ?? "")}
                    aria-label={`Nazwa katalogu ${index + 1}`}
                  />
                  <span className="admin-catalog-count">{visibleWorksLabel(visibleCount)}</span>
                </div>
              </div>
              <div className="admin-catalog-actions">
                <button className="admin-button" type="button" disabled={busy || index === 0} onClick={() => moveTag(index, -1)} aria-label={`Przenieś katalog ${index + 1} wyżej`}>↑</button>
                <button className="admin-button" type="button" disabled={busy || index === draft.length - 1} onClick={() => moveTag(index, 1)} aria-label={`Przenieś katalog ${index + 1} niżej`}>↓</button>
                <button className="admin-button admin-danger" type="button" disabled={busy} onClick={() => removeTag(catalog.tagId)}>Usuń katalog</button>
              </div>
            </header>
            <div id={`catalog-panel-${catalog.tagId}`} className="admin-catalog-panel">
              {isOpen ? <div className="admin-catalog-works">
              {taggedArtworks.length ? taggedArtworks.map((artwork) => {
                const key = visibilityKey(artwork.id, catalog.tagId);
                const visible = visibility[key] !== false;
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
                      <small>{artwork.size || "Brak wymiaru"}{!published ? " · nieopublikowane" : ""}</small>
                    </div>
                    {missingSize ? <span className="admin-catalog-badge">Brak wymiaru — pominięte</span> : null}
                    <label className="admin-check admin-catalog-visibility">
                      <input
                        type="checkbox"
                        checked={visible}
                        disabled={busy || missingSize}
                        onChange={() => toggleVisibility(artwork.id, catalog.tagId)}
                      />
                      Widoczne
                    </label>
                  </article>
                );
              }) : <p className="admin-help">Brak dzieł z tym tagiem.</p>}
                </div> : null}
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
