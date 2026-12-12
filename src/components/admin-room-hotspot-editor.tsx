"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import type { HotspotPoint, MediaAsset } from "@/lib/catalog";
import { isValidHotspotPolygon, parseHotspotPoints, pointsToSvg } from "@/lib/room-hotspots";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type ArtworkOption = {
  id: string;
  slug: string;
  title: string | null;
  isPublished: boolean;
};

type RoomTargetOption = {
  id: string;
  slug: string;
  label: string | null;
};

type ViewTargetOption = {
  id: string;
  slug: string;
  label: string | null;
  artworkTitle?: string | null;
};

type HotspotRow = {
  id: string;
  room_id: string;
  kind: "artwork" | "room";
  points: HotspotPoint[];
  accessible_label: string;
  artwork_id: string | null;
  target_room_id: string | null;
  created_at: string;
};

type Props = {
  roomId: string;
  roomLabel: string;
  image: MediaAsset;
  artworks: ArtworkOption[];
  views: ViewTargetOption[];
  targetRooms: RoomTargetOption[];
  onClose: () => void;
};

function isHotspotRow(value: unknown): value is Omit<HotspotRow, "points"> & { points: unknown } {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === "string"
    && typeof row.room_id === "string"
    && (row.kind === "artwork" || row.kind === "room")
    && typeof row.accessible_label === "string";
}

function clampPercent(value: number) {
  return Math.max(0, Math.min(100, Math.round(value * 100) / 100));
}

