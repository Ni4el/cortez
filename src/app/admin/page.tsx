"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { LayoutGrid, List, SlidersHorizontal } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { AdminCurrencySettings, AdminTranslations } from "@/components/admin-localization";
import { AdminAhg36 } from "@/components/admin-ahg36";
import { AdminLandingFeatured } from "@/components/admin-landing";
import { AdminFramedGallery } from "@/components/admin-framed-gallery";
import { AdminPublishQueue } from "@/components/admin-publish-queue";
import { AdminRoomHotspotEditor } from "@/components/admin-room-hotspot-editor";
import { AdminAnalytics } from "@/components/admin-analytics";
import { AdminCatalogs } from "@/components/admin-catalogs";
import { AdminHoverImage } from "@/components/admin-hover-image";
import { revalidateArtworkCatalog, revalidateExhibitions } from "@/app/admin/actions";
import { sortCurrencies } from "@/lib/locale-values";
import { artworkPlaces, availabilityLabels, formatPrice, type Artwork as CatalogArtwork } from "@/lib/catalog";
import { formatArtworkCount } from "@/lib/dimension-catalogs";
import { artworkFilterMissingValue, artworkFilterTextKeys, emptyArtworkFilters, filterArtworks, getArtworkFilterOptions, type ArtworkFilters } from "@/lib/artwork-filters";
import type { Database } from "@/lib/supabase/database.types";

type Row = Record<string, string | number | boolean | null | undefined>;
type Artwork = Row & { id: string; slug: string; title: string | null; image_id: string | null };
type AdminCatalogArtwork = CatalogArtwork & { raw: Artwork; publicationStatus: string };
type Tag = Row & { id: string; name: string };
type CatalogConfig = { id: string; tag_id: string | null; label: string | null; label_translations: Record<string, string> | null; sort_order: number };
type CatalogWork = { catalog_id: string; artwork_id: string; is_visible: boolean };
type Room = Row & { id: string; slug: string; label: string | null; parent_room_id: string | null; is_primary: boolean; kind: "room" | "view"; artwork_id: string | null };
type Exhibition = Row & { id: string; slug: string; title: string };
type Media = Row & { id: string; artwork_id: string | null; room_id: string | null; exhibition_id: string | null; storage_bucket: string; storage_path: string; role: string; width: number | null; height: number | null; alt_text: string | null; is_public: boolean };
type Author = Row & { id: string; slug: string; name: string };
type Reservation = {
  id: string;
  artwork_id: string;
  buyer_email: string;
  status: string;
  reserved_at: string;
  created_at: string;
  expires_at: string;
  locale: string | null;
  price_amount: number | null;
  currency_code: string | null;
  artworks?: { title: string | null; size: string | null; slug: string | null } | { title: string | null; size: string | null; slug: string | null }[] | null;
};
type Section = "photos" | "tags" | "authors" | "gallery" | "exhibitions" | "orders" | "landing" | "framed" | "publish" | "currencies" | "ahg36" | "analytics" | "catalogs";

const artworkSections: { id: Section; label: string }[] = [
  { id: "photos", label: "Lista" },
  { id: "catalogs", label: "Katalogi" },
  { id: "tags", label: "Tagi" },
  { id: "authors", label: "Autorzy" },
  { id: "landing", label: "Dzieła na start" },
  { id: "framed", label: "Propozycje obrazów w ramie" },
  { id: "publish", label: "Kolejka publikacji" },
];

const sections: { id: Section; label: string }[] = [
  { id: "gallery", label: "Galeria" },
  { id: "exhibitions", label: "Wystawy" },
  { id: "currencies", label: "Języki i waluty" },
  { id: "ahg36", label: "Synchronizacja AHG36" },
  { id: "analytics", label: "Analiza ruchu" },
];

const emptyArtwork = {
  slug: "", title: "", description: "", year: "", sale_mode: "direct", availability: "available",
  method: "Olej na płótnie", size: "", place: "katowicka", author: "", publication_status: "published", frame: "false", is_main: "false", order: "0",
};
const emptyRoom = { slug: "", label: "", parent_room_id: "", is_primary: false, is_published: false, sort_order: "0" };
const emptyView = { slug: "", label: "", parent_room_id: "", artwork_id: "", is_published: false, sort_order: "0" };
const emptyExhibition = { slug: "", title: "", venue: "", start_date: "", end_date: "", description: "", is_published: false, sort_order: "0" };
const emptyAuthor = { slug: "", name: "" };

