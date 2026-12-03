"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type ArtworkOption = { id: string; title: string | null; slug: string; publication_status?: string };
type FeatureRow = { artwork_id: string; sort_order: number; created_at: string };

export function AdminLandingFeatured({ artworks }: { artworks: ArtworkOption[] }) {
  const supabase = createSupabaseBrowserClient();
  const [rows, setRows] = useState<FeatureRow[]>([]);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from("landing_featured_artworks")
      .select("artwork_id,sort_order,created_at")
      .order("sort_order")
      .order("created_at");
    if (error) { setMessage(error.message); return; }
    setRows((data ?? []) as unknown as FeatureRow[]);
  }, [supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const selected = useMemo(() => rows.map((row) => ({
    row,
    artwork: artworks.find((artwork) => artwork.id === row.artwork_id),
  })), [rows, artworks]);

  const candidates = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("pl");
    return artworks
      .filter((artwork) => !rows.some((row) => row.artwork_id === artwork.id))
      .filter((artwork) => !query || `${artwork.title ?? ""} ${artwork.slug}`.toLocaleLowerCase("pl").includes(query))
      .slice(0, 12);
  }, [artworks, rows, search]);

  async function add(artworkId: string) {
    if (!supabase || rows.some((row) => row.artwork_id === artworkId)) return;
    setBusy(true); setMessage("");
    const nextOrder = rows.reduce((max, row) => Math.max(max, row.sort_order), -10) + 10;
    const { error } = await supabase.from("landing_featured_artworks").insert({ artwork_id: artworkId, sort_order: nextOrder });
    if (error) setMessage(error.message);
    else { setSearch(""); await load(); }
    setBusy(false);
  }

  async function remove(artworkId: string) {
    if (!supabase) return;
    setBusy(true); setMessage("");
    const { error } = await supabase.from("landing_featured_artworks").delete().eq("artwork_id", artworkId);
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
    const { error } = await supabase.from("landing_featured_artworks").upsert(
      next.map((row, position) => ({ artwork_id: row.artwork_id, sort_order: position * 10 })),
      { onConflict: "artwork_id" },
    );
    if (error) setMessage(error.message);
    else await load();
    setBusy(false);
  }

  return <div className="admin-columns">
    <div className="admin-form admin-editor">
      <h2>Kolejka na stronie głównej</h2>
      <p className="admin-help">Pierwsze trzy dzieła trafiają do sekcji „Kolekcja”. Pozostałe tworzą kolejność rezerwową. Na stronie pokazują się tylko opublikowane dzieła. Gdy kolejka jest pusta, strona pokazuje trzy największe dzieła.</p>
      {message && <p className="admin-error" role="status">{message}</p>}
      <div className="admin-list">
        {selected.map(({ row, artwork }, index) => <article className="admin-row admin-featured-row" key={row.artwork_id}>
          <span className="admin-featured-order">{index + 1}.</span>
          <div>
            <strong>{artwork?.title || row.artwork_id}</strong>
            <small>{artwork?.slug || "brak dzieła"} · {artwork?.publication_status || "brak statusu"}{index < 3 ? " · widoczne" : " · kolejka"}</small>
          </div>
          <div className="admin-featured-actions">
            <button type="button" className="admin-button" disabled={busy || index === 0} aria-label="Przesuń wyżej" onClick={() => void move(index, -1)}>↑</button>
            <button type="button" className="admin-button" disabled={busy || index === selected.length - 1} aria-label="Przesuń niżej" onClick={() => void move(index, 1)}>↓</button>
            <button type="button" className="admin-button admin-danger" disabled={busy} onClick={() => void remove(row.artwork_id)}>Usuń</button>
          </div>
        </article>)}
        {!selected.length && <p className="admin-help">Brak ręcznej kolejki. Wybierz dzieła po prawej.</p>}
      </div>
    </div>
    <div className="admin-form admin-editor">
      <h2>Dodaj dzieło</h2>
      <label className="admin-field">Szukaj po nazwie<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tytuł lub slug" /></label>
      <div className="admin-list">
        {candidates.map((artwork) => <article className="admin-row admin-featured-row" key={artwork.id}>
          <div><strong>{artwork.title || artwork.slug}</strong><small>{artwork.slug} · {artwork.publication_status || "brak statusu"}</small></div>
          <button type="button" className="admin-button" disabled={busy} onClick={() => void add(artwork.id)}>Dodaj</button>
        </article>)}
        {!candidates.length && <p className="admin-help">Brak dzieł pasujących do wyszukiwania.</p>}
      </div>
    </div>
  </div>;
}