export function AdminRoomHotspotEditor({ roomId, roomLabel, image, artworks, views, targetRooms, onClose }: Props) {
  const supabase = createSupabaseBrowserClient();
  const stageRef = useRef<HTMLDivElement>(null);
  const [hotspots, setHotspots] = useState<HotspotRow[]>([]);
  const [targetKind, setTargetKind] = useState<"view" | "room">(() => views.length ? "view" : "room");
  const [selectedViewId, setSelectedViewId] = useState("");
  const [selectedRoomId, setSelectedRoomId] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftPoints, setDraftPoints] = useState<HotspotPoint[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadHotspots = useCallback(async () => {
    if (!supabase) {
      setError("Brak konfiguracji Supabase.");
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error: loadError } = await supabase
      .from("room_hotspots")
      .select("*")
      .eq("room_id", roomId)
      .order("created_at");
    if (loadError) {
      setError(loadError.message);
      setHotspots([]);
    } else {
      const parsed = (data ?? []).flatMap((row) => {
        if (!isHotspotRow(row)) return [];
        const points = parseHotspotPoints(row.points);
        if (!points) return [];
        return [{ ...row, points } as HotspotRow];
      });
      setHotspots(parsed);
      setError("");
    }
    setLoading(false);
  }, [roomId, supabase]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => { void loadHotspots(); }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [loadHotspots]);

  function startNewHotspot() {
    if (targetKind === "view" && !views.some((view) => view.id === selectedViewId)) {
      setError("Wybierz widok przypisany do tego pomieszczenia.");
      return;
    }
    if (targetKind === "room" && !targetRooms.some((room) => room.id === selectedRoomId)) {
      setError("Wybierz opublikowaną salę podrzędną.");
      return;
    }
    setError("");
    setNotice("");
    setEditingId(null);
    setDraftPoints([]);
    setIsDrawing(true);
  }

  function startEditingHotspot(hotspot: HotspotRow) {
    if (hotspot.kind !== "room" || !hotspot.target_room_id) return;
    const view = views.find((candidate) => candidate.id === hotspot.target_room_id);
    const room = targetRooms.find((candidate) => candidate.id === hotspot.target_room_id);
    if (view) {
      setTargetKind("view");
      setSelectedViewId(view.id);
    } else if (room) {
      setTargetKind("room");
      setSelectedRoomId(room.id);
    } else {
      return;
    }
    setEditingId(hotspot.id);
    setDraftPoints([]);
    setIsDrawing(true);
    setError("");
    setNotice("Kliknij cztery narożniki nowego obszaru. Dotychczasowy obrys pozostanie widoczny jako podgląd.");
  }

  function cancelDrawing() {
    setIsDrawing(false);
    setEditingId(null);
    setDraftPoints([]);
    setError("");
    setNotice("");
  }

  function addPoint(event: ReactMouseEvent<HTMLDivElement>) {
    if (!isDrawing || draftPoints.length >= 4) return;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    const point = {
      x: clampPercent(((event.clientX - rect.left) / rect.width) * 100),
      y: clampPercent(((event.clientY - rect.top) / rect.height) * 100),
    };
    setDraftPoints((current) => [...current, point]);
    setError("");
  }

  async function saveHotspot() {
    if (!supabase) return;
    const viewTarget = targetKind === "view"
      ? views.find((view) => view.id === selectedViewId)
      : undefined;
    const roomTarget = targetKind === "room"
      ? targetRooms.find((room) => room.id === selectedRoomId)
      : undefined;
    if ((targetKind === "view" && !viewTarget) || (targetKind === "room" && !roomTarget)) {
      setError(targetKind === "view" ? "Wybierz widok przypisany do tego pomieszczenia." : "Wybierz opublikowaną salę podrzędną.");
      return;
    }
    if (!isValidHotspotPolygon(draftPoints)) {
      setError("Zaznacz cztery różne narożniki, tworzące wypukły obszar. Klikaj je po kolei wokół obrazu.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    const payload = {
      points: draftPoints,
      accessible_label: viewTarget
        ? `Otwórz widok: ${viewTarget.label || viewTarget.slug}`
        : `Przejdź do sali: ${roomTarget?.label || roomTarget?.slug}`,
      kind: "room" as const,
      artwork_id: null,
      target_room_id: (viewTarget ?? roomTarget)?.id ?? null,
    };
    try {
      const result = editingId
        ? await supabase.from("room_hotspots").update(payload).eq("id", editingId).eq("room_id", roomId)
        : await supabase.from("room_hotspots").insert({
            ...payload,
            room_id: roomId,
          });
      if (result.error) throw result.error;
      setNotice(editingId ? "Obszar kliknięcia zaktualizowano." : "Obszar kliknięcia dodano.");
      setIsDrawing(false);
      setEditingId(null);
      setDraftPoints([]);
      await loadHotspots();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Nie udało się zapisać obszaru kliknięcia.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteHotspot(hotspot: HotspotRow) {
    if (!supabase || !window.confirm("Usunąć ten obszar kliknięcia?")) return;
    setSaving(true);
    setError("");
    setNotice("");
    const { error: deleteError } = await supabase.from("room_hotspots").delete().eq("id", hotspot.id).eq("room_id", roomId);
    if (deleteError) setError(deleteError.message);
    else {
      setNotice("Obszar kliknięcia usunięto.");
      await loadHotspots();
    }
    setSaving(false);
  }

  const artworkForHotspot = (hotspot: HotspotRow) => hotspot.artwork_id
    ? artworks.find((artwork) => artwork.id === hotspot.artwork_id)
    : undefined;
  const viewForHotspot = (hotspot: HotspotRow) => hotspot.kind === "room" && hotspot.target_room_id
    ? views.find((view) => view.id === hotspot.target_room_id)
    : undefined;
  const roomForHotspot = (hotspot: HotspotRow) => hotspot.kind === "room" && hotspot.target_room_id
    ? targetRooms.find((room) => room.id === hotspot.target_room_id)
    : undefined;
  const editableHotspots = hotspots.filter((hotspot) => hotspot.kind === "room" && (viewForHotspot(hotspot) || roomForHotspot(hotspot)));
  const legacyHotspots = hotspots.filter((hotspot) => hotspot.kind === "artwork" && artworkForHotspot(hotspot));

  return (
    <section className="admin-hotspot-editor" aria-labelledby="admin-hotspot-title">
      <header className="admin-hotspot-editor-header">
        <div>
          <p className="eyebrow">Interaktywna galeria</p>
          <h3 id="admin-hotspot-title">Punkty na grafice: {roomLabel}</h3>
          <p className="admin-help">Kliknij cztery narożniki ramy po kolei. Hotspot może otwierać widok dzieła albo prowadzić do innej sali.</p>
        </div>
        <button className="admin-button" type="button" onClick={onClose}>Zamknij</button>
      </header>

      <div className="admin-hotspot-controls">
        <label className="admin-field">
          Cel punktu
          <select value={targetKind} onChange={(event) => setTargetKind(event.target.value as "view" | "room")} disabled={isDrawing || saving}>
            <option value="view">Widok — otwórz widok dzieła</option>
            <option value="room" disabled={!targetRooms.length}>Sala podrzędna — przejdź do sali</option>
          </select>
        </label>
        {targetKind === "view" ? (
          <label className="admin-field">
            Widok
            <select value={selectedViewId} onChange={(event) => setSelectedViewId(event.target.value)} disabled={isDrawing || saving}>
              <option value="">Wybierz widok przypisany do pomieszczenia</option>
              {views.map((view) => (
                <option key={view.id} value={view.id}>
                  {view.label || view.slug}{view.artworkTitle ? ` — ${view.artworkTitle}` : ""}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label className="admin-field">
            Sala podrzędna
            <select value={selectedRoomId} onChange={(event) => setSelectedRoomId(event.target.value)} disabled={isDrawing || saving}>
              <option value="">Wybierz opublikowaną salę</option>
              {targetRooms.map((room) => <option key={room.id} value={room.id}>{room.label || room.slug}</option>)}
            </select>
          </label>
        )}
        <button className="admin-button" type="button" onClick={startNewHotspot} disabled={isDrawing || saving}>
          + Dodaj hotspot
        </button>
        {isDrawing ? (
          <>
            <span className="admin-hotspot-progress">Punkty: {draftPoints.length}/4</span>
            <button className="admin-button" type="button" onClick={cancelDrawing} disabled={saving}>Anuluj</button>
            <button className="button" type="button" onClick={() => void saveHotspot()} disabled={saving || draftPoints.length !== 4}>
              {saving ? "Zapisuję…" : editingId ? "Zapisz narożniki" : "Zapisz obszar"}
            </button>
          </>
        ) : null}
      </div>

      {targetKind === "view" && !views.length ? <p className="admin-help">Brak widoków przypisanych do tego pomieszczenia. Najpierw dodaj widok w sekcji Pomieszczenia.</p> : null}
      {targetKind === "room" && !targetRooms.length ? <p className="admin-help">Brak pomieszczeń podrzędnych. Najpierw utwórz i opublikuj salę podrzędną.</p> : null}
      {error ? <p className="admin-error" role="alert">{error}</p> : null}
      {notice ? <p className="admin-notice" role="status">{notice}</p> : null}

      <div
        ref={stageRef}
        className={`admin-hotspot-stage${isDrawing ? " is-drawing" : ""}`}
        onClick={addPoint}
        aria-label={isDrawing ? "Kliknij kolejne cztery narożniki obrazu" : "Podgląd obrazu galerii"}
      >
        <Image src={image.src} alt={image.alt} width={image.width} height={image.height} unoptimized />
        <svg className="admin-hotspot-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {hotspots.map((hotspot) => (
            <polygon
              key={hotspot.id}
              className={`admin-hotspot-shape${hotspot.id === editingId ? " is-editing" : ""}`}
              points={pointsToSvg(hotspot.points)}
            />
          ))}
          {draftPoints.length > 1 ? (
            <polyline className="admin-hotspot-draft-line" points={pointsToSvg(draftPoints)} />
          ) : null}
          {draftPoints.length === 4 ? (
            <polygon className="admin-hotspot-draft-shape" points={pointsToSvg(draftPoints)} />
          ) : null}
          {draftPoints.map((point, index) => (
            <circle key={`${point.x}-${point.y}-${index}`} className="admin-hotspot-draft-point" cx={point.x} cy={point.y} r="0.8">
              <title>{`Punkt ${index + 1}`}</title>
            </circle>
          ))}
        </svg>
        {isDrawing ? <p className="admin-hotspot-instruction">Kliknij cztery narożniki ramy, kolejno dookoła obrazu.</p> : null}
      </div>

      <div className="admin-hotspot-list">
        <h4>Zapisane hotspoty ({editableHotspots.length + legacyHotspots.length})</h4>
        {loading ? <p>Ładowanie punktów…</p> : editableHotspots.length || legacyHotspots.length ? (
          <>
            {editableHotspots.map((hotspot) => {
              const view = viewForHotspot(hotspot);
              const room = roomForHotspot(hotspot);
              const label = view
                ? `${view.label || view.slug} → widok`
                : `${room?.label || room?.slug || hotspot.accessible_label} → sala`;
              return (
                <div className="admin-hotspot-row" key={hotspot.id}>
                  <span>{label}</span>
                  <button className="admin-button" type="button" onClick={() => startEditingHotspot(hotspot)} disabled={saving || isDrawing}>Zmień punkty</button>
                  <button className="admin-button admin-danger" type="button" onClick={() => void deleteHotspot(hotspot)} disabled={saving || isDrawing}>Usuń</button>
                </div>
              );
            })}
            {legacyHotspots.map((hotspot) => {
              const artwork = artworkForHotspot(hotspot);
              return (
                <div className="admin-hotspot-row" key={hotspot.id}>
                  <span>Dzieło (stary typ): {artwork?.title || artwork?.slug || hotspot.accessible_label}</span>
                  <button className="admin-button admin-danger" type="button" onClick={() => void deleteHotspot(hotspot)} disabled={saving || isDrawing}>Usuń</button>
                </div>
              );
            })}
          </>
        ) : <p>Brak zapisanych hotspotów.</p>}
      </div>
    </section>
  );
}
