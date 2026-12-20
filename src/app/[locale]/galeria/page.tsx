import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getPublicRooms } from "@/lib/catalog.server";
import { sectionVisibility } from "@/lib/site-sections";
import { LandingBackButton } from "@/components/landing-back-button";
import { getLocalizedMetadata, getRequestPreferences } from "@/lib/i18n.server";
import { localizedPath } from "@/lib/locale-routing";

export const generateMetadata = () => getLocalizedMetadata("gallery", {
  path: "/galeria",
  image: "/media/wejscie_do_galerii2.webp",
});
export const dynamic = "force-dynamic";

export default async function GalleryPage() {
  if (!sectionVisibility.gallery) notFound();
  const rooms = await getPublicRooms();
  const { messages: m, language } = await getRequestPreferences();

  return (
    <section className="content-section" aria-labelledby="gallery-title">
      <div className="about-header">
        <LandingBackButton defaultHash="#galeria" />
        <p className="eyebrow">{m.gallery2d}</p>
      </div>
      <h1 id="gallery-title" className="gallery-title">{m.chooseRoom}</h1>
      <p className="gallery-note">{m.galleryAiNote}</p>
      <ul className="room-list room-selector-list">
        {rooms.map((room) => (
          <li className={!room.isPublished ? "room-card room-card-disabled" : "room-card"} key={room.id}>
            <div className="room-card-image">
                <Image src={room.image.src} alt={`${m.roomPreview} ${m[room.slug] ?? room.label ?? room.slug}`} width={room.image.width} height={room.image.height} sizes="(max-width: 700px) 100vw, 50vw" unoptimized />
            </div>
            <div className="room-card-copy">
              <div>
                <h2>{m[room.slug] ?? room.label ?? m.room}</h2>
                {!room.isPublished ? <p>{m.roomPreparing}</p> : null}
              </div>
              {room.isPublished ? <Link className="button" href={localizedPath(`/galeria/${room.slug}`, language.code)} data-analytics="room_open">{m.enterRoom}</Link> : <span className="status status-private">{m.unavailable}</span>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