function slugify(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function messageFrom(error: { message?: string } | null, fallback: string) {
  return error?.message || fallback;
}

function ImageField({ label = "Zdjęcia", id, current, multiple = false, onChange }: { label?: string; id: string; current?: string; multiple?: boolean; onChange: (files: File[]) => void }) {
  return <label className="admin-field">{label}{current && <a className="admin-current-image" href={current} target="_blank" rel="noreferrer">Otwórz obecne zdjęcie</a>}<input id={id} type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple={multiple} onChange={(event) => onChange(Array.from(event.target.files ?? []))} />{multiple && <small>Możesz wybrać kilka zdjęć naraz.</small>}</label>;
}

export default function AdminPage() {
  const supabase = createSupabaseBrowserClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const [checking, setChecking] = useState(true);
  const [section, setSection] = useState<Section>("photos");
  const [artworks, setArtworks] = useState<Artwork[]>([]);
  const [artworkMenuOpen, setArtworkMenuOpen] = useState(false);
  const [artworkMenuSuppressed, setArtworkMenuSuppressed] = useState(false);
  const [artworkSortField, setArtworkSortField] = useState<"order" | "title" | "date">("order");
  const [artworkSortDirection, setArtworkSortDirection] = useState<"asc" | "desc">("asc");
  const [artworkSearch, setArtworkSearch] = useState("");
  const [adminFilters, setAdminFilters] = useState<ArtworkFilters>(emptyArtworkFilters);
  const [adminFilterOpen, setAdminFilterOpen] = useState(false);
  const [adminArtworkView, setAdminArtworkView] = useState<"grid" | "list">("grid");
  const [adminPriceCurrencyState, setAdminPriceCurrencyState] = useState("PLN");
  const adminFilterRef = useRef<HTMLDivElement>(null);
  const adminFilterToggleRef = useRef<HTMLButtonElement>(null);
  const [tags, setTags] = useState<Tag[]>([]);
  const [catalogConfigs, setCatalogConfigs] = useState<CatalogConfig[]>([]);
  const [catalogWorks, setCatalogWorks] = useState<CatalogWork[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [exhibitions, setExhibitions] = useState<Exhibition[]>([]);
  const [media, setMedia] = useState<Media[]>([]);
  const [artworkTags, setArtworkTags] = useState<{ artwork_id: string; tag_id: string; is_visible?: boolean }[]>([]);
  const [currencies, setCurrencies] = useState<Database["public"]["Tables"]["currencies"]["Row"][]>([]);
  const [artworkPrices, setArtworkPrices] = useState<Database["public"]["Tables"]["artwork_prices"]["Row"][]>([]);
  const [priceDataReady, setPriceDataReady] = useState(false);
  const [priceForm, setPriceForm] = useState<Record<string, string>>({});
  const [authors, setAuthors] = useState<Author[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [manualOrderArtworkId, setManualOrderArtworkId] = useState("");
  const [manualOrderEmail, setManualOrderEmail] = useState("");
  const [manualOrderPrice, setManualOrderPrice] = useState("");
  const [manualOrderCurrency, setManualOrderCurrency] = useState("PLN");
  const [editingAuthor, setEditingAuthor] = useState<Author | null>(null);
  const [authorForm, setAuthorForm] = useState<Record<string, string>>(emptyAuthor);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [editingArtwork, setEditingArtwork] = useState<Artwork | null>(null);
  const [isCreatingArtwork, setIsCreatingArtwork] = useState(false);
  const [artworkForm, setArtworkForm] = useState<Record<string, string>>(emptyArtwork);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [newArtworkTagName, setNewArtworkTagName] = useState("");
  const [artworkFiles, setArtworkFiles] = useState<File[]>([]);
  const [wallViewFile, setWallViewFile] = useState<File | null>(null);
  const [fileResetKey, setFileResetKey] = useState(0);
  const [tagName, setTagName] = useState("");
  const [editingTag, setEditingTag] = useState<Tag | null>(null);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [roomForm, setRoomForm] = useState<Record<string, string | boolean>>(emptyRoom);
  const [roomFile, setRoomFile] = useState<File | null>(null);
  const [galleryForm, setGalleryForm] = useState<"room" | "view">("room");
  const [editingView, setEditingView] = useState<Room | null>(null);
  const [viewForm, setViewForm] = useState<Record<string, string | boolean>>(emptyView);
  const [viewFile, setViewFile] = useState<File | null>(null);
  const [expandedRooms, setExpandedRooms] = useState<Set<string>>(new Set());
  const [hotspotRoomId, setHotspotRoomId] = useState<string | null>(null);
  const [editingExhibition, setEditingExhibition] = useState<Exhibition | null>(null);
  const [exhibitionForm, setExhibitionForm] = useState<Record<string, string | boolean>>(emptyExhibition);
  const [exhibitionFiles, setExhibitionFiles] = useState<File[]>([]);
  const artworkDialogRef = useRef<HTMLDivElement>(null);
  const editorTriggerRef = useRef<HTMLElement | null>(null);
  const busyRef = useRef(busy);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  const artworkEditorOpen = Boolean(editingArtwork || isCreatingArtwork);

  const adminPriceCurrency = currencies.some((currency) => currency.code === adminPriceCurrencyState)
    ? adminPriceCurrencyState
    : currencies[0]?.code ?? "PLN";

  const adminCatalogArtworks = useMemo<AdminCatalogArtwork[]>(() => {
    const asText = (value: unknown) => typeof value === "string" ? value : undefined;
    return artworks.map((row) => {
      const artworkMedia = media.filter((asset) => asset.artwork_id === row.id);
      const toImage = (asset: Media | undefined): CatalogArtwork["thumbnail"] => {
        if (!asset || !supabase) return undefined;
        const { data } = supabase.storage.from(asset.storage_bucket).getPublicUrl(asset.storage_path);
        return {
          src: data.publicUrl,
          alt: asset.alt_text || String(row.title || row.slug),
          width: asset.width || 1200,
          height: asset.height || 900,
        };
      };
      const wallViewAsset = artworkMedia.find((asset) => asset.role === "wall_view");
      const thumbnailAsset = artworkMedia.find((asset) => asset.id === row.image_id)
        ?? artworkMedia.find((asset) => asset.role === "thumbnail")
        ?? wallViewAsset;
      const tagsForArtwork = artworkTags
        .filter((link) => link.artwork_id === row.id)
        .flatMap((link) => {
          const tag = tags.find((candidate) => candidate.id === link.tag_id);
          return tag ? [{ id: tag.id, name: tag.name }] : [];
        });
      const images = artworkMedia
        .filter((asset) => asset.role === "thumbnail" || asset.role === "high_resolution")
        .map(toImage)
        .filter((image): image is NonNullable<ReturnType<typeof toImage>> => Boolean(image));

      return {
        id: row.id,
        slug: row.slug,
        title: asText(row.title),
        description: asText(row.description),
        year: asText(row.year),
        method: asText(row.method) as CatalogArtwork["method"],
        size: asText(row.size),
        place: asText(row.place),
        frame: typeof row.frame === "boolean" ? row.frame : row.frame === "true" ? true : row.frame === "false" ? false : undefined,
        colors: asText(row.colors),
        author: asText(row.author),
        availability: (asText(row.availability) ?? "available") as CatalogArtwork["availability"],
        isPublished: row.publication_status === "published",
        isMain: Boolean(row.is_main),
        saleMode: (asText(row.sale_mode) ?? "inquiry") as CatalogArtwork["saleMode"],
        price: artworkPrices.find((item) => item.artwork_id === row.id && item.currency_code === adminPriceCurrency)?.amount,
        createdAt: asText(row.created_at),
        order: Number(row.order ?? 0),
        tags: tagsForArtwork,
        images,
        thumbnail: toImage(thumbnailAsset),
        wallView: toImage(wallViewAsset),
        highResolutionView: toImage(artworkMedia.find((asset) => asset.role === "high_resolution")),
        raw: row,
        publicationStatus: asText(row.publication_status) || "draft",
      };
    });
  }, [artworks, media, artworkTags, tags, artworkPrices, adminPriceCurrency, supabase]);

  useEffect(() => {
    if (!adminFilterOpen) return;
    function handlePointerDown(event: PointerEvent) {
      if (!adminFilterRef.current?.contains(event.target as Node)) setAdminFilterOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setAdminFilterOpen(false);
        adminFilterToggleRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [adminFilterOpen]);

  const verifyAndLoad = useCallback(async function verifyAndLoad() {
    if (!supabase) { setError("Brakuje NEXT_PUBLIC_SUPABASE_URL lub NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY w pliku .env.local."); setChecking(false); return; }
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSignedIn(false); setChecking(false); return; }
    const { data: admin, error: accessError } = await supabase.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
    if (accessError || !admin) {
      setSignedIn(false);
      setError("To konto nie ma dostępu do panelu. Dodaj jego UUID do tabeli admin_users w Supabase.");
      await supabase.auth.signOut();
      setChecking(false);
      return;
    }
    setSignedIn(true);
    const results = await Promise.all([
      supabase.from("artworks").select("*").order("created_at", { ascending: false }),
      supabase.from("tags").select("*").order("name"),
      supabase.from("authors").select("*").order("name"),
      supabase.from("rooms").select("*").order("sort_order"),
      supabase.from("exhibitions").select("*").order("sort_order"),
      supabase.from("media_assets").select("*"),
      supabase.from("artwork_tags").select("artwork_id,tag_id,is_visible"),
      supabase.from("currencies").select("*").order("code"),
      supabase.from("artwork_prices").select("*"),
      supabase.from("artwork_reservations").select("id,artwork_id,buyer_email,status,reserved_at,created_at,expires_at,locale,price_amount,currency_code,artworks(title,size,slug)").order("created_at", { ascending: false }),
      supabase.from("catalogs").select("id,tag_id,label,label_translations,sort_order").order("sort_order"),
      supabase.from("catalog_artworks").select("catalog_id,artwork_id,is_visible"),
    ]);
    const failed = results.find((result) => result.error)?.error;
    if (failed) setError(messageFrom(failed, "Nie udało się pobrać danych panelu."));
    setArtworks((results[0].data ?? []) as Artwork[]);
    setTags((results[1].data ?? []) as Tag[]);
    setAuthors((results[2].data ?? []) as Author[]);
    setRooms((results[3].data ?? []) as Room[]);
    setExhibitions((results[4].data ?? []) as Exhibition[]);
    setMedia((results[5].data ?? []) as Media[]);
    setArtworkTags((results[6].data ?? []) as { artwork_id: string; tag_id: string; is_visible?: boolean }[]);
    setCurrencies(sortCurrencies((results[7].data ?? []) as Database["public"]["Tables"]["currencies"]["Row"][]));
    setArtworkPrices((results[8].data ?? []) as Database["public"]["Tables"]["artwork_prices"]["Row"][]);
    setReservations((results[9].data ?? []) as Reservation[]);
    setCatalogConfigs((results[10].data ?? []) as CatalogConfig[]);
    setCatalogWorks((results[11].data ?? []) as CatalogWork[]);
    setPriceDataReady(!results[7].error && !results[8].error);
    if (!editingArtwork) {
      setSelectedTags([]);
      setArtworkFiles([]);
      setWallViewFile(null);
    }
    setChecking(false);
  }, [supabase, editingArtwork]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => { void verifyAndLoad(); }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [verifyAndLoad]);

  function clearMessages() { setNotice(""); setError(""); }

  function updatePrice(currencyCode: string, value: string) {
    setPriceForm((current) => {
      const next = { ...current, [currencyCode]: value };
      if (currencyCode !== "PLN" || !value.trim()) return next;
      const pln = Number(value.replace(",", "."));
      if (!Number.isFinite(pln) || pln < 0) return next;
      for (const currency of currencies) {
        if (currency.code === "PLN") continue;
        const rate = Number(currency.pln_rate);
        if (!Number.isFinite(rate) || rate <= 0) continue;
        const digits = Math.min(2, Math.max(0, Number(currency.max_fraction_digits) || 0));
        next[currency.code] = String(Number((pln / rate).toFixed(digits)));
      }
      return next;
    });
  }

  async function revalidateCatalog() {
    if (!supabase) return;
    const { data } = await supabase.auth.getSession();
    await revalidateArtworkCatalog(data.session?.access_token);
  }

  async function revalidateExhibitionData() {
    if (!supabase) return;
    const { data } = await supabase.auth.getSession();
    await revalidateExhibitions(data.session?.access_token);
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); clearMessages(); setBusy(true);
    if (!supabase) { setBusy(false); return; }
    const result = await supabase.auth.signInWithPassword({ email, password });
    if (result.error) { setError(result.error.message); setBusy(false); return; }
    setChecking(true);
    await verifyAndLoad();
    setBusy(false);
  }

  async function upload(file: File, path: string) {
    if (!supabase) throw new Error("Brak konfiguracji Supabase.");
    if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type) || file.size > 20 * 1024 * 1024) throw new Error("Wybierz zdjęcie JPG, PNG, WebP lub AVIF do 20 MB.");
    const bitmap = await createImageBitmap(file);
    const width = bitmap.width;
    const height = bitmap.height;
    bitmap.close();
    const cleanName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-");
    const storagePath = `${path}/${crypto.randomUUID()}-${cleanName}`;
    const { error: uploadError } = await supabase.storage.from("portfolio").upload(storagePath, file, { contentType: file.type, upsert: false });
    if (uploadError) throw uploadError;
    return { storagePath, publicUrl: supabase.storage.from("portfolio").getPublicUrl(storagePath).data.publicUrl, width, height };
  }

  async function deleteFiles(assets: Media[]) {
    if (!supabase) throw new Error("Brak konfiguracji Supabase.");
    const byBucket = new Map<string, string[]>();
    assets.forEach((asset) => byBucket.set(asset.storage_bucket, [...(byBucket.get(asset.storage_bucket) ?? []), asset.storage_path]));
    for (const [bucket, paths] of byBucket) {
      const { error: storageError } = await supabase.storage.from(bucket).remove(paths);
      if (storageError) throw new Error(`Nie udało się usunąć plików ze Storage: ${storageError.message}`);
    }
  }

  const resetArtworkForm = useCallback(function resetArtworkForm() {
    setEditingArtwork(null);
    setIsCreatingArtwork(false);
    setArtworkForm(emptyArtwork);
    setPriceForm({});
    setSelectedTags([]);
    setNewArtworkTagName("");
    setArtworkFiles([]);
    setWallViewFile(null);
    setFileResetKey((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (!artworkEditorOpen) return;
    const dialog = artworkDialogRef.current;
    editorTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    const previousPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) document.body.style.paddingRight = `${scrollbarWidth}px`;
    dialog?.focus({ preventScroll: true });
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || busyRef.current) return;
      event.preventDefault();
      resetArtworkForm();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPaddingRight;
      const trigger = editorTriggerRef.current;
      editorTriggerRef.current = null;
      if (trigger && document.contains(trigger)) trigger.focus({ preventScroll: true });
    };
  }, [artworkEditorOpen, resetArtworkForm]);

  const editArtwork = useCallback(function editArtwork(artwork: Artwork) {
    setEditingArtwork(artwork);
    setIsCreatingArtwork(false);
    const next = { ...emptyArtwork };
    Object.keys(emptyArtwork).forEach((key) => {
      const value = key === "frame" ? (artwork.frame === true ? "true" : "false") : artwork[key];
      next[key as keyof typeof emptyArtwork] = String(value ?? "") as never;
    });
    setArtworkForm(next);
    setPriceForm(Object.fromEntries(artworkPrices.filter((price) => price.artwork_id === artwork.id).map((price) => [price.currency_code, String(price.amount)])));
    setSelectedTags(artworkTags.filter((link) => link.artwork_id === artwork.id).map((link) => link.tag_id));
    setNewArtworkTagName("");
    setArtworkFiles([]);
    setWallViewFile(null);
    setFileResetKey((prev) => prev + 1);
  }, [artworkPrices, artworkTags]);

  useEffect(() => {
    if (!signedIn) return;
    const url = new URL(window.location.href);
    const id = url.searchParams.get("artwork");
    const artwork = artworks.find((item) => item.id === id);
    if (!id || !artwork) return;
    const timer = window.setTimeout(() => {
      setSection("photos");
      editArtwork(artwork);
      url.searchParams.delete("artwork");
      window.history.replaceState(null, "", url.toString());
    }, 0);
    return () => window.clearTimeout(timer);
  }, [artworks, signedIn, editArtwork]);

  async function saveArtwork(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); clearMessages(); setBusy(true);
    if (!supabase) { setBusy(false); return; }
    let createdArtworkId: string | undefined;
    const previousImageId = editingArtwork?.image_id ?? null;
    const uploadedPaths: string[] = [];
    const insertedMediaIds: string[] = [];
    let primaryImageUpdated = false;
    try {
      if (!priceDataReady) throw new Error("Nie udało się pobrać cen lub walut. Odśwież panel przed zapisaniem dzieła.");
      const slug = slugify(artworkForm.slug || artworkForm.title);
      if (!slug) throw new Error("Podaj tytuł lub slug dzieła.");
      for (const currency of currencies) {
        const value = priceForm[currency.code]?.trim();
        if (value && (!Number.isFinite(Number(value)) || Number(value) < 0)) throw new Error(`Nieprawidłowa cena ${currency.code}.`);
      }
      const payload = {
        ...artworkForm,
        slug,
        title: artworkForm.title || null,
        description: artworkForm.description || null,
        year: artworkForm.year || null,
        author: artworkForm.author || null,
        method: artworkForm.method || null,
        size: artworkForm.size || null,
        place: artworkForm.place || null,
        frame: artworkForm.frame === "true",
        order: Number(artworkForm.order || 0),
        is_main: artworkForm.is_main === "true",
      };
      if (payload.is_main) {
        const { error: clearMainError } = await supabase.from("artworks").update({ is_main: false }).eq("is_main", true);
        if (clearMainError) throw clearMainError;
      }
      let artworkId = editingArtwork?.id;
      if (artworkId) {
        const { error: updateError } = await supabase.from("artworks").update(payload).eq("id", artworkId);
        if (updateError) throw updateError;
      } else {
        const { data, error: insertError } = await supabase.from("artworks").insert(payload).select("id").single();
        if (insertError) throw insertError;
        artworkId = String(data.id);
        createdArtworkId = artworkId;
      }
      if (!artworkId) throw new Error("Nie udało się utworzyć identyfikatora dzieła.");
      const existingTagIds = new Set(artworkTags.filter((link) => link.artwork_id === artworkId).map((link) => link.tag_id));
      const selectedTagIds = new Set(selectedTags);
      const removedTagIds = [...existingTagIds].filter((tagId) => !selectedTagIds.has(tagId));
      const addedTagIds = selectedTags.filter((tagId) => !existingTagIds.has(tagId));
      if (removedTagIds.length) {
        const { error: clearTagError } = await supabase.from("artwork_tags").delete().eq("artwork_id", artworkId).in("tag_id", removedTagIds);
        if (clearTagError) throw clearTagError;
      }
      if (addedTagIds.length) {
        const { error: tagError } = await supabase.from("artwork_tags").insert(
          addedTagIds.map((tag_id) => ({ artwork_id: artworkId, tag_id, is_visible: false })),
        );
        if (tagError) throw tagError;
      }
      if (artworkFiles.length && artworkId) {
        const currentImages = media.filter((asset) => asset.artwork_id === artworkId);
        const hasThumbnail = currentImages.some((asset) => asset.role === "thumbnail");
        const nextSortOrder = Math.max(-1, ...currentImages.map((asset) => Number(asset.sort_order ?? 0))) + 1;
        for (const [index, file] of artworkFiles.entries()) {
          const uploaded = await upload(file, `artworks/${artworkId}`);
          uploadedPaths.push(uploaded.storagePath);
          const role = !hasThumbnail && index === 0 ? "thumbnail" : "high_resolution";
          const imagePayload = { storage_bucket: "portfolio", storage_path: uploaded.storagePath, role, mime_type: file.type, width: uploaded.width, height: uploaded.height, byte_size: file.size, alt_text: artworkForm.title || file.name, is_public: true, artwork_id: artworkId, room_id: null, exhibition_id: null, sort_order: role === "thumbnail" ? 0 : nextSortOrder + index };
          const { data: insertedMedia, error: mediaError } = await supabase.from("media_assets").insert(imagePayload).select("id").single();
          if (mediaError) throw mediaError;
          insertedMediaIds.push(String(insertedMedia.id));
          if (role === "thumbnail") {
            const { error: artworkImageError } = await supabase.from("artworks").update({ image_id: String(insertedMedia.id) }).eq("id", artworkId);
            if (artworkImageError) throw artworkImageError;
            primaryImageUpdated = true;
          }
        }
      }
      for (const currency of currencies) {
        const value = priceForm[currency.code]?.trim();
        const result = value
          ? await supabase.from("artwork_prices").upsert({ artwork_id: artworkId, currency_code: currency.code, amount: Number(value) })
          : await supabase.from("artwork_prices").delete().eq("artwork_id", artworkId).eq("currency_code", currency.code);
        if (result.error) throw result.error;
      }
      uploadedPaths.length = 0;
      createdArtworkId = undefined;
      setNotice("Dzieło zapisano.");
      await revalidateCatalog();
      resetArtworkForm();
      await verifyAndLoad();
    } catch (cause) {
      const messages = [messageFrom(cause as { message?: string }, "Nie udało się zapisać dzieła.")];
      if (editingArtwork && primaryImageUpdated) {
        const { error: restoreError } = await supabase.from("artworks").update({ image_id: previousImageId }).eq("id", editingArtwork.id);
        if (restoreError) messages.push(`Nie udało się przywrócić zdjęcia głównego: ${restoreError.message}`);
      }
      if (insertedMediaIds.length) {
        const { error: mediaCleanupError } = await supabase.from("media_assets").delete().in("id", insertedMediaIds);
        if (mediaCleanupError) messages.push(`Nie udało się wycofać wpisów zdjęć: ${mediaCleanupError.message}`);
      }
      if (createdArtworkId) {
        const { error: rollbackError } = await supabase.from("artworks").delete().eq("id", createdArtworkId);
        if (rollbackError) messages.push(`Nie udało się wycofać niekompletnego dzieła: ${rollbackError.message}`);
      }
      if (uploadedPaths.length) {
        const { error: cleanupError } = await supabase.storage.from("portfolio").remove(uploadedPaths);
        if (cleanupError) messages.push(`Nie udało się usunąć niepodpiętych plików: ${cleanupError.message}`);
      }
      setError(messages.join(" "));
    }
    finally { setBusy(false); }
  }

  async function removeArtwork(artwork: Artwork) {
    if (!supabase || !window.confirm(`Usunąć dzieło „${artwork.title || artwork.slug}” wraz ze zdjęciami ze Storage?`)) return;
    clearMessages(); setBusy(true);
    try {
      const assets = media.filter((asset) => asset.artwork_id === artwork.id);
      const { error: deleteError } = await supabase.from("artworks").delete().eq("id", artwork.id);
      if (deleteError) throw deleteError;
      await deleteFiles(assets);
      setNotice("Dzieło i pliki zdjęć usunięto."); await verifyAndLoad();
    } catch (cause) { setError(messageFrom(cause as { message?: string }, "Nie udało się usunąć dzieła.")); await verifyAndLoad(); }
    finally { setBusy(false); }
  }

  async function removeArtworkImage(artwork: Artwork, asset: Media) {
    if (!supabase || !window.confirm("Usunąć to zdjęcie z bazy i fizycznie ze Storage?")) return;
    clearMessages(); setBusy(true);
    try {
      if (artwork.image_id === asset.id) {
        const replacement = media
          .filter((image) => image.artwork_id === artwork.id && image.id !== asset.id && (image.role === "thumbnail" || image.role === "high_resolution"))
          .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))[0];
        const { error: updateError } = await supabase.from("artworks").update({ image_id: replacement?.id ?? null }).eq("id", artwork.id);
        if (updateError) throw updateError;
      }
      const { error: mediaError } = await supabase.from("media_assets").delete().eq("id", asset.id);
      if (mediaError) throw mediaError;
      await deleteFiles([asset]);
      setNotice("Zdjęcie usunięto.");
      if (asset.artwork_id) await revalidateCatalog();
      await verifyAndLoad();
    } catch (cause) { setError(messageFrom(cause as { message?: string }, "Nie udało się usunąć zdjęcia.")); }
    finally { setBusy(false); }
  }

  async function saveArtworkWallView(artwork: Artwork) {
    if (!supabase || !wallViewFile) return;
    clearMessages();
    setBusy(true);
    let uploadedPath: string | null = null;
    try {
      const uploaded = await upload(wallViewFile, `artworks/${artwork.id}/wall-view`);
      uploadedPath = uploaded.storagePath;
      const existing = media.find((asset) => asset.artwork_id === artwork.id && asset.role === "wall_view");
      const payload = {
        storage_bucket: "portfolio",
        storage_path: uploaded.storagePath,
        role: "wall_view",
        mime_type: wallViewFile.type,
        width: uploaded.width,
        height: uploaded.height,
        byte_size: wallViewFile.size,
        alt_text: artwork.title || artwork.slug,
        is_public: true,
        artwork_id: artwork.id,
        room_id: null,
        exhibition_id: null,
        sort_order: 0,
      };

      if (existing) {
        const { error: updateError } = await supabase.from("media_assets").update(payload).eq("id", existing.id);
        if (updateError) throw updateError;
      } else {
        const { error: insertError } = await supabase.from("media_assets").insert(payload);
        if (insertError) throw insertError;
      }

      uploadedPath = null;
      setWallViewFile(null);
      setNotice("Rzut obrazu zapisano.");
      await revalidateCatalog();
      await verifyAndLoad();

      if (existing) {
        try {
          await deleteFiles([existing]);
        } catch (cause) {
          setNotice(`Rzut zapisano, ale nie udało się usunąć poprzedniego pliku: ${messageFrom(cause as { message?: string }, "błąd Storage")}`);
        }
      }
    } catch (cause) {
      if (uploadedPath) {
        await supabase.storage.from("portfolio").remove([uploadedPath]);
      }
      setError(messageFrom(cause as { message?: string }, "Nie udało się zapisać rzutu obrazu."));
    } finally {
      setBusy(false);
    }
  }

  async function removeExhibitionImage(exhibition: Exhibition, asset: Media) {
    if (!supabase || !window.confirm("Usunąć to zdjęcie wystawy ze Storage?")) return;
    clearMessages(); setBusy(true);
    try {
      const { error: mediaError } = await supabase.from("media_assets").delete().eq("id", asset.id);
      if (mediaError) throw mediaError;
      await deleteFiles([asset]);
      setNotice("Zdjęcie wystawy usunięto.");
      await revalidateExhibitionData();
      await verifyAndLoad();
    } catch (cause) { setError(messageFrom(cause as { message?: string }, "Nie udało się usunąć zdjęcia wystawy.")); }
    finally { setBusy(false); }
  }

  async function moveExhibitionImage(exhibition: Exhibition, asset: Media, direction: -1 | 1) {
    if (!supabase || busy) return;
    clearMessages(); setBusy(true);
    try {
      const ordered = media
        .filter((item) => item.exhibition_id === exhibition.id)
        .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0) || String(a.created_at ?? "").localeCompare(String(b.created_at ?? "")));
      const index = ordered.findIndex((item) => item.id === asset.id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= ordered.length) return;
      [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
      for (const [position, item] of ordered.entries()) {
        if (Number(item.sort_order ?? 0) === position) continue;
        const { error: updateError } = await supabase.from("media_assets").update({ sort_order: position }).eq("id", item.id);
        if (updateError) throw updateError;
      }
      setNotice("Kolejność zdjęć wystawy zapisano.");
      await revalidateExhibitionData();
      await verifyAndLoad();
    } catch (cause) { setError(messageFrom(cause as { message?: string }, "Nie udało się zmienić kolejności zdjęć wystawy.")); }
    finally { setBusy(false); }
  }

  function moveExhibitionFile(index: number, direction: -1 | 1) {
    setExhibitionFiles((files) => {
      const target = index + direction;
      if (target < 0 || target >= files.length) return files;
      const next = [...files];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  async function saveTag(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); clearMessages(); setBusy(true);
    if (!supabase) { setBusy(false); return; }
    const cleanName = tagName.trim();
    if (!cleanName) { setError("Nazwa tagu nie może być pusta."); setBusy(false); return; }
    const result = editingTag
      ? await supabase.from("tags").update({ name: cleanName }).eq("id", editingTag.id)
      : await supabase.from("tags").insert({ name: cleanName });
    if (result.error) setError(result.error.message);
    else { setTagName(""); setEditingTag(null); setNotice("Tag zapisano."); await verifyAndLoad(); }
    setBusy(false);
  }

  async function addArtworkTag() {
    clearMessages();
    if (!supabase) return;
    const name = newArtworkTagName.trim();
    if (!name) {
      setError("Podaj nazwę nowego tagu.");
      return;
    }

    const existingTag = tags.find((tag) => tag.name.localeCompare(name, undefined, { sensitivity: "accent" }) === 0);
    if (existingTag) {
      setSelectedTags((current) => current.includes(existingTag.id) ? current : [...current, existingTag.id]);
      setNewArtworkTagName("");
      setNotice("Ten tag już istnieje — został zaznaczony.");
      return;
    }

    setBusy(true);
    const { data, error: insertError } = await supabase.from("tags").insert({ name }).select("id, name").single();
    if (insertError) {
      setError(insertError.message);
    } else {
      const newTag = data as Pick<Tag, "id" | "name">;
      setTags((current) => [...current, newTag as Tag].sort((first, second) => first.name.localeCompare(second.name, "pl")));
      setSelectedTags((current) => [...current, newTag.id]);
      setNewArtworkTagName("");
      setNotice("Nowy tag dodano i zaznaczono.");
    }
    setBusy(false);
  }

  async function removeTag(tag: Tag) {
    if (!supabase || !window.confirm(`Usunąć tag „${tag.name}” ze wszystkich przypisań?`)) return;
    const result = await supabase.from("tags").delete().eq("id", tag.id);
    if (result.error) setError(result.error.message); else { setNotice("Tag usunięto."); await verifyAndLoad(); }
  }

  async function saveAuthor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); clearMessages(); setBusy(true);
    if (!supabase) { setBusy(false); return; }
    try {
      const slug = slugify(authorForm.slug || authorForm.name);
      if (!slug) throw new Error("Podaj nazwę autora.");
      const payload = { slug, name: authorForm.name.trim() || null };
      let id = editingAuthor?.id;
      if (id) { const { error: saveError } = await supabase.from("authors").update(payload).eq("id", id); if (saveError) throw saveError; }
      else { const { data, error: saveError } = await supabase.from("authors").insert(payload).select("id").single(); if (saveError) throw saveError; id = String(data.id); }
      setNotice("Autora zapisano.");
      resetAuthorForm();
      await verifyAndLoad();
    } catch (cause) { setError(messageFrom(cause as { message?: string }, "Nie udało się zapisać autora.")); }
    finally { setBusy(false); }
  }

  async function removeAuthor(author: Author) {
    if (!supabase || !window.confirm(`Usunąć autora „${author.name}”? Dzieła przypisane do tego autora będą miały autora ustawionego na pustego.`)) return;
    clearMessages(); setBusy(true);
    try {
      const { error: deleteError } = await supabase.from("authors").delete().eq("id", author.id);
      if (deleteError) throw deleteError;
      setNotice("Autora usunięto."); await verifyAndLoad();
    } catch (cause) { setError(messageFrom(cause as { message?: string }, "Nie udało się usunąć autora.")); }
    finally { setBusy(false); }
  }

  function resetAuthorForm() {
    setEditingAuthor(null);
    setAuthorForm(emptyAuthor);
  }

  async function updateOrderStatus(reservation: Reservation, status: string) {
    if (!supabase || busy) return;
    clearMessages();
    setBusy(true);
    const { error } = await supabase.rpc("update_artwork_reservation_status", { p_reservation_id: reservation.id, p_status: status });
    if (error) {
      setError(error.message);
    } else {
      setNotice("Status zamówienia zaktualizowano.");
      await revalidateCatalog();
      await verifyAndLoad();
    }
    setBusy(false);
  }

  function selectManualOrderArtwork(id: string) {
    setManualOrderArtworkId(id);
    const price = artworkPrices.find((item) => item.artwork_id === id && item.currency_code === manualOrderCurrency)?.amount;
    setManualOrderPrice(price != null ? String(price) : "");
  }

  function selectManualOrderCurrency(code: string) {
    setManualOrderCurrency(code);
    const price = artworkPrices.find((item) => item.artwork_id === manualOrderArtworkId && item.currency_code === code)?.amount;
    setManualOrderPrice(price != null ? String(price) : "");
  }

  async function createManualOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy) return;
    clearMessages();
    const email = manualOrderEmail.trim().toLowerCase();
    if (!manualOrderArtworkId || !email) {
      setError("Wybierz obraz i podaj adres e-mail.");
      return;
    }
    const rawPrice = manualOrderPrice.trim();
    const price = rawPrice ? Number(rawPrice.replace(",", ".")) : null;
    if (price != null && (!Number.isFinite(price) || price < 0)) {
      setError("Podaj poprawną cenę.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.rpc("create_manual_artwork_reservation", {
      p_artwork_id: manualOrderArtworkId,
      p_email: email,
      p_price_amount: price,
      p_currency_code: manualOrderCurrency || null,
    });
    if (error) {
      setError(error.message);
    } else {
      setNotice("Zamówienie dodane. Obraz został zarezerwowany.");
      setManualOrderArtworkId("");
      setManualOrderEmail("");
      setManualOrderPrice("");
      await revalidateCatalog();
      await verifyAndLoad();
    }
    setBusy(false);
  }

  function resetRoomForm() {
    setEditingRoom(null);
    setRoomForm(emptyRoom);
    setRoomFile(null);
  }

  function resetViewForm() {
    setEditingView(null);
    setViewForm(emptyView);
    setViewFile(null);
  }

  function beginRoomCreation() {
    resetViewForm();
    setGalleryForm("room");
    resetRoomForm();
  }

  function beginViewCreation() {
    resetRoomForm();
    setGalleryForm("view");
    resetViewForm();
  }

  function editRoom(room: Room) {
    resetViewForm();
    setGalleryForm("room");
    setEditingRoom(room);
    setRoomForm({ slug: room.slug, label: room.label ?? "", parent_room_id: room.parent_room_id ?? "", is_primary: room.is_primary, is_published: Boolean(room.is_published), sort_order: String(room.sort_order ?? 0) });
    setRoomFile(null);
  }

  function editView(view: Room) {
    resetRoomForm();
    setGalleryForm("view");
    setEditingView(view);
    setViewForm({ slug: view.slug, label: view.label ?? "", parent_room_id: view.parent_room_id ?? "", artwork_id: view.artwork_id ?? "", is_published: Boolean(view.is_published), sort_order: String(view.sort_order ?? 0) });
    setViewFile(null);
    if (view.parent_room_id) setExpandedRooms((current) => new Set(current).add(view.parent_room_id!));
  }

  async function saveRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); clearMessages(); setBusy(true);
    if (!supabase) { setBusy(false); return; }
    try {
      const slug = slugify(String(roomForm.slug || roomForm.label));
      const isPrimary = roomForm.is_primary === true;
      const parentId = isPrimary ? null : String(roomForm.parent_room_id || "");
      if (!slug) throw new Error("Podaj nazwę pomieszczenia.");
      if (editingRoom?.is_primary && !isPrimary && rooms.some((room) => room.parent_room_id === editingRoom.id)) throw new Error("Najpierw przenieś lub usuń pomieszczenia podrzędne i widoki.");
      if (!isPrimary && !parentId) throw new Error("Wybierz pomieszczenie główne dla tej sali.");
      let roomId = editingRoom?.id;
      const payload = { slug, label: String(roomForm.label || slug), parent_room_id: parentId || null, is_primary: isPrimary, kind: "room" as const, artwork_id: null, is_published: roomForm.is_published === true, sort_order: Number(roomForm.sort_order || 0) };
      if (roomId) { const { error: saveError } = await supabase.from("rooms").update(payload).eq("id", roomId); if (saveError) throw saveError; }
        else { const { data, error: saveError } = await supabase.from("rooms").insert(payload).select("id").single(); if (saveError) throw saveError; roomId = String(data.id); }
      if (roomFile && roomId) {
        const existing = media.find((asset) => asset.room_id === roomId && asset.role === "room_image");
        const uploaded = await upload(roomFile, `rooms/${roomId}`);
        const imagePayload = { storage_bucket: "portfolio", storage_path: uploaded.storagePath, role: "room_image", mime_type: roomFile.type, width: uploaded.width, height: uploaded.height, byte_size: roomFile.size, alt_text: String(roomForm.label || slug), is_public: true, artwork_id: null, room_id: roomId, exhibition_id: null };
        if (existing) { const { error: saveError } = await supabase.from("media_assets").update(imagePayload).eq("id", existing.id); if (saveError) throw saveError; await deleteFiles([existing]); }
        else { const { error: saveError } = await supabase.from("media_assets").insert(imagePayload); if (saveError) throw saveError; }
      }
      if (parentId) setExpandedRooms((current) => new Set(current).add(parentId));
      setNotice("Pomieszczenie zapisano."); resetRoomForm(); await verifyAndLoad();
    } catch (cause) { setError(messageFrom(cause as { message?: string }, "Nie udało się zapisać pomieszczenia.")); }
    finally { setBusy(false); }
  }

  async function saveView(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); clearMessages(); setBusy(true);
    if (!supabase) { setBusy(false); return; }
    try {
      const slug = slugify(String(viewForm.slug || viewForm.label));
      const label = String(viewForm.label || "").trim();
      const parentId = String(viewForm.parent_room_id || "");
      if (!slug || !label) throw new Error("Uzupełnij nazwę widoku.");
      if (!parentId) throw new Error("Wybierz pomieszczenie nadrzędne.");
      let viewId = editingView?.id;
      const payload = {
        slug,
        label,
        parent_room_id: parentId,
        is_primary: false,
        kind: "view" as const,
        artwork_id: String(viewForm.artwork_id || "") || null,
        is_published: viewForm.is_published === true,
        sort_order: Number(viewForm.sort_order || 0),
      };
      if (viewId) { const { error: saveError } = await supabase.from("rooms").update(payload).eq("id", viewId); if (saveError) throw saveError; }
        else { const { data, error: saveError } = await supabase.from("rooms").insert(payload).select("id").single(); if (saveError) throw saveError; viewId = String(data.id); }
      if (viewFile && viewId) {
        const existing = media.find((asset) => asset.room_id === viewId && asset.role === "room_image");
        const uploaded = await upload(viewFile, `rooms/${viewId}`);
        const imagePayload = { storage_bucket: "portfolio", storage_path: uploaded.storagePath, role: "room_image", mime_type: viewFile.type, width: uploaded.width, height: uploaded.height, byte_size: viewFile.size, alt_text: label, is_public: true, artwork_id: null, room_id: viewId, exhibition_id: null };
        if (existing) { const { error: saveError } = await supabase.from("media_assets").update(imagePayload).eq("id", existing.id); if (saveError) throw saveError; await deleteFiles([existing]); }
        else { const { error: saveError } = await supabase.from("media_assets").insert(imagePayload); if (saveError) throw saveError; }
      }
      setExpandedRooms((current) => new Set(current).add(parentId));
      setNotice("Widok zapisano."); resetViewForm(); await verifyAndLoad();
    } catch (cause) { setError(messageFrom(cause as { message?: string }, "Nie udało się zapisać widoku.")); }
    finally { setBusy(false); }
  }

  async function removeRoom(room: Room) {
    if (!supabase || !window.confirm(`Usunąć ${room.kind === "view" ? "widok" : "pomieszczenie"} „${room.label || room.slug}”?`)) return;
    const children = rooms.filter((candidate) => candidate.parent_room_id === room.id);
    if (children.length) { setError("Najpierw usuń lub przenieś pomieszczenia podrzędne i widoki."); return; }
    const assets = media.filter((asset) => asset.room_id === room.id);
    const result = await supabase.from("rooms").delete().eq("id", room.id);
    if (result.error) setError(result.error.message);
    else { try { await deleteFiles(assets); setNotice(room.kind === "view" ? "Widok usunięto." : "Pomieszczenie usunięto."); } catch (cause) { setError(messageFrom(cause as { message?: string }, "Pozycję usunięto, ale część plików pozostała w Storage.")); } await verifyAndLoad(); }
  }

  function editExhibition(exhibition: Exhibition) {
    setEditingExhibition(exhibition);
    setExhibitionForm({ slug: exhibition.slug, title: exhibition.title, venue: String(exhibition.venue ?? ""), start_date: String(exhibition.start_date ?? ""), end_date: String(exhibition.end_date ?? ""), description: String(exhibition.description ?? ""), is_published: Boolean(exhibition.is_published), sort_order: String(exhibition.sort_order ?? 0) });
    setExhibitionFiles([]);
  }

  async function saveExhibition(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); clearMessages(); setBusy(true);
    if (!supabase) { setBusy(false); return; }
    try {
      const slug = slugify(String(exhibitionForm.slug || exhibitionForm.title));
      if (!slug || !String(exhibitionForm.title).trim()) throw new Error("Uzupełnij tytuł wystawy.");
      const payload = { slug, title: String(exhibitionForm.title).trim(), venue: String(exhibitionForm.venue || "") || null, start_date: String(exhibitionForm.start_date || "") || null, end_date: String(exhibitionForm.end_date || "") || null, description: String(exhibitionForm.description || "") || null, is_published: exhibitionForm.is_published === true, sort_order: Number(exhibitionForm.sort_order || 0) };
      let id = editingExhibition?.id;
      if (id) { const { error: saveError } = await supabase.from("exhibitions").update(payload).eq("id", id); if (saveError) throw saveError; }
      else { const { data, error: saveError } = await supabase.from("exhibitions").insert(payload).select("id").single(); if (saveError) throw saveError; id = String(data.id); }
      if (exhibitionFiles.length && id) {
        const existing = media.filter((asset) => asset.exhibition_id === id);
        const nextSort = Math.max(-1, ...existing.map((asset) => Number(asset.sort_order ?? 0))) + 1;
        for (const [index, file] of exhibitionFiles.entries()) {
          const uploaded = await upload(file, `exhibitions/${id}`);
          const imagePayload = { storage_bucket: "portfolio", storage_path: uploaded.storagePath, role: "room_image", mime_type: file.type, width: uploaded.width, height: uploaded.height, byte_size: file.size, alt_text: `${String(exhibitionForm.title)} — ${index + 1}`, is_public: true, artwork_id: null, room_id: null, exhibition_id: id, sort_order: nextSort + index };
          const { error: saveError } = await supabase.from("media_assets").insert(imagePayload);
          if (saveError) throw saveError;
        }
      }
      setNotice("Wystawę zapisano."); setEditingExhibition(null); setExhibitionForm(emptyExhibition); setExhibitionFiles([]); await revalidateExhibitionData(); await verifyAndLoad();
    } catch (cause) { setError(messageFrom(cause as { message?: string }, "Nie udało się zapisać wystawy.")); }
    finally { setBusy(false); }
  }

  async function removeExhibition(exhibition: Exhibition) {
    if (!supabase || !window.confirm(`Usunąć wystawę „${exhibition.title}” wraz ze zdjęciami?`)) return;
    const assets = media.filter((asset) => asset.exhibition_id === exhibition.id);
    const result = await supabase.from("exhibitions").delete().eq("id", exhibition.id);
    if (result.error) setError(result.error.message);
    else { try { await deleteFiles(assets); setNotice("Wystawę i jej pliki usunięto."); } catch (cause) { setError(messageFrom(cause as { message?: string }, "Wystawę usunięto, ale nie wszystkie pliki.")); } await revalidateExhibitionData(); await verifyAndLoad(); }
  }

  function beginArtworkCreation() {
    resetArtworkForm();
    setIsCreatingArtwork(true);
  }

  function renderArtworkEditor() {
    return <>
      <form className="admin-form admin-editor admin-artwork-editor" id="admin-artwork-editor" onSubmit={saveArtwork} autoComplete="off"><h2 id="admin-artwork-editor-title">{editingArtwork ? "Edycja dzieła" : "Nowe dzieło"}</h2>
        <div className={`admin-artwork-images-row${editingArtwork ? "" : " is-single"}`}>
          <ImageField id="artwork-image" key={`artwork-image-${editingArtwork?.id ?? "new"}-${fileResetKey}`} multiple onChange={setArtworkFiles} />
          {editingArtwork && <div className="admin-image-list"><h3>Zdjęcia zapisane przy dziele</h3>{media.filter((asset) => asset.artwork_id === editingArtwork!.id && (asset.role === "thumbnail" || asset.role === "high_resolution")).sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0)).map((asset) => { const src = supabase?.storage.from(asset.storage_bucket).getPublicUrl(asset.storage_path).data.publicUrl; return <article className="admin-image-row" key={asset.id}>{src && <AdminHoverImage src={src} alt={String(asset.alt_text ?? "Zdjęcie dzieła")} width={asset.width ?? 1200} height={asset.height ?? 900} sizes="88px" />}<span>{asset.role === "thumbnail" ? "Główne" : "Dodatkowe"}</span><button className="admin-button admin-danger" type="button" disabled={busy} onClick={() => void removeArtworkImage(editingArtwork!, asset)}>Usuń zdjęcie</button></article>; })}{!media.some((asset) => asset.artwork_id === editingArtwork!.id && (asset.role === "thumbnail" || asset.role === "high_resolution")) && <p>To dzieło nie ma jeszcze zapisanych zdjęć.</p>}</div>}
        </div>
        {editingArtwork ? (() => {
          const wallViewAsset = media.find((asset) => asset.artwork_id === editingArtwork.id && asset.role === "wall_view");
          const wallViewSrc = wallViewAsset ? supabase?.storage.from(wallViewAsset.storage_bucket).getPublicUrl(wallViewAsset.storage_path).data.publicUrl : undefined;
          return <div className="admin-wall-view-editor">
            <h3>Rzut obrazu w galerii</h3>
            <p className="admin-help">To zdjęcie otworzy się po kliknięciu punktu na grafice sali. Najlepiej użyć ujęcia obrazu na wprost, z zachowanymi proporcjami.</p>
            {wallViewAsset && wallViewSrc ? <article className="admin-image-row">
              <AdminHoverImage src={wallViewSrc} alt={wallViewAsset.alt_text ?? `Rzut: ${editingArtwork.title || editingArtwork.slug}`} width={wallViewAsset.width ?? 1200} height={wallViewAsset.height ?? 900} sizes="160px" />
              <span>{wallViewAsset.width} × {wallViewAsset.height} px</span>
              <button className="admin-button admin-danger" type="button" disabled={busy} onClick={() => void removeArtworkImage(editingArtwork, wallViewAsset)}>Usuń rzut</button>
            </article> : <p>Brak dodanego rzutu.</p>}
            <ImageField id={`artwork-wall-view-${editingArtwork.id}`} label="Wybierz rzut obrazu" current={wallViewSrc} onChange={(files) => setWallViewFile(files[0] ?? null)} />
            {wallViewFile ? <div className="admin-form-actions"><span>{wallViewFile.name}</span><button className="admin-button" type="button" disabled={busy} onClick={() => void saveArtworkWallView(editingArtwork)}>{busy ? "Zapisuję…" : "Zapisz rzut"}</button></div> : null}
          </div>;
        })() : <p className="admin-help">Po zapisaniu dzieła możesz dodać jego osobny rzut na wprost. Rzuty są wymagane, aby hotspot sali otwierał zdjęcie obrazu.</p>}
        {artworkFiles.length > 0 && (
          <div className="admin-pending-files">
            <span className="admin-pending-files-title">Wybrane pliki do wgrania ({artworkFiles.length}):</span>
            <ul>
              {artworkFiles.map((file, idx) => (
                <li key={`${file.name}-${idx}`}>
                  {file.name} ({Math.round(file.size / 1024)} KB)
                </li>
              ))}
            </ul>
            <button type="button" className="admin-button" onClick={() => { setArtworkFiles([]); setFileResetKey((prev) => prev + 1); }}>Wyczyść wybrane pliki</button>
          </div>
        )}
                <div className="admin-field-grid admin-field-grid-2">
          <label className="admin-field">Tytuł<input value={artworkForm.title} onChange={(event) => setArtworkForm({ ...artworkForm, title: event.target.value })} onBlur={() => { if (!editingArtwork) setArtworkForm((current) => ({ ...current, slug: current.title.trim() ? slugify(current.title) : current.slug })); }} /></label>
          <label className="admin-field">Slug<input value={artworkForm.slug} onChange={(event) => setArtworkForm({ ...artworkForm, slug: event.target.value })} placeholder="tworzy-się-z-tytułu" /></label>
        </div>
        <label className="admin-field">Opis<textarea rows={3} value={artworkForm.description} onChange={(event) => setArtworkForm({ ...artworkForm, description: event.target.value })} /></label>
        <p className="admin-help">Aby dodać tłumaczenia, zapisz dzieło i wybierz „Edytuj”. Formularz tłumaczeń znajduje się pod edytorem.</p>
        <div className="admin-field-grid admin-field-grid-4">
          {[["year","Rok"],["size","Rozmiar"],["order","Kolejność w katalogu"]].map(([key,label]) => <label className="admin-field" key={key}>{label}<input type={key === "order" ? "number" : "text"} value={artworkForm[key]} onChange={(event) => setArtworkForm({ ...artworkForm, [key]: event.target.value })} /></label>)}
          <label className="admin-field">Miejsce<select value={artworkForm.place} onChange={(event) => setArtworkForm({ ...artworkForm, place: event.target.value })}>{artworkPlaces.map((place) => <option key={place} value={place}>{place}</option>)}</select></label>
        </div>
        <div className="admin-field-grid admin-price-grid">{currencies.map((currency) => <label className="admin-field" key={currency.code}>Cena {currency.code}<input type="number" min="0" step="0.01" value={priceForm[currency.code] ?? ""} onChange={(event) => updatePrice(currency.code, event.target.value)} /></label>)}</div>
        <div className="admin-field-grid admin-field-grid-3">
          {[ ["availability","Dostępność",["available","reserved","sold","gifted","not_for_sale"]], ["publication_status","Publikacja",["draft","published","hidden"]], ["sale_mode","Tryb sprzedaży",["direct","inquiry","none"]], ["method","Technika",["","Olej na płycie","Olej na płótnie","Ołówek na papierze"]], ["author","Autor",authors.map((a) => a.id)] ].map(([key,label,options]) => <label className="admin-field" key={String(key)}>{String(label)}<select value={artworkForm[String(key)] ?? ""} onChange={(event) => setArtworkForm({ ...artworkForm, [String(key)]: event.target.value })}><option value="">—</option>{(options as string[]).map((option) => { const author = authors.find((a) => a.id === option); return <option key={option} value={option}>{author ? author.name : option}</option>})}</select></label>)}
        </div>
        <div className="admin-checks">
          <label className="admin-check"><input type="checkbox" checked={artworkForm.frame === "true"} onChange={(event) => setArtworkForm({ ...artworkForm, frame: String(event.target.checked) })} /> Obraz w ramie</label>
          <label className="admin-check"><input type="checkbox" checked={artworkForm.is_main === "true"} onChange={(event) => setArtworkForm({ ...artworkForm, is_main: String(event.target.checked) })} /> Użyj jako tła strony głównej</label>
        </div>
        <fieldset className="admin-tag-picker"><legend>Tagi {selectedTags.length > 0 && <button type="button" className="admin-tag-clear" onClick={() => setSelectedTags([])}>(odznacz wszystkie)</button>}</legend>{tags.map((tag) => <label key={tag.id}><input type="checkbox" id={`tag-${tag.id}`} name={`tag-${tag.id}`} autoComplete="off" checked={selectedTags.includes(tag.id)} onChange={(event) => setSelectedTags(event.target.checked ? [...selectedTags, tag.id] : selectedTags.filter((id) => id !== tag.id))} /> {tag.name}</label>)}<div className="admin-new-tag"><label htmlFor="new-artwork-tag">Nowy tag</label><input id="new-artwork-tag" value={newArtworkTagName} onChange={(event) => setNewArtworkTagName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void addArtworkTag(); } }} placeholder="np. pejzaż" /><button type="button" className="admin-button" disabled={busy} onClick={() => void addArtworkTag()}>Dodaj i zaznacz</button></div></fieldset>
        <div className="admin-form-actions"><button className="button" disabled={busy}>{busy ? "Zapisuję…" : "Zapisz dzieło"}</button><button type="button" className="admin-button" onClick={resetArtworkForm}>Anuluj</button></div>
      </form>
      {editingArtwork && <AdminTranslations key={`artwork-${editingArtwork.id}`} kind="artwork" id={editingArtwork.id} />}
    </>;
  }

  async function logout() { await supabase?.auth.signOut(); setSignedIn(false); }

  if (checking) return <section className="admin-panel"><p>Sprawdzam dostęp do panelu…</p></section>;
  if (!signedIn) return <section className="admin-panel admin-login"><p className="eyebrow">Portfolio Cortez</p><h1>Panel administracyjny</h1><p>Zaloguj się na przypisane konto.</p>{error && <p className="admin-error">{error}</p>}<form onSubmit={handleLogin} className="admin-form"><label className="admin-field">E-mail<input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label><label className="admin-field">Hasło<input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label><button className="button" disabled={busy}>{busy ? "Logowanie…" : "Zaloguj się"}</button></form></section>;

  return <section className="admin-panel">
    <header className="admin-heading"><div><p className="eyebrow">Portfolio Cortez</p><h1>Panel administracyjny</h1></div><button type="button" className="admin-button" onClick={() => void logout()}>Wyloguj</button></header>
    <nav className="admin-tabs" aria-label="Sekcje panelu">
      <div
        className={`admin-tab-group${artworkMenuSuppressed ? " is-suppressed" : ""}`}
        onMouseLeave={() => setArtworkMenuSuppressed(false)}
        onKeyDown={(event) => { if (event.key === "Escape") setArtworkMenuOpen(false); }}
      >
        <button type="button" className={artworkSections.some((item) => item.id === section) ? "is-active" : ""} aria-haspopup="true" aria-expanded={artworkMenuOpen} onClick={() => { setArtworkMenuSuppressed(false); setArtworkMenuOpen((open) => !open); }}>Dzieła <span aria-hidden="true">▾</span></button>
        <div className={`admin-tab-menu${artworkMenuOpen ? " is-open" : ""}`}>
          {artworkSections.map((item) => <button key={item.id} type="button" className={section === item.id ? "is-active" : ""} onClick={() => { clearMessages(); setSection(item.id); resetArtworkForm(); resetAuthorForm(); setArtworkMenuOpen(false); setArtworkMenuSuppressed(true); (document.activeElement as HTMLElement | null)?.blur(); }}>{item.label}</button>)}
        </div>
      </div>
      {sections.map((item) => <button key={item.id} type="button" className={section === item.id ? "is-active" : ""} onClick={() => { clearMessages(); setSection(item.id); resetArtworkForm(); resetAuthorForm(); setArtworkMenuOpen(false); }}>{item.label}</button>)}
      <button type="button" className={`admin-tab-standalone${section === "orders" ? " is-active" : ""}`} onClick={() => { clearMessages(); setSection("orders"); resetArtworkForm(); resetAuthorForm(); setArtworkMenuOpen(false); }}>Zamówienia</button>
    </nav>
    {notice && <p className="admin-notice" role="status">{notice}</p>}{error && <p className="admin-error" role="alert">{error}</p>}

    {section === "photos" && (() => {
      const sortedAdminArtworks = [...adminCatalogArtworks].sort((a, b) => {
        const titleA = String(a.title || a.slug || "").toLowerCase();
        const titleB = String(b.title || b.slug || "").toLowerCase();
        if (artworkSortField === "title") {
          const cmp = titleA.localeCompare(titleB, "pl");
          if (cmp !== 0) {
            return artworkSortDirection === "asc" ? cmp : -cmp;
          }
          const orderA = Number(a.order ?? 0);
          const orderB = Number(b.order ?? 0);
          return artworkSortDirection === "asc" ? orderA - orderB : orderB - orderA;
        }
        if (artworkSortField === "date") {
          const dateA = Date.parse(a.createdAt ?? "") || 0;
          const dateB = Date.parse(b.createdAt ?? "") || 0;
          if (dateA !== dateB) {
            return artworkSortDirection === "asc" ? dateA - dateB : dateB - dateA;
          }
          return titleA.localeCompare(titleB, "pl");
        }
        const orderA = Number(a.order ?? 0);
        const orderB = Number(b.order ?? 0);
        if (orderA !== orderB) {
          return artworkSortDirection === "asc" ? orderA - orderB : orderB - orderA;
        }
        return titleA.localeCompare(titleB, "pl");
      });
      const filteredAdminArtworks = filterArtworks(sortedAdminArtworks, artworkSearch, adminFilters);
      const filterOptions = getArtworkFilterOptions(adminCatalogArtworks);
      const filterYears = [...filterOptions.years].reverse();
      const activeFilterCount = artworkFilterTextKeys.filter((key) => Boolean(adminFilters[key])).length + adminFilters.tags.length;
      const currencyFormat = currencies.find((currency) => currency.code === adminPriceCurrency);
      const formatAdminPrice = (price?: number) => typeof price === "number" && currencyFormat ? formatPrice(price, adminPriceCurrency, currencyFormat) : undefined;
      const filtersActive = Boolean(artworkSearch.trim()) || activeFilterCount > 0;

      return <div className="admin-columns admin-artworks-columns"><div><div className="admin-section-title"><h2>Dzieła i zdjęcia</h2><button className="admin-button" type="button" onClick={beginArtworkCreation}>+ Dodaj dzieło</button></div>
        <div className="admin-sort-bar">
          <span>Sortuj po:</span>
          <select value={artworkSortField} onChange={(e) => setArtworkSortField(e.target.value as "order" | "title" | "date")} aria-label="Pole sortowania">
            <option value="order">Kolejność (order)</option>
            <option value="title">Nazwa (tytuł)</option>
            <option value="date">Data dodania</option>
          </select>
          <button type="button" className="admin-button" onClick={() => setArtworkSortDirection((dir) => (dir === "asc" ? "desc" : "asc"))} title={artworkSortDirection === "asc" ? "Zmień na malejąco (DESC)" : "Zmień na rosnąco (ASC)"}>
            {artworkSortDirection === "asc" ? "ASC ↑" : "DESC ↓"}
          </button>
          <label className="admin-artwork-search">Szukaj dzieła<input type="search" value={artworkSearch} onChange={(event) => setArtworkSearch(event.target.value)} placeholder="Tytuł lub slug" /></label>
          <div className="catalog-filter admin-artwork-filter" ref={adminFilterRef}>
            <button ref={adminFilterToggleRef} type="button" className="filter-toggle" onClick={() => setAdminFilterOpen((open) => !open)} aria-expanded={adminFilterOpen} aria-controls="admin-artwork-filters" aria-label={activeFilterCount ? `Filtruj dzieła, aktywne filtry: ${activeFilterCount}` : "Filtruj dzieła"}>
              <SlidersHorizontal size={20} aria-hidden="true" />
              {activeFilterCount > 0 && <span className="filter-count">{activeFilterCount}</span>}
            </button>
            {adminFilterOpen && <div className="filter-popup" id="admin-artwork-filters" role="region" aria-labelledby="admin-filter-title">
              <h2 id="admin-filter-title">Filtruj dzieła</h2>
              <div className="filter-grid">
                <label className="filter-field">Status sprzedaży
                  <select value={adminFilters.availability} onChange={(event) => setAdminFilters({ ...adminFilters, availability: event.target.value })}>
                    <option value="">Wszystkie</option>
                    {Object.entries(availabilityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <label className="filter-field">Status opublikowania
                  <select value={adminFilters.publicationStatus} onChange={(event) => setAdminFilters({ ...adminFilters, publicationStatus: event.target.value })}>
                    <option value="">Wszystkie</option>
                    <option value="published">Opublikowane</option>
                    <option value="draft">Szkic</option>
                    <option value="hidden">Ukryte</option>
                  </select>
                </label>
                <label className="filter-field">Miejsce
                  <select value={adminFilters.place} onChange={(event) => setAdminFilters({ ...adminFilters, place: event.target.value })}>
                    <option value="">Wszystkie</option>
                    <option value={artworkFilterMissingValue}>- brak -</option>
                    {filterOptions.places.map((place) => <option key={place} value={place}>{place}</option>)}
                  </select>
                </label>
                <label className="filter-field">Rok namalowania
                  <select value={adminFilters.year} onChange={(event) => setAdminFilters({ ...adminFilters, year: event.target.value })}>
                    <option value="">Wszystkie</option>
                    <option value={artworkFilterMissingValue}>- brak -</option>
                    {filterYears.map((year) => <option key={year} value={year}>{year}</option>)}
                  </select>
                </label>
                <label className="filter-field">Technika
                  <select value={adminFilters.method} onChange={(event) => setAdminFilters({ ...adminFilters, method: event.target.value })}>
                    <option value="">Wszystkie</option>
                    <option value={artworkFilterMissingValue}>- brak -</option>
                    {filterOptions.methods.map((method) => <option key={method} value={method}>{method}</option>)}
                  </select>
                </label>
                <label className="filter-field">Cena do ({adminPriceCurrency})
                  <input type="number" min="0" value={adminFilters.priceMax} onChange={(event) => setAdminFilters({ ...adminFilters, priceMax: event.target.value })} placeholder="np. 5000" />
                </label>
                <label className="filter-field">Rama
                  <select value={adminFilters.frame} onChange={(event) => setAdminFilters({ ...adminFilters, frame: event.target.value })}>
                    <option value="">Wszystkie</option><option value="yes">Z ramą</option><option value="no">Bez ramy</option>
                  </select>
                </label>
                <label className="filter-field">Orientacja
                  <select value={adminFilters.orientation} onChange={(event) => setAdminFilters({ ...adminFilters, orientation: event.target.value })}>
                    <option value="">Wszystkie</option><option value="vertical">Pionowa</option><option value="horizontal">Pozioma</option>
                  </select>
                </label>
                <label className="filter-field">Wielkość
                  <select value={adminFilters.sizeCategory} onChange={(event) => setAdminFilters({ ...adminFilters, sizeCategory: event.target.value })}>
                    <option value="">Wszystkie</option><option value="small">Małe (&lt;40 cm)</option><option value="medium">Średnie (40–89,99 cm)</option><option value="large">Duże (od 90 cm)</option>
                  </select>
                </label>
                <label className="filter-field">Rozmiar
                  <select value={adminFilters.size} onChange={(event) => setAdminFilters({ ...adminFilters, size: event.target.value })}>
                    <option value="">Wszystkie</option>
                    <option value={artworkFilterMissingValue}>- brak -</option>
                    {filterOptions.sizes.map((size) => <option key={size} value={size}>{size}</option>)}
                  </select>
                </label>
                {filterOptions.tags.length > 0 && <details className="filter-tags-details">
                  <summary>Tagi{adminFilters.tags.length ? ` (${adminFilters.tags.length})` : ""}</summary>
                  <div className="admin-tag-picker filter-tags">
                    <label>
                      <input
                        type="checkbox"
                        checked={adminFilters.tags.includes(artworkFilterMissingValue)}
                        onChange={(event) => setAdminFilters({ ...adminFilters, tags: event.target.checked ? [artworkFilterMissingValue] : [] })}
                      /> - brak -
                    </label>
                    {filterOptions.tags.map((tag) => (
                      <label key={tag.id}>
                        <input
                          type="checkbox"
                          checked={adminFilters.tags.includes(tag.id)}
                          onChange={(event) => setAdminFilters({
                            ...adminFilters,
                            tags: event.target.checked
                              ? [...adminFilters.tags.filter((id) => id !== artworkFilterMissingValue), tag.id]
                              : adminFilters.tags.filter((id) => id !== tag.id),
                          })}
                        /> {tag.name}
                      </label>
                    ))}
                  </div>
                </details>}
              </div>
              <div className="filter-actions">
                <button type="button" className="button button-secondary" onClick={() => setAdminFilters(emptyArtworkFilters)}>Wyczyść filtry</button>
                <button type="button" className="button" onClick={() => { setAdminFilterOpen(false); adminFilterToggleRef.current?.focus(); }}>Zamknij</button>
              </div>
            </div>}
          </div>
          <label className="catalog-sort admin-price-currency">Waluta
            <select aria-label="Waluta cen" value={adminPriceCurrency} onChange={(event) => setAdminPriceCurrencyState(event.target.value)}>
              {currencies.map((currency) => <option key={currency.code} value={currency.code}>{currency.code}</option>)}
            </select>
          </label>
          <div className="admin-view-toggle" role="group" aria-label="Widok dzieł">
            <button type="button" className={adminArtworkView === "grid" ? "is-active" : ""} aria-pressed={adminArtworkView === "grid"} onClick={() => setAdminArtworkView("grid")}><LayoutGrid size={15} aria-hidden="true" /> Zdjęcia</button>
            <button type="button" className={adminArtworkView === "list" ? "is-active" : ""} aria-pressed={adminArtworkView === "list"} onClick={() => setAdminArtworkView("list")}><List size={15} aria-hidden="true" /> Lista</button>
          </div>
        </div>
        {adminArtworkView === "grid" ? (
          <div className="admin-artwork-grid">
            {filteredAdminArtworks.map((artwork) => {
              const title = artwork.title || artwork.slug;
              const meta = [artwork.year, artwork.size, formatAdminPrice(artwork.price), artwork.publicationStatus].filter(Boolean).join(" · ");
              return <article id={`admin-artwork-${artwork.id}`} className="artwork-card admin-artwork-card" key={artwork.id}>
                <button type="button" className="artwork-card-image admin-artwork-card-image" onClick={() => editArtwork(artwork.raw)} aria-label={`Edytuj dzieło: ${title}`}>
                  {artwork.thumbnail ? <Image src={artwork.thumbnail.src} alt={artwork.thumbnail.alt} width={artwork.thumbnail.width} height={artwork.thumbnail.height} sizes="(max-width: 700px) 50vw, (max-width: 1200px) 25vw, 16vw" unoptimized /> : <span className="admin-artwork-card-placeholder">Brak zdjęcia</span>}
                </button>
                <div className="artwork-card-copy admin-artwork-card-copy">
                  <div className="artwork-card-info">
                    <h2 className="artwork-card-title" title={title}>{title}</h2>
                    <small className="admin-artwork-card-meta">{meta}</small>
                  </div>
                  <span className={`status status-${artwork.availability}`}>{availabilityLabels[artwork.availability]}</span>
                </div>
                <div className="admin-artwork-card-actions">
                  <button type="button" className="admin-button" aria-haspopup="dialog" onClick={() => editArtwork(artwork.raw)}>Edytuj</button>
                  <a className="admin-button" href={`/dziela/${artwork.slug}`} target="_blank" rel="noreferrer">Podgląd</a>
                  <button type="button" className="admin-button admin-danger" onClick={() => void removeArtwork(artwork.raw)}>Usuń</button>
                </div>
              </article>;
            })}
          </div>
        ) : (
          <div className="admin-list">{filteredAdminArtworks.map((artwork) => {
            const src = artwork.thumbnail?.src ?? null;
            return <article id={`admin-artwork-${artwork.id}`} className="admin-artwork-record" key={artwork.id}>
              <div className="admin-row">{src && <AdminHoverImage src={src} alt={`Podgląd: ${artwork.title || artwork.slug}`} width={artwork.thumbnail?.width ?? 1200} height={artwork.thumbnail?.height ?? 900} sizes="64px" className="admin-artwork-thumbnail" />}<div><strong>{artwork.title || artwork.slug}</strong><small>Kolejność: {String(artwork.order ?? 0)} · {artwork.slug} · {artwork.publicationStatus}</small></div><button className="admin-button" type="button" aria-haspopup="dialog" onClick={() => editArtwork(artwork.raw)}>Edytuj</button><button className="admin-button admin-danger" type="button" onClick={() => void removeArtwork(artwork.raw)}>Usuń</button></div>
            </article>;
          })}</div>
        )}
        {!filteredAdminArtworks.length && <p>{filtersActive ? "Brak dzieł pasujących do wyszukiwania i filtrów." : "Brak dzieł w bazie."}</p>}</div>
      {false && <><form className="admin-form admin-editor" onSubmit={saveArtwork} autoComplete="off"><h2>{editingArtwork ? "Edycja dzieła" : "Nowe dzieło"}</h2><ImageField id="artwork-image" key={`artwork-image-${editingArtwork?.id ?? "new"}-${fileResetKey}`} multiple onChange={setArtworkFiles} />
        {artworkFiles.length > 0 && (
          <div className="admin-pending-files">
            <span className="admin-pending-files-title">Wybrane pliki do wgrania ({artworkFiles.length}):</span>
            <ul>
              {artworkFiles.map((file, idx) => (
                <li key={`${file.name}-${idx}`}>
                  {file.name} ({Math.round(file.size / 1024)} KB)
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="admin-button"
              onClick={() => {
                setArtworkFiles([]);
                setFileResetKey((prev) => prev + 1);
              }}
            >
              Wyczyść wybrane pliki
            </button>
          </div>
        )}
        {editingArtwork && <div className="admin-image-list"><h3>Zdjęcia zapisane przy dziele</h3>{media.filter((asset) => asset.artwork_id === editingArtwork!.id && (asset.role === "thumbnail" || asset.role === "high_resolution")).sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0)).map((asset) => { const src = supabase?.storage.from(asset.storage_bucket).getPublicUrl(asset.storage_path).data.publicUrl; return <article className="admin-image-row" key={asset.id}>{src && <Image src={src} alt={String(asset.alt_text ?? "")} width={88} height={88} unoptimized />}<span>{asset.role === "thumbnail" ? "Główne" : "Dodatkowe"}</span><button className="admin-button admin-danger" type="button" disabled={busy} onClick={() => void removeArtworkImage(editingArtwork!, asset)}>Usuń zdjęcie</button></article>; })}{!media.some((asset) => asset.artwork_id === editingArtwork!.id && (asset.role === "thumbnail" || asset.role === "high_resolution")) && <p>To dzieło nie ma jeszcze zapisanych zdjęć.</p>}</div>}
        <div className="admin-field-grid admin-field-grid-2">
          <label className="admin-field">Tytuł<input value={artworkForm.title} onChange={(event) => setArtworkForm({ ...artworkForm, title: event.target.value })} onBlur={() => { if (!editingArtwork) setArtworkForm((current) => ({ ...current, slug: current.title.trim() ? slugify(current.title) : current.slug })); }} /></label>
          <label className="admin-field">Slug<input value={artworkForm.slug} onChange={(event) => setArtworkForm({ ...artworkForm, slug: event.target.value })} placeholder="tworzy-się-z-tytułu" /></label>
        </div>
        <label className="admin-field">Opis<textarea rows={3} value={artworkForm.description} onChange={(event) => setArtworkForm({ ...artworkForm, description: event.target.value })} /></label>
        <p className="admin-help">Aby dodać tłumaczenia, zapisz dzieło i wybierz „Edytuj”. Formularz tłumaczeń znajduje się pod edytorem.</p>
        <div className="admin-field-grid admin-field-grid-4">
          {[["year","Rok"],["size","Rozmiar"],["order","Kolejność w katalogu"]].map(([key,label]) => <label className="admin-field" key={key}>{label}<input type={key === "order" ? "number" : "text"} value={artworkForm[key]} onChange={(event) => setArtworkForm({ ...artworkForm, [key]: event.target.value })} /></label>)}
          <label className="admin-field">Miejsce<select value={artworkForm.place} onChange={(event) => setArtworkForm({ ...artworkForm, place: event.target.value })}>{artworkPlaces.map((place) => <option key={place} value={place}>{place}</option>)}</select></label>
        </div>
        <div className="admin-field-grid admin-price-grid">{currencies.map((currency) => <label className="admin-field" key={currency.code}>Cena {currency.code}<input type="number" min="0" step="0.01" value={priceForm[currency.code] ?? ""} onChange={(event) => updatePrice(currency.code, event.target.value)} /></label>)}</div>
        <div className="admin-field-grid admin-field-grid-3">
          {[ ["availability","Dostępność",["available","reserved","sold","gifted","not_for_sale"]], ["publication_status","Publikacja",["draft","published","hidden"]], ["sale_mode","Tryb sprzedaży",["direct","inquiry","none"]], ["method","Technika",["","Olej na płycie","Olej na płótnie","Ołówek na papierze"]], ["author","Autor",authors.map((a) => a.id)] ].map(([key,label,options]) => <label className="admin-field" key={String(key)}>{String(label)}<select value={artworkForm[String(key)] ?? ""} onChange={(event) => setArtworkForm({ ...artworkForm, [String(key)]: event.target.value })}><option value="">—</option>{(options as string[]).map((option) => { const author = authors.find((a) => a.id === option); return <option key={option} value={option}>{author ? author.name : option}</option>})}</select></label>)}
        </div>
        <div className="admin-checks">
          <label className="admin-check"><input type="checkbox" checked={artworkForm.frame === "true"} onChange={(event) => setArtworkForm({ ...artworkForm, frame: String(event.target.checked) })} /> Obraz w ramie</label>
          <label className="admin-check"><input type="checkbox" checked={artworkForm.is_main === "true"} onChange={(event) => setArtworkForm({ ...artworkForm, is_main: String(event.target.checked) })} /> Użyj jako tła strony głównej</label>
        </div>
        <fieldset className="admin-tag-picker"><legend>Tagi {selectedTags.length > 0 && <button type="button" className="admin-tag-clear" onClick={() => setSelectedTags([])}>(odznacz wszystkie)</button>}</legend>{tags.map((tag) => <label key={tag.id}><input type="checkbox" id={`tag-${tag.id}`} name={`tag-${tag.id}`} autoComplete="off" checked={selectedTags.includes(tag.id)} onChange={(event) => setSelectedTags(event.target.checked ? [...selectedTags, tag.id] : selectedTags.filter((id) => id !== tag.id))} /> {tag.name}</label>)}<div className="admin-new-tag"><label htmlFor="new-artwork-tag">Nowy tag</label><input id="new-artwork-tag" value={newArtworkTagName} onChange={(event) => setNewArtworkTagName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void addArtworkTag(); } }} placeholder="np. pejzaż" /><button type="button" className="admin-button" disabled={busy} onClick={() => void addArtworkTag()}>Dodaj i zaznacz</button></div></fieldset>
        <div className="admin-form-actions"><button className="button" disabled={busy}>{busy ? "Zapisuję…" : "Zapisz dzieło"}</button>{editingArtwork && <button type="button" className="admin-button" onClick={resetArtworkForm}>Anuluj edycję</button>}</div>
      </form></>}</div>;
    })()}

    {section === "tags" && (() => {
      const tagCounts = new Map<string, number>();
      for (const link of artworkTags) tagCounts.set(link.tag_id, (tagCounts.get(link.tag_id) ?? 0) + 1);
      const sortedTags = [...tags].sort((first, second) => (tagCounts.get(second.id) ?? 0) - (tagCounts.get(first.id) ?? 0) || first.name.localeCompare(second.name, "pl", { sensitivity: "base", numeric: true }));
      return <div className="admin-columns"><div><h2>Tagi</h2><div className="admin-list">{sortedTags.map((tag) => {
        const count = tagCounts.get(tag.id) ?? 0;
        return <article className="admin-row" key={tag.id}><div><strong>{tag.name}</strong><small className="admin-tag-count">{formatArtworkCount(count)}</small></div><button className="admin-button" type="button" onClick={() => { setEditingTag(tag); setTagName(tag.name); }}>Edytuj</button><button className="admin-button admin-danger" type="button" onClick={() => void removeTag(tag)}>Usuń</button></article>;
      })}{!sortedTags.length && <p>Brak tagów.</p>}</div></div><form className="admin-form admin-editor" onSubmit={saveTag}><h2>{editingTag ? "Edycja tagu" : "Nowy tag"}</h2><label className="admin-field">Nazwa<input required value={tagName} onChange={(event) => setTagName(event.target.value)} /></label><div className="admin-form-actions"><button className="button" disabled={busy}>Zapisz tag</button>{editingTag && <button className="admin-button" type="button" onClick={() => { setEditingTag(null); setTagName(""); }}>Anuluj</button>}</div><p className="admin-help">Tag może być współdzielony przez wiele dzieł. Usunięcie odłącza go od wszystkich dzieł.</p></form></div>;
    })()}
    {section === "authors" && <div className="admin-columns"><div><h2>Autorzy</h2><div className="admin-list">{authors.map((author) => <article className="admin-row" key={author.id}><strong>{author.name}</strong><small>{author.slug}</small><button className="admin-button" type="button" onClick={() => { setEditingAuthor(author); setAuthorForm({ slug: author.slug, name: author.name }); }}>Edytuj</button><button className="admin-button admin-danger" type="button" onClick={() => void removeAuthor(author)}>Usuń</button></article>)}{!authors.length && <p>Brak autorów.</p>}</div></div><form className="admin-form admin-editor" onSubmit={saveAuthor}><h2>{editingAuthor ? "Edycja autora" : "Nowy autor"}</h2><label className="admin-field">Nazwa<input required value={authorForm.name} onChange={(event) => setAuthorForm({ ...authorForm, name: event.target.value })} /></label><label className="admin-field">Slug<input value={authorForm.slug} onChange={(event) => setAuthorForm({ ...authorForm, slug: event.target.value })} placeholder="tworzy-się-z-nazwy" /></label><div className="admin-form-actions"><button className="button" disabled={busy}>{busy ? "Zapisuję…" : "Zapisz autora"}</button>{editingAuthor && <button className="admin-button" type="button" onClick={resetAuthorForm}>Anuluj</button>}</div><p className="admin-help">Autor może być przypisany do wielu dzieł. Usunięcie autora ustawia autora dzieła na pustego.</p></form></div>}

    {section === "orders" && (() => {
      return <section className="admin-orders">
        <div className="admin-section-title"><h2>Zamówienia</h2></div>
        <form className="admin-form admin-inline-form admin-order-form" onSubmit={createManualOrder}>
          <h2>Dodaj zamówienie ręcznie</h2>
          <p className="admin-help">Wybrany obraz zostanie automatycznie zarezerwowany na 7 dni.</p>
          <div className="admin-field-grid">
            <label className="admin-field">Obraz
              <select required value={manualOrderArtworkId} disabled={busy} onChange={(event) => selectManualOrderArtwork(event.target.value)}>
                <option value="">Wybierz obraz</option>
                {artworks.map((artwork) => {
                  const availability = String(artwork.availability || "");
                  return <option key={artwork.id} value={artwork.id} disabled={availability !== "available"}>
                    {artwork.title || artwork.slug}{artwork.size ? ` — ${artwork.size}` : ""}{availability !== "available" ? ` (${availabilityLabels[availability as keyof typeof availabilityLabels] ?? availability})` : ""}
                  </option>;
                })}
              </select>
            </label>
            <label className="admin-field">E-mail<input type="email" required value={manualOrderEmail} disabled={busy} onChange={(event) => setManualOrderEmail(event.target.value)} placeholder="klient@example.com" /></label>
          </div>
          <div className="admin-field-grid">
            <label className="admin-field">Cena<input type="number" min="0" step="0.01" value={manualOrderPrice} disabled={busy} onChange={(event) => setManualOrderPrice(event.target.value)} placeholder="np. 5000" /></label>
            <label className="admin-field">Waluta
              <select value={manualOrderCurrency} disabled={busy || !currencies.length} onChange={(event) => selectManualOrderCurrency(event.target.value)}>
                {currencies.map((currency) => <option key={currency.code} value={currency.code}>{currency.code}</option>)}
              </select>
            </label>
          </div>
          <div className="admin-form-actions"><button className="button" disabled={busy || !manualOrderArtworkId || !manualOrderEmail}>Dodaj zamówienie</button></div>
        </form>
        <p className="admin-help">Zmiana statusu na „Anulowane” przywraca obraz do sprzedaży, a „Sprzedane” oznacza obraz jako sprzedany.</p>
        {reservations.length ? <div className="admin-table-scroll">
          <table className="admin-orders-table">
            <thead><tr><th>Data</th><th>E-mail</th><th>Obraz</th><th>Rozmiar</th><th>Cena</th><th>Waluta</th><th>Status</th></tr></thead>
            <tbody>{reservations.map((reservation) => {
              const artwork = Array.isArray(reservation.artworks) ? reservation.artworks[0] : reservation.artworks;
              const currencyFormat = currencies.find((currency) => currency.code === reservation.currency_code);
              const price = typeof reservation.price_amount === "number"
                ? currencyFormat && reservation.currency_code
                  ? formatPrice(reservation.price_amount, reservation.currency_code, currencyFormat)
                  : `${reservation.price_amount} ${reservation.currency_code ?? ""}`.trim()
                : "—";
              return <tr key={reservation.id}>
                <td>{new Date(reservation.created_at || reservation.reserved_at).toLocaleString("pl-PL")}</td>
                <td><a href={`mailto:${reservation.buyer_email}`}>{reservation.buyer_email}</a></td>
                <td>{artwork?.title || reservation.artwork_id}</td>
                <td>{artwork?.size || "—"}</td>
                <td>{price}</td>
                <td>{reservation.currency_code || "—"}</td>
                <td>
                  <select className="admin-order-status" value={reservation.status} disabled={busy} onChange={(event) => void updateOrderStatus(reservation, event.target.value)}>
                    <option value="active">Złożone</option>
                    <option value="cancelled">Anulowane</option>
                    <option value="completed">Sprzedane</option>
                    {reservation.status === "expired" ? <option value="expired" disabled>Wygasłe</option> : null}
                  </select>
                </td>
              </tr>;
            })}</tbody>
          </table>
        </div> : <p>Brak zamówień.</p>}
      </section>;
    })()}

    {section === "gallery" && (() => {
      const sortRooms = (a: Room, b: Room) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0) || String(a.label || a.slug).localeCompare(String(b.label || b.slug), "pl");
      const primaryRooms = rooms.filter((room) => room.is_primary && room.kind !== "view").sort(sortRooms);
      const childrenOf = (id: string) => rooms.filter((room) => room.parent_room_id === id).sort(sortRooms);
      const roomImageSrc = (roomId: string) => {
        const image = media.find((asset) => asset.room_id === roomId && asset.role === "room_image");
        return image ? supabase?.storage.from(image.storage_bucket).getPublicUrl(image.storage_path).data.publicUrl ?? null : null;
      };
      const toggleRoom = (id: string) => setExpandedRooms((current) => {
        const next = new Set(current);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
      });
      const renderRoomRow = (room: Room) => {
        const children = childrenOf(room.id);
        const hasChildren = children.length > 0;
        const isView = room.kind === "view";
        const src = roomImageSrc(room.id);
        const assignedArtwork = room.artwork_id ? artworks.find((artwork) => artwork.id === room.artwork_id) : undefined;
        const parent = room.parent_room_id ? rooms.find((candidate) => candidate.id === room.parent_room_id) : undefined;
        return <div className="admin-room-node" key={room.id}>
          <article className="admin-row admin-room-row">
            <button
              className="admin-room-summary"
              type="button"
              aria-expanded={hasChildren ? expandedRooms.has(room.id) : undefined}
              onClick={() => toggleRoom(room.id)}
              disabled={!hasChildren}
            >
              <span className="admin-room-chevron" aria-hidden="true">{hasChildren ? (expandedRooms.has(room.id) ? "▾" : "▸") : ""}</span>
              {src && <Image src={src} alt="" width={64} height={64} unoptimized />}
              <span className="admin-room-copy">
                <strong>{room.label || room.slug}{room.is_primary ? " · główne" : ""}</strong>
                <small>
                  {isView
                    ? `Widok${assignedArtwork ? ` · ${assignedArtwork.title || assignedArtwork.slug}` : " · brak dzieła"}`
                    : room.parent_room_id
                      ? `Pomieszczenie podrzędne: ${parent?.label || parent?.slug || "—"}`
                      : "Pomieszczenie główne"}
                  {room.is_published ? "" : " · nieopublikowane"}
                </small>
              </span>
            </button>
            <button className="admin-button" type="button" onClick={() => isView ? editView(room) : editRoom(room)}>Edytuj</button>
            <button className="admin-button admin-danger" type="button" onClick={() => void removeRoom(room)}>Usuń</button>
          </article>
          {hasChildren && expandedRooms.has(room.id) ? (
            <div className="admin-room-children">
              {children.map((child) => renderRoomRow(child))}
            </div>
          ) : null}
        </div>;
      };
      return <div className="admin-columns"><div>
        <div className="admin-section-title">
          <h2>Pomieszczenia</h2>
          <div className="admin-form-actions">
            <button className="admin-button" type="button" onClick={beginRoomCreation}>+ Dodaj pomieszczenie</button>
            <button className="admin-button" type="button" onClick={beginViewCreation}>+ Dodaj widok</button>
          </div>
        </div>
        <div className="admin-list admin-room-tree">
          {primaryRooms.map((room) => renderRoomRow(room))}
          {!primaryRooms.length && <p>Utwórz pomieszczenie główne, a następnie dodaj do niego pokoje i widoki.</p>}
        </div>
      </div>
      {galleryForm === "room" ? (
        <form className="admin-form admin-editor" onSubmit={saveRoom}><h2>{editingRoom ? "Edycja pomieszczenia" : "Nowe pomieszczenie"}</h2>
          <ImageField id="room-image" key={`room-image-${editingRoom?.id ?? "new"}`} label="Zdjęcie" current={editingRoom ? roomImageSrc(editingRoom.id) ?? undefined : undefined} onChange={(files) => setRoomFile(files[0] ?? null)} />
          <label className="admin-field">Nazwa<input required value={String(roomForm.label)} onChange={(event) => setRoomForm({ ...roomForm, label: event.target.value, slug: roomForm.slug || slugify(event.target.value) })} /></label>
          <label className="admin-field">Slug<input value={String(roomForm.slug)} onChange={(event) => setRoomForm({ ...roomForm, slug: event.target.value })} /></label>
          <label className="admin-check"><input type="checkbox" checked={roomForm.is_primary === true} onChange={(event) => setRoomForm({ ...roomForm, is_primary: event.target.checked, parent_room_id: "" })} /> Pomieszczenie główne</label>
          {roomForm.is_primary !== true && <label className="admin-field">Nadrzędne pomieszczenie<select required value={String(roomForm.parent_room_id)} onChange={(event) => setRoomForm({ ...roomForm, parent_room_id: event.target.value })}><option value="">Wybierz główne</option>{rooms.filter((room) => room.is_primary && room.kind !== "view" && room.id !== editingRoom?.id).map((room) => <option value={room.id} key={room.id}>{room.label || room.slug}</option>)}</select></label>}
          <label className="admin-field">Kolejność<input type="number" value={String(roomForm.sort_order)} onChange={(event) => setRoomForm({ ...roomForm, sort_order: event.target.value })} /></label>
          <label className="admin-check"><input type="checkbox" checked={roomForm.is_published === true} onChange={(event) => setRoomForm({ ...roomForm, is_published: event.target.checked })} /> Opublikowane</label>
          <div className="admin-form-actions"><button className="button" disabled={busy}>Zapisz pomieszczenie</button>{editingRoom && <button type="button" className="admin-button" onClick={resetRoomForm}>Anuluj</button>}</div>
        </form>
      ) : (
        <form className="admin-form admin-editor" onSubmit={saveView}><h2>{editingView ? "Edycja widoku" : "Nowy widok"}</h2>
          <ImageField id="view-image" key={`view-image-${editingView?.id ?? "new"}`} label="Zdjęcie" current={editingView ? roomImageSrc(editingView.id) ?? undefined : undefined} onChange={(files) => setViewFile(files[0] ?? null)} />
          <label className="admin-field">Nazwa<input required value={String(viewForm.label)} onChange={(event) => setViewForm({ ...viewForm, label: event.target.value, slug: viewForm.slug || slugify(event.target.value) })} /></label>
          <label className="admin-field">Slug<input value={String(viewForm.slug)} onChange={(event) => setViewForm({ ...viewForm, slug: event.target.value })} /></label>
          <label className="admin-field">Pomieszczenie nadrzędne<select required value={String(viewForm.parent_room_id)} onChange={(event) => setViewForm({ ...viewForm, parent_room_id: event.target.value })}><option value="">Wybierz pomieszczenie</option>{rooms.filter((room) => room.kind === "room").sort(sortRooms).map((room) => <option value={room.id} key={room.id}>{room.label || room.slug}{room.is_primary ? " · główne" : ""}</option>)}</select></label>
          <label className="admin-field">Przypisane dzieło<select value={String(viewForm.artwork_id)} onChange={(event) => setViewForm({ ...viewForm, artwork_id: event.target.value })}><option value="">—</option>{artworks.map((artwork) => <option key={artwork.id} value={artwork.id}>{artwork.title || artwork.slug}</option>)}</select></label>
          <label className="admin-check"><input type="checkbox" checked={viewForm.is_published === true} onChange={(event) => setViewForm({ ...viewForm, is_published: event.target.checked })} /> Opublikowane</label>
          <div className="admin-form-actions"><button className="button" disabled={busy}>Zapisz widok</button>{editingView && <button type="button" className="admin-button" onClick={resetViewForm}>Anuluj</button>}</div>
          <p className="admin-help">Widok to zdjęcie dzieła na ścianie przypisane do pomieszczenia. Hotspoty na zdjęciu pomieszczenia mogą prowadzić do widoków.</p>
        </form>
      )}
      </div>;
    })()}

    {section === "gallery" && <section className="admin-room-hotspot-section">
      <h2>Oznacz na zdjęciu</h2>
      <label className="admin-field admin-room-hotspot-room-select">Wybierz pomieszczenie do oznaczenia
        <select value={hotspotRoomId ?? ""} onChange={(event) => setHotspotRoomId(event.target.value || null)}>
          <option value="">Wybierz pomieszczenie</option>
          {rooms.filter((room) => room.kind === "room").map((room) => <option value={room.id} key={room.id}>{room.label || room.slug}</option>)}
        </select>
      </label>
      {hotspotRoomId ? (() => {
        const room = rooms.find((candidate) => candidate.id === hotspotRoomId);
        const roomImage = media.find((asset) => asset.room_id === hotspotRoomId && asset.role === "room_image");
        if (!room) return <p className="admin-error">Nie znaleziono pomieszczenia.</p>;
        if (!roomImage) return <p className="admin-help">Najpierw dodaj zdjęcie pomieszczenia w formularzu pomieszczenia.</p>;
        const hotspotArtworks = artworks.map((artwork) => ({
          id: artwork.id,
          slug: artwork.slug,
          title: artwork.title,
          isPublished: artwork.publication_status === "published",
        }));
        const hotspotViews = rooms
          .filter((candidate) => candidate.kind === "view" && candidate.parent_room_id === room.id && candidate.is_published)
          .filter((candidate) => media.some((asset) => asset.room_id === candidate.id && asset.role === "room_image" && asset.is_public))
          .map((candidate) => {
            const artwork = candidate.artwork_id ? artworks.find((item) => item.id === candidate.artwork_id) : undefined;
            return { id: candidate.id, slug: candidate.slug, label: candidate.label, artworkTitle: artwork?.title ?? null };
          });
        const hotspotTargetRooms = rooms
          .filter((candidate) => candidate.kind === "room" && candidate.parent_room_id === room.id && candidate.is_published)
          .filter((candidate) => media.some((asset) => asset.room_id === candidate.id && asset.role === "room_image" && asset.is_public))
          .map((candidate) => ({ id: candidate.id, slug: candidate.slug, label: candidate.label }));
        return <AdminRoomHotspotEditor
          key={room.id}
          roomId={room.id}
          roomLabel={room.label || room.slug}
          image={{
            src: supabase?.storage.from(roomImage.storage_bucket).getPublicUrl(roomImage.storage_path).data.publicUrl ?? "",
            alt: roomImage.alt_text || room.label || room.slug,
            width: roomImage.width || 1200,
            height: roomImage.height || 800,
          }}
          artworks={hotspotArtworks}
          views={hotspotViews}
          targetRooms={hotspotTargetRooms}
          onClose={() => setHotspotRoomId(null)}
        />;
      })() : <p className="admin-help">Wybierz pomieszczenie, aby zaznaczyć obrysy dzieł na jego zdjęciu.</p>}
    </section>}

    {section === "exhibitions" && <div className="admin-columns">
      <div>
        <div className="admin-section-title">
          <h2>Wystawy</h2>
          <button className="admin-button" type="button" onClick={() => { setEditingExhibition(null); setExhibitionForm(emptyExhibition); setExhibitionFiles([]); }}>+ Dodaj wystawę</button>
        </div>
        <div className="admin-list">
          {exhibitions.map((exhibition) => {
            const images = media.filter((asset) => asset.exhibition_id === exhibition.id).sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0));
            const image = images[0];
            const src = image ? supabase?.storage.from(image.storage_bucket).getPublicUrl(image.storage_path).data.publicUrl : null;
            return <article className="admin-row" key={exhibition.id}>
              {src && <Image src={src} alt="" width={64} height={64} unoptimized />}
              <div><strong>{exhibition.title}</strong><small>{exhibition.slug} · {String(exhibition.venue || "bez miejsca")} · {images.length} zdjęć</small></div>
              <button className="admin-button" type="button" onClick={() => editExhibition(exhibition)}>Edytuj</button>
              <button className="admin-button admin-danger" type="button" onClick={() => void removeExhibition(exhibition)}>Usuń</button>
            </article>;
          })}
          {!exhibitions.length && <p>Brak wystaw.</p>}
        </div>
      </div>
      <form className="admin-form admin-editor" onSubmit={saveExhibition}>
        <h2>{editingExhibition ? "Edycja wystawy" : "Nowa wystawa"}</h2>
        <ImageField key={`exhibition-images-${editingExhibition?.id ?? "new"}`} label="Zdjęcia wystawy" id="exhibition-images" multiple onChange={setExhibitionFiles} />
        {exhibitionFiles.length > 0 && <div className="admin-image-list">
          <h3>Nowe zdjęcia — kolejność wgrywania</h3>
          {exhibitionFiles.map((file, index) => <article className="admin-image-row" key={`${file.name}-${file.size}-${file.lastModified}-${index}`}>
            <span>Nowe zdjęcie {index + 1} · {file.name}</span>
            <button className="admin-button" type="button" disabled={index === 0} onClick={() => moveExhibitionFile(index, -1)} aria-label={`Przesuń ${file.name} wyżej`}>↑</button>
            <button className="admin-button" type="button" disabled={index === exhibitionFiles.length - 1} onClick={() => moveExhibitionFile(index, 1)} aria-label={`Przesuń ${file.name} niżej`}>↓</button>
          </article>)}
          <p className="admin-help">Pierwsze zdjęcie będzie okładką, jeśli wystawa nie ma jeszcze zapisanych zdjęć.</p>
        </div>}
        {editingExhibition && <div className="admin-image-list">
          <h3>Zdjęcia zapisane przy wystawie</h3>
          {media.filter((asset) => asset.exhibition_id === editingExhibition!.id).sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0)).map((asset, index, images) => {
            const src = supabase?.storage.from(asset.storage_bucket).getPublicUrl(asset.storage_path).data.publicUrl;
            return <article className="admin-image-row" key={asset.id}>
              {src && <Image src={src} alt="" width={88} height={88} unoptimized />}
              <span>{index === 0 ? "Okładka" : `Zdjęcie ${index + 1}`}</span>
              <button className="admin-button" type="button" disabled={busy || index === 0} onClick={() => void moveExhibitionImage(editingExhibition!, asset, -1)} aria-label="Przesuń zdjęcie wyżej">↑</button>
              <button className="admin-button" type="button" disabled={busy || index === images.length - 1} onClick={() => void moveExhibitionImage(editingExhibition!, asset, 1)} aria-label="Przesuń zdjęcie niżej">↓</button>
              <button className="admin-button admin-danger" type="button" disabled={busy} onClick={() => void removeExhibitionImage(editingExhibition!, asset)}>Usuń zdjęcie</button>
            </article>;
          })}
          {!media.some((asset) => asset.exhibition_id === editingExhibition!.id) && <p>Ta wystawa nie ma jeszcze zdjęć.</p>}
        </div>}
        <label className="admin-field">Tytuł<input required value={String(exhibitionForm.title)} onChange={(event) => setExhibitionForm({ ...exhibitionForm, title: event.target.value, slug: exhibitionForm.slug || slugify(event.target.value) })} /></label>
        <label className="admin-field">Slug<input value={String(exhibitionForm.slug)} onChange={(event) => setExhibitionForm({ ...exhibitionForm, slug: event.target.value })} /></label>
        <label className="admin-field">Miejsce<input value={String(exhibitionForm.venue)} onChange={(event) => setExhibitionForm({ ...exhibitionForm, venue: event.target.value })} /></label>
        <div className="admin-field-grid">
          <label className="admin-field">Data od<input type="date" value={String(exhibitionForm.start_date)} onChange={(event) => setExhibitionForm({ ...exhibitionForm, start_date: event.target.value })} /></label>
          <label className="admin-field">Data do<input type="date" value={String(exhibitionForm.end_date)} onChange={(event) => setExhibitionForm({ ...exhibitionForm, end_date: event.target.value })} /></label>
        </div>
        <label className="admin-field">Opis<textarea rows={3} value={String(exhibitionForm.description)} onChange={(event) => setExhibitionForm({ ...exhibitionForm, description: event.target.value })} /></label>
        <div className="admin-field-grid">
          <label className="admin-field">Kolejność<input type="number" value={String(exhibitionForm.sort_order)} onChange={(event) => setExhibitionForm({ ...exhibitionForm, sort_order: event.target.value })} /></label>
          <label className="admin-check"><input type="checkbox" checked={exhibitionForm.is_published === true} onChange={(event) => setExhibitionForm({ ...exhibitionForm, is_published: event.target.checked })} /> Opublikowana</label>
        </div>
        <div className="admin-form-actions">
          <button className="button" disabled={busy}>Zapisz wystawę</button>
          {editingExhibition && <button type="button" className="admin-button" onClick={() => { setEditingExhibition(null); setExhibitionForm(emptyExhibition); setExhibitionFiles([]); }}>Anuluj</button>}
        </div>
        <p className="admin-help">Pierwsze zdjęcie jest okładką wystawy. Kolejne zdjęcia tworzą galerię pod opisem. Kolejność zapisanych zdjęć zmienisz strzałkami ↑ ↓.</p>
      </form>
    </div>}
    {section === "exhibitions" && !editingExhibition && <p className="admin-help">Aby dodać tłumaczenia, zapisz wystawę i wybierz „Edytuj”.</p>}
    {section === "exhibitions" && editingExhibition && <AdminTranslations key={`exhibition-${editingExhibition.id}`} kind="exhibition" id={editingExhibition.id} />}
    {section === "analytics" && <AdminAnalytics />}
    {section === "catalogs" && <AdminCatalogs tags={tags} artworks={adminCatalogArtworks} artworkTags={artworkTags} catalogConfigs={catalogConfigs} catalogWorks={catalogWorks} onSaved={verifyAndLoad} onClearMessages={clearMessages} onNotice={setNotice} onError={setError} />}
    {section === "landing" && <AdminLandingFeatured artworks={artworks} />}
    {section === "framed" && <AdminFramedGallery artworks={adminCatalogArtworks} />}
    {section === "publish" && <AdminPublishQueue artworks={artworks} />}
    {section === "currencies" && <AdminCurrencySettings onChange={() => { void verifyAndLoad(); }} />}
    {section === "ahg36" && <AdminAhg36 artworks={artworks.map((item) => ({ id: item.id, title: item.title, availability: typeof item.availability === "string" ? item.availability : null }))} prices={artworkPrices} onRefresh={verifyAndLoad} onOpenArtwork={(id) => { const artwork = artworks.find((item) => item.id === id); if (artwork) { setSection("photos"); editArtwork(artwork); } }} />}
    {section === "photos" && artworkEditorOpen && (
      <div className="admin-modal">
        <div
          className="admin-modal-panel admin-artwork-modal-panel"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-artwork-editor-title"
          ref={artworkDialogRef}
          tabIndex={-1}
        >
          <button type="button" className="admin-modal-close" aria-label="Zamknij edytor dzieła" disabled={busy} onClick={resetArtworkForm}>×</button>
          {renderArtworkEditor()}
        </div>
      </div>
    )}
  </section>;
}
