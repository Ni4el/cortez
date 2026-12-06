"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type ArtworkOption = {
  id: string;
  title: string | null;
  slug: string;
  availability?: string;
  publication_status?: string;
};
type QueueRow = { artwork_id: string; position: number; created_at: string };
type Settings = { interval_days: number; max_batch: number; next_run_at: string | null };

export function AdminPublishQueue({ artworks }: { artworks: ArtworkOption[] }) {
  const supabase = createSupabaseBrowserClient();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [queue, setQueue] = useState<QueueRow[]>([]);
  const [intervalDays, setIntervalDays] = useState("14");
  const [maxBatch, setMaxBatch] = useState("1");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    if (!supabase) return;
    const [settingsResult, queueResult] = await Promise.all([
      supabase.from("artwork_publish_settings").select("interval_days,max_batch,next_run_at").eq("id", true).single(),
      supabase.from("artwork_publish_queue").select("artwork_id,position,created_at").order("position"),
    ]);
    if (settingsResult.error || queueResult.error) {
      setMessage(settingsResult.error?.message ?? queueResult.error?.message ?? "Błąd odczytu kolejki.");
      return;
    }
    const loaded = settingsResult.data as Settings;
    setSettings(loaded);
    setIntervalDays(String(loaded.interval_days));
    setMaxBatch(String(loaded.max_batch));
    setQueue((queueResult.data ?? []) as QueueRow[]);
  }, [supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const selected = useMemo(() => queue.map((row) => ({
    row,
    artwork: artworks.find((artwork) => artwork.id === row.artwork_id),
  })), [queue, artworks]);

  const candidates = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("pl");
    return artworks
      .filter((artwork) => artwork.publication_status === "draft")
      .filter((artwork) => !queue.some((row) => row.artwork_id === artwork.id))
      .filter((artwork) => !query || `${artwork.title ?? ""} ${artwork.slug}`.toLocaleLowerCase("pl").includes(query))
      .slice(0, 12);
  }, [artworks, queue, search]);

  async function saveSettings() {
    if (!supabase) return;
    const days = Number(intervalDays);
    const batch = Number(maxBatch);
    if (!Number.isInteger(days) || days < 1 || days > 365 || !Number.isInteger(batch) || batch < 1 || batch > 100) {
      setMessage("Interwał musi wynosić 1–365 dni, a limit partii 1–100 dzieł.");
      return;
    }
    setBusy(true); setMessage("");
    const { error } = await supabase.from("artwork_publish_settings").update({ interval_days: days, max_batch: batch }).eq("id", true);
    if (error) setMessage(error.message);
    else { setMessage("Ustawienia kolejki zapisano."); await load(); }
    setBusy(false);
  }

  async function add(artworkId: string) {
    if (!supabase || queue.some((row) => row.artwork_id === artworkId)) return;
    setBusy(true); setMessage("");
    const nextPosition = queue.reduce((max, row) => Math.max(max, row.position), -1) + 1;
    const { error } = await supabase.from("artwork_publish_queue").insert({ artwork_id: artworkId, position: nextPosition });
    if (error) setMessage(error.message);
    else { setSearch(""); await load(); }
    setBusy(false);
  }

  async function remove(artworkId: string) {
    if (!supabase) return;
    setBusy(true); setMessage("");
    const { error } = await supabase.from("artwork_publish_queue").delete().eq("artwork_id", artworkId);
    if (error) setMessage(error.message); else await load();
    setBusy(false);
  }

  async function move(index: number, direction: -1 | 1) {
    if (!supabase) return;
    const target = index + direction;
    if (target < 0 || target >= queue.length) return;
    const next = [...queue];
    [next[index], next[target]] = [next[target], next[index]];
    setBusy(true); setMessage("");
    const { error } = await supabase.from("artwork_publish_queue").upsert(
      next.map((row, position) => ({ artwork_id: row.artwork_id, position })),
      { onConflict: "artwork_id" },
    );
    if (error) setMessage(error.message); else await load();
    setBusy(false);
  }

  function warning(artwork?: ArtworkOption) {
    if (!artwork || artwork.availability === "available") return null;
    return <span className="admin-publish-warning" title="Dzieło nie ma statusu available. Zostanie opublikowane bez zmiany availability."><TriangleAlert size={17} aria-label="Dzieło nie ma statusu available" /></span>;
  }

  return <div className="admin-columns">
    <div className="admin-form admin-editor">
      <h2>Kolejka publikacji</h2>
      <p className="admin-help">Przy każdym udostępnieniu losowana jest liczba dzieł od 1 do wartości „Do”. Pierwsza publikacja nastąpi po ustawionym interwale. Kolejka zmienia tylko status publikacji, nie zmienia availability.</p>
      {settings && <p className="admin-help">Kolejka: {queue.length} dzieł. Interwał: {settings.interval_days} dni. Limit partii: {settings.max_batch}.</p>}
      {message && <p className="admin-error" role="status">{message}</p>}
      <div className="admin-field-grid">
        <label className="admin-field">Interwał (dni)<input type="number" min={1} max={365} value={intervalDays} onChange={(event) => setIntervalDays(event.target.value)} /></label>
        <label className="admin-field">Do ilu dzieł na jedno udostępnienie<input type="number" min={1} max={100} value={maxBatch} onChange={(event) => setMaxBatch(event.target.value)} /></label>
      </div>
      <button type="button" className="button" disabled={busy} onClick={() => void saveSettings()}>Zapisz ustawienia</button>
      <div className="admin-list">
        {selected.map(({ row, artwork }, index) => <article className="admin-row admin-featured-row" key={row.artwork_id}>
          <span className="admin-featured-order">{index + 1}.</span>
          <div>
            <strong>{warning(artwork)}{artwork?.title || row.artwork_id}</strong>
            <small>{artwork?.slug || "brak dzieła"} · {artwork?.publication_status || "brak statusu"} · availability: {artwork?.availability || "brak"}</small>
          </div>
          <div className="admin-featured-actions">
            <button type="button" className="admin-button" disabled={busy || index === 0} aria-label="Przesuń wyżej" onClick={() => void move(index, -1)}>↑</button>
            <button type="button" className="admin-button" disabled={busy || index === selected.length - 1} aria-label="Przesuń niżej" onClick={() => void move(index, 1)}>↓</button>
            <button type="button" className="admin-button admin-danger" disabled={busy} onClick={() => void remove(row.artwork_id)}>Usuń</button>
          </div>
        </article>)}
        {!selected.length && <p className="admin-help">Kolejka jest pusta.</p>}
      </div>
    </div>
    <div className="admin-form admin-editor">
      <h2>Dodaj dzieło draft</h2>
      <label className="admin-field">Szukaj po nazwie<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tytuł lub slug" /></label>
      <div className="admin-list">
        {candidates.map((artwork) => <article className="admin-row admin-featured-row" key={artwork.id}>
          <div><strong>{warning(artwork)}{artwork.title || artwork.slug}</strong><small>{artwork.slug} · availability: {artwork.availability || "brak"}</small></div>
          <button type="button" className="admin-button" disabled={busy} onClick={() => void add(artwork.id)}>Dodaj</button>
        </article>)}
        {!candidates.length && <p className="admin-help">Brak dzieł draft pasujących do wyszukiwania.</p>}
      </div>
    </div>
  </div>;
}
