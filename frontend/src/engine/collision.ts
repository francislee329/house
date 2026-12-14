export interface Aabb {
  x: number;
  y: number;
  w: number;
  h: number;
}

const EPS = 0.5;

export function aabbOverlap(a: Aabb, b: Aabb): boolean {
  return (
    a.x < b.x + b.w - EPS &&
    a.x + a.w > b.x + EPS &&
    a.y < b.y + b.h - EPS &&
    a.y + a.h > b.y + EPS
  );
}

export function overlapRect(a: Aabb, b: Aabb): Aabb | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const r = Math.min(a.x + a.w, b.x + b.w);
  const t = Math.min(a.y + a.h, b.y + b.h);
  const w = r - x;
  const h = t - y;
  if (w <= EPS || h <= EPS) return null;
  return { x, y, w, h };
}

export function sharedEdgeLength(a: Aabb, b: Aabb): number {
  const xOverlap = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const yOverlap = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  const touchingX =
    Math.abs(a.x + a.w - b.x) <= EPS || Math.abs(b.x + b.w - a.x) <= EPS;
  const touchingY =
    Math.abs(a.y + a.h - b.y) <= EPS || Math.abs(b.y + b.h - a.y) <= EPS;
  if (touchingX && yOverlap > EPS) return yOverlap;
  if (touchingY && xOverlap > EPS) return xOverlap;
  return 0;
}

export function sharedEdgeSegment(
  a: Aabb,
  b: Aabb
): { x1: number; y1: number; x2: number; y2: number } | null {
  const xOverlap = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const yOverlap = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (Math.abs(a.x + a.w - b.x) <= EPS && yOverlap > EPS) {
    const y1 = Math.max(a.y, b.y);
    return { x1: b.x, y1, x2: b.x, y2: y1 + yOverlap };
  }
  if (Math.abs(b.x + b.w - a.x) <= EPS && yOverlap > EPS) {
    const y1 = Math.max(a.y, b.y);
    return { x1: a.x, y1, x2: a.x, y2: y1 + yOverlap };
  }
  if (Math.abs(a.y + a.h - b.y) <= EPS && xOverlap > EPS) {
    const x1 = Math.max(a.x, b.x);
    return { x1, y1: b.y, x2: x1 + xOverlap, y2: b.y };
  }
  if (Math.abs(b.y + b.h - a.y) <= EPS && xOverlap > EPS) {
    const x1 = Math.max(a.x, b.x);
    return { x1, y1: a.y, x2: x1 + xOverlap, y2: a.y };
  }
  return null;
}
