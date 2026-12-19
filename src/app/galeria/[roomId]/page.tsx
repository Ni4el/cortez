import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicRoom } from "@/lib/catalog.server";
import { getLocalizedMetadata, getRequestPreferences } from "@/lib/i18n.server";
import { sectionVisibility } from "@/lib/site-sections";
import { RoomHotspotMap } from "@/components/room-hotspot-map";
import { GalleryViewTracker } from "@/components/gallery-view-tracker";

type RoomPageProps = { params: Promise<{ roomId: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: RoomPageProps): Promise<Metadata> {
  const { messages: m } = await getRequestPreferences();
  const room = await getPublicRoom((await params).roomId);
  if (!sectionVisibility.gallery || !room) {
    return { title: m.gallery, robots: { index: false, follow: false } };
  }
  const roomName = m[room.slug] ?? room.label ?? m.room;
  return getLocalizedMetadata("room", {
    path: `/galeria/${room.slug}`,
    variables: { name: roomName },
    image: room.image.src,
  });
}

export default async function RoomPage({ params }: RoomPageProps) {
  if (!sectionVisibility.gallery) notFound();
  const room = await getPublicRoom((await params).roomId);
  if (!room) notFound();
  const { messages: m } = await getRequestPreferences();

  if (room.kind === "view") {
    const viewImage = <Image className="room-image" src={room.image.src} alt={room.image.alt} width={room.image.width} height={room.image.height} priority unoptimized />;
    return (
      <section className="room-page view-page" aria-labelledby="room-title">
        <GalleryViewTracker kind="view" slug={room.slug} artworkSlug={room.artworkSlug} />
        <div className="about-header">
          <Link className="back-arrow" href={room.parentRoomSlug ? `/galeria/${room.parentRoomSlug}` : "/galeria"} aria-label={m.allRooms}>
            <ArrowLeft size={16} strokeWidth={1.6} className="back-arrow-icon" />
          </Link>
          <p id="room-title" className="eyebrow" role="heading" aria-level={1}>{room.label || m.view}</p>
        </div>
        <div className="room-image-wrap">
          {room.artworkSlug ? (
            <Link className="view-image-link" href={`/dziela/${room.artworkSlug}`} aria-label={room.artworkTitle || m.artwork}>
              {viewImage}
            </Link>
          ) : viewImage}
        </div>
        {room.artworkTitle ? <p className="view-artwork-title">{room.artworkTitle}</p> : null}
        {room.artworkSlug ? <Link className="button view-artwork-link" href={`/dziela/${room.artworkSlug}`}>{m.details}</Link> : null}
        <p className="room-note">{m.viewNote}</p>
      </section>
    );
  }

  return (
    <section className="room-page" aria-labelledby="room-title">
      <GalleryViewTracker kind="room" slug={room.slug} />
      <div className="about-header">
        <Link className="back-arrow" href={room.parentRoomSlug ? `/galeria/${room.parentRoomSlug}` : "/galeria"} aria-label={m.allRooms}>
          <ArrowLeft size={16} strokeWidth={1.6} className="back-arrow-icon" />
        </Link>
        <p id="room-title" className="eyebrow" role="heading" aria-level={1}>{m[room.slug] ?? room.label ?? m.gallery}</p>
      </div>
      <RoomHotspotMap room={room} />
      <p className="room-note">{m.galleryClickNote}</p>
    </section>
  );
}
