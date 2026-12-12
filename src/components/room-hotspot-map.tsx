import Image from "next/image";
import type { Room } from "@/lib/catalog";
import { pointsToSvg } from "@/lib/room-hotspots";

export function RoomHotspotMap({ room }: { room: Room }) {
  return (
    <div className="room-image-wrap">
      <Image
        className="room-image"
        src={room.image.src}
        alt={room.image.alt}
        width={room.image.width}
        height={room.image.height}
        priority
        unoptimized
      />
      {room.hotspots.length > 0 ? (
        <svg
          className="room-hotspot-svg"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-label="Interaktywne obszary galerii"
        >
          {room.hotspots.map((hotspot) => {
            const points = pointsToSvg(hotspot.points);
            const href = hotspot.type === "artwork" && hotspot.artworkSlug
              ? `/dziela/${hotspot.artworkSlug}`
              : hotspot.type === "room" && hotspot.targetRoomSlug
                ? `/galeria/${hotspot.targetRoomSlug}`
                : null;
            if (!href) return null;
            return (
              <a key={hotspot.id} className="room-hotspot-link" href={href} aria-label={hotspot.label} data-analytics={hotspot.type === "artwork" ? "artwork_open" : "room_open"}>
                <polygon className="room-hotspot-polygon" points={points}>
                  <title>{hotspot.label}</title>
                </polygon>
              </a>
            );
          })}
        </svg>
      ) : null}
    </div>
  );
}
