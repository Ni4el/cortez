import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicArtworks, getPublicRoom } from "@/lib/catalog.server";
import { getLocalizedMetadata, getRequestPreferences } from "@/lib/i18n.server";
import { localizedPath } from "@/lib/locale-routing";
import { sectionVisibility } from "@/lib/site-sections";
import { RoomHotspotMap } from "@/components/room-hotspot-map";
import { GalleryViewTracker } from "@/components/gallery-view-tracker";
import { StorageThumbnail } from "@/components/storage-thumbnail";

type RoomPageProps = { params: Promise<{ locale: string; roomId: string }> };

export async function generateMetadata({ params }: RoomPageProps): Promise<Metadata> {
  const { locale, roomId } = await params;
  const [{ messages: m }, room] = await Promise.all([
    getRequestPreferences(locale),
    getPublicRoom(roomId, locale),
  ]);
  if (!sectionVisibility.gallery || !room) {
    return { title: m.gallery, robots: { index: false, follow: false } };
  }
  const roomName = m[room.slug] ?? room.label ?? m.room;
  const metadata = await getLocalizedMetadata(locale, "room", {
    path: `/galeria/${room.slug}`,
    variables: { name: roomName },
    image: room.image.src,
  });
  if (room.kind === "view") {
    return { ...metadata, robots: { index: false, follow: true } };
  }
  return metadata;
}

export default async function RoomPage({ params }: RoomPageProps) {
  const { locale, roomId } = await params;
  if (!sectionVisibility.gallery) notFound();
  const room = await getPublicRoom(roomId, locale);
  if (!room) notFound();
  const { messages: m, language } = await getRequestPreferences(locale);
  const backHref = localizedPath(room.parentRoomSlug ? `/galeria/${room.parentRoomSlug}` : "/galeria", language.code);
  const artworkHref = room.artworkSlug ? localizedPath(`/dziela/${room.artworkSlug}`, language.code) : undefined;

  if (room.kind === "view") {
    const viewImage = (
      <StorageThumbnail
        className="room-image"
        layout="intrinsic"
        src={room.image.src}
        alt={room.image.alt}
        width={room.image.width}
        height={room.image.height}
        sizes="(max-width: 1100px) 100vw, 1200px"
        loading="eager"
        fetchPriority="high"
      />
    );
    return (
      <section className="room-page view-page" aria-labelledby="room-title">
        <GalleryViewTracker kind="view" slug={room.slug} artworkSlug={room.artworkSlug} />
        <div className="about-header">
          <Link className="back-arrow" href={backHref} aria-label={m.allRooms}>
            <ArrowLeft size={16} strokeWidth={1.6} className="back-arrow-icon" />
          </Link>
          <h1 id="room-title" className="eyebrow room-title">{room.label || m.view}</h1>
        </div>
        <div className="room-image-wrap">
          {artworkHref ? (
            <Link className="view-image-link" href={artworkHref} aria-label={room.artworkTitle || m.artwork}>
              {viewImage}
            </Link>
          ) : viewImage}
        </div>
        {room.artworkTitle ? <p className="view-artwork-title">{room.artworkTitle}</p> : null}
        {artworkHref ? <Link className="button view-artwork-link" href={artworkHref}>{m.details}</Link> : null}
        <p className="room-note">{m.viewNote}</p>
      </section>
    );
  }

  const artworks = await getPublicArtworks(locale);
  const relatedSlugs = new Set(room.hotspots.filter((hotspot) => hotspot.type === "artwork" && hotspot.artworkSlug).map((hotspot) => hotspot.artworkSlug));
  const relatedArtworks = artworks.filter((artwork) => relatedSlugs.has(artwork.slug)).slice(0, 12);

  return (
    <section className="room-page" aria-labelledby="room-title">
      <GalleryViewTracker kind="room" slug={room.slug} />
      <div className="about-header">
        <Link className="back-arrow" href={backHref} aria-label={m.allRooms}>
          <ArrowLeft size={16} strokeWidth={1.6} className="back-arrow-icon" />
        </Link>
        <h1 id="room-title" className="eyebrow room-title">{m[room.slug] ?? room.label ?? m.gallery}</h1>
      </div>
      <RoomHotspotMap room={room} locale={language.code} />
      <p className="room-note">{m.galleryClickNote}</p>
      <p className="room-context">{m.roomContext}</p>
      {relatedArtworks.length ? (
        <section className="room-related" aria-labelledby="room-related-title">
          <h2 id="room-related-title">{m.roomRelated}</h2>
          <ul className="room-related-list">
            {relatedArtworks.map((artwork) => (
              <li key={artwork.id}>
                <Link href={localizedPath(`/dziela/${artwork.slug}`, language.code)}>
                  <span>{artwork.title}</span>
                  {artwork.size ? <small>{artwork.size}</small> : null}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  );
}
