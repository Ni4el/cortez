import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicRoom } from "@/lib/catalog.server";
import { getRequestPreferences } from "@/lib/i18n.server";
import { sectionVisibility } from "@/lib/site-sections";
import { RoomHotspotMap } from "@/components/room-hotspot-map";

type RoomPageProps = { params: Promise<{ roomId: string }> };

export const dynamic = "force-dynamic";

export default async function RoomPage({ params }: RoomPageProps) {
  if (!sectionVisibility.gallery) notFound();
  const room = await getPublicRoom((await params).roomId);
  if (!room) notFound();
  const { messages: m } = await getRequestPreferences();

  return (
    <section className="room-page" aria-labelledby="room-title">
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
