import type { HotspotPoint } from "@/lib/catalog";

export function parseHotspotPoints(value: unknown): HotspotPoint[] | null {
  if (!Array.isArray(value) || value.length !== 4) return null;

  const points = value.map((point) => {
    if (!point || typeof point !== "object") return null;
    const candidate = point as Record<string, unknown>;
    if (typeof candidate.x !== "number" || typeof candidate.y !== "number") return null;
    return { x: candidate.x, y: candidate.y };
  });

  if (points.some((point) => point === null)) return null;
  const validPoints = points as HotspotPoint[];
  return isValidHotspotPolygon(validPoints) ? validPoints : null;
}

export function isValidHotspotPolygon(points: HotspotPoint[]): boolean {
  if (points.length !== 4) return false;
  if (points.some(({ x, y }) => !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 100 || y < 0 || y > 100)) {
    return false;
  }

  const crosses = points.map((point, index) => {
    const next = points[(index + 1) % points.length];
    const afterNext = points[(index + 2) % points.length];
    return (next.x - point.x) * (afterNext.y - next.y) - (next.y - point.y) * (afterNext.x - next.x);
  });

  if (crosses.some((cross) => Math.abs(cross) < 0.0001)) return false;
  return crosses.every((cross) => cross > 0) || crosses.every((cross) => cross < 0);
}

export function pointsToSvg(points: HotspotPoint[]): string {
  return points.map(({ x, y }) => `${x},${y}`).join(" ");
}
