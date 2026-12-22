"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AdminHoverImage } from "@/components/admin-hover-image";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type AdminFramedArtwork = {
  id: string;
  slug: string;
  title?: string;
  frame?: boolean;
  publicationStatus: string;
  thumbnail?: { src: string; alt: string; width: number; height: number };
};

type FramedRow = { artwork_id: string; sort_order: number; created_at: string };
type FrameFilter = "all" | "framed" | "unframed";

const candidateLimit = 20;

export function AdminFramedGallery({ artworks }: { artworks: AdminFramedArtwork[] }) {
  const supabase = createSupabaseBrowserClient();
  const [rows, setRows] = useState<FramedRow[]>([]);
  const [search, setSearch] = useState("");
  const [frameFilter, setFrameFilter] = useState<FrameFilter>("framed");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from("framed_gallery_artworks")
      .select("artwork_id,sort_order,created_at")
      .order("sort_order")
      .order("created_at");
    if (error) { setMessage(error.message); return; }
    setRows((data ?? []) as FramedRow[]);
  }, [supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const artworksById = useMemo(() => new Map(artworks.map((artwork) => [artwork.id, artwork])), [artworks]);

  const selected = useMemo(() => rows.map((row) => ({
    row,
    artwork: artworksById.get(row.artwork_id),
  })), [rows, artworksById]);

  const candidates = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("pl");
    return [...artworks]
      .filter((artwork) => !rows.some((row) => row.artwork_id === artwork.id))
      .filter((artwork) => {
        if (frameFilter === "framed") return artwork.frame === true;
        if (frameFilter === "unframed") return artwork.frame !== true;
        return true;
      })
      .filter((artwork) => !query || `${artwork.title ?? ""} ${artwork.slug}`.toLocaleLowerCase("pl").includes(query))
      .sort((first, second) => (first.title || first.slug).localeCompare(second.title || second.slug, "pl", { sensitivity: "base", numeric: true }));
  }, [artworks, rows, search, frameFilter]);

  const visibleCandidates = candidates.slice(0, candidateLimit);

  async function add(artworkId: string) {
    if (!supabase || rows.some((row) => row.artwork_id === artworkId)) return;
    setBusy(true); setMessage("");
    const nextOrder = rows.reduce((max, row) => Math.max(max, row.sort_order), -10) + 10;
    const { error } = await supabase.from("framed_gallery_artworks").insert({ artwork_id: artworkId, sort_order: nextOrder });
    if (error) setMessage(error.message);
    else await load();
    setBusy(false);
  }

  async function remove(artworkId: string) {
    if (!supabase) return;
    setBusy(true); setMessage("");
    const { error } = await supabase.from("framed_gallery_artworks").delete().eq("artwork_id", artworkId);
    if (error) setMessage(error.message); else await load();
    setBusy(false);
  }

  async function move(index: number, direction: -1 | 1) {
    if (!supabase) return;
    const target = index + direction;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows];
    [next[index], next[target]] = [next[target], next[index]];
    setBusy(true); setMessage("");
    const { error } = await supabase.from("framed_gallery_artworks").upsert(
      next.map((row, position) => ({ artwork_id: row.artwork_id, sort_order: position * 10 })),
      { onConflict: "artwork_id" },
    );
    if (error) setMessage(error.message);
    else await load();
    setBusy(false);
  }

  return <div className="admin-columns">
    <div className="admin-form admin-editor">
      <h2>Propozycje obrazów w ramie — zdjęcia na stronie</h2>
      <p className="admin-help">Zdjęcia wybranych dzieł pojawią się na stronie „Propozycje obrazów w ramie” w tej kolejności. Na stronie pokazują się tylko opublikowane dzieła z dodanym zdjęciem.</p>
      {message && <p className="admin-error" role="status">{message}</p>}
      <div className="admin-list">
        {selected.map(({ row, artwork }, index) => {
          const title = artwork?.title || artwork?.slug || row.artwork_id;
          return <article className="admin-row admin-featured-row" key={row.artwork_id}>
            <span className="admin-featured-order">{index + 1}.</span>
            {artwork?.thumbnail ? (
              <AdminHoverImage
                src={artwork.thumbnail.src}
                alt={`Podgląd: ${title}`}
                width={artwork.thumbnail.width}
                height={artwork.thumbnail.height}
                sizes="56px"
              />
            ) : null}
            <div>
              <strong>{title}</strong>
              <small>{artwork?.slug || "brak dzieła"} · {artwork?.frame ? "w ramie" : "bez ramy"} · {artwork?.publicationStatus || "brak statusu"}</small>
            </div>
            <div className="admin-featured-actions">
              <button type="button" className="admin-button" disabled={busy || index === 0} aria-label="Przesuń wyżej" onClick={() => void move(index, -1)}>↑</button>
              <button type="button" className="admin-button" disabled={busy || index === selected.length - 1} aria-label="Przesuń niżej" onClick={() => void move(index, 1)}>↓</button>
              <button type="button" className="admin-button admin-danger" disabled={busy} onClick={() => void remove(row.artwork_id)}>Usuń</button>
            </div>
          </article>;
        })}
        {!selected.length && <p className="admin-help">Brak zdjęć na tej stronie. Wybierz dzieła po prawej.</p>}
      </div>
    </div>

    <div className="admin-form admin-editor">
      <h2>Dodaj zdjęcie dzieła</h2>
      <label className="admin-field">Szukaj po nazwie
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tytuł lub slug" />
      </label>
      <label className="admin-field">Rama przy wyborze
        <select value={frameFilter} onChange={(event) => setFrameFilter(event.target.value as FrameFilter)}>
          <option value="framed">Tylko obrazy w ramie</option>
          <option value="all">Wszystkie obrazy</option>
          <option value="unframed">Tylko obrazy bez ramy</option>
        </select>
      </label>
      <div className="admin-list">
        {visibleCandidates.map((artwork) => {
          const title = artwork.title || artwork.slug;
          return <article className="admin-row admin-featured-row" key={artwork.id}>
            {artwork.thumbnail ? (
              <AdminHoverImage
                src={artwork.thumbnail.src}
                alt={`Podgląd: ${title}`}
                width={artwork.thumbnail.width}
                height={artwork.thumbnail.height}
                sizes="56px"
              />
            ) : null}
            <div>
              <strong>{title}</strong>
              <small>{artwork.slug} · {artwork.frame ? "w ramie" : "bez ramy"} · {artwork.publicationStatus === "published" ? "opublikowane" : artwork.publicationStatus || "brak statusu"}{artwork.thumbnail ? "" : " · brak zdjęcia"}</small>
            </div>
            <button type="button" className="admin-button" disabled={busy || !artwork.thumbnail} onClick={() => void add(artwork.id)}>Dodaj</button>
          </article>;
        })}
        {!visibleCandidates.length && <p className="admin-help">Brak dzieł pasujących do wyszukiwania i filtra.</p>}
      </div>
      {candidates.length > visibleCandidates.length ? <p className="admin-help">Pokazano pierwsze {visibleCandidates.length} z {candidates.length} wyników — doprecyzuj wyszukiwanie lub filtr.</p> : null}
    </div>
  </div>;
}
