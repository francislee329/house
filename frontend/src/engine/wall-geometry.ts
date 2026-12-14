/**
 * Wall geometry utilities for CAD-quality 2D rendering.
 *
 * Converts room rectangles and openings into proper wall outlines
 * with thickness, merged shared walls, and standard door/window symbols.
 */

import type { PlacedRoom, Opening, WallSegment } from "./types";

/** Wall thickness in mm */
const OUTER_WALL = 200;
const INNER_WALL = 100;

/** A closed wall outline (inner + outer edges) */
export interface WallOutline {
  /** Outer edge segments (clockwise) */
  outer: [number, number][];
  /** Inner edge segments (counter-clockwise) */
  inner: [number, number][];
  /** Whether this is an outer wall */
  isOuter: boolean;
}

/** SVG path data for a door arc symbol */
export interface DoorArc {
  /** Arc path (M...A...Z) */
  arcPath: string;
  /** Door leaf line path (M...L...) */
  leafPath: string;
  /** Hinge point */
  hinge: [number, number];
}

/** SVG path data for a window symbol */
export interface WindowGap {
  /** Gap start point on wall */
  start: [number, number];
  /** Gap end point on wall */
  end: [number, number];
  /** Window frame lines (2 parallel lines inside the wall) */
  frameLines: [[number, number][], [number, number][]];
}

// ─── Wall Outlines ───

/**
 * Convert a room rectangle into 4 wall outlines (one per edge).
 * Each wall has inner and outer edges offset by half the wall thickness.
 */
export function roomToWallOutlines(room: PlacedRoom): WallOutline[] {
  const { x, y, w, h } = room;
  const isOuter = (side: "top" | "bottom" | "left" | "right"): boolean => {
    // Outer walls are at room boundaries; inner walls are shared
    // We'll determine this by checking if the room has a window on that side
    if (side === "bottom" && room.window_side === "bottom") return true;
    if (side === "top" && room.window_side === "top") return true;
    if (side === "left" && room.window_side === "left") return true;
    if (side === "right" && room.window_side === "right") return true;
    return false;
  };

  const outlines: WallOutline[] = [];

  // Top wall (horizontal, y = room.y)
  outlines.push(makeHorizontalWall(x, x + w, y, isOuter("top")));
  // Bottom wall (horizontal, y = room.y + room.h)
  outlines.push(makeHorizontalWall(x, x + w, y + h, isOuter("bottom")));
  // Left wall (vertical, x = room.x)
  outlines.push(makeVerticalWall(x, y, y + h, isOuter("left")));
  // Right wall (vertical, x = room.x + w)
  outlines.push(makeVerticalWall(x + w, y, y + h, isOuter("right")));

  return outlines;
}

function makeHorizontalWall(
  x1: number,
  x2: number,
  y: number,
  isOuter: boolean
): WallOutline {
  const t = (isOuter ? OUTER_WALL : INNER_WALL) / 2;
  return {
    outer: [
      [x1, y - t],
      [x2, y - t],
    ],
    inner: [
      [x2, y + t],
      [x1, y + t],
    ],
    isOuter,
  };
}

function makeVerticalWall(
  x: number,
  y1: number,
  y2: number,
  isOuter: boolean
): WallOutline {
  const t = (isOuter ? OUTER_WALL : INNER_WALL) / 2;
  return {
    outer: [
      [x + t, y1],
      [x + t, y2],
    ],
    inner: [
      [x - t, y2],
      [x - t, y1],
    ],
    isOuter,
  };
}

/**
 * Convert a WallOutline to an SVG path (closed polygon).
 */
export function wallOutlineToPath(outline: WallOutline): string {
  const allPoints = [...outline.outer, ...outline.inner];
  if (allPoints.length === 0) return "";
  const [first, ...rest] = allPoints;
  let d = `M ${first[0]} ${first[1]}`;
  for (const [px, py] of rest) {
    d += ` L ${px} ${py}`;
  }
  d += " Z";
  return d;
}

// ─── Door Arc Symbol ───

/**
 * Generate a CAD-standard door arc symbol.
 * Door: straight line (leaf) + 90° arc (swing path).
 */
export function makeDoorArc(
  opening: Opening,
  doorWidth: number = 800
): DoorArc | null {
  const dx = opening.x2 - opening.x1;
  const dy = opening.y2 - opening.y1;
  const len = Math.hypot(dx, dy);
  if (len < 100) return null;

  // Center the door on the opening
  const cx = (opening.x1 + opening.x2) / 2;
  const cy = (opening.y1 + opening.y2) / 2;
  const halfW = doorWidth / 2;

  // Direction unit vector (along wall)
  const ux = dx / len;
  const uy = dy / len;

  // Perpendicular unit vector (into room)
  const px = -uy;
  const py = ux;

  // Hinge point (left side of door opening)
  const hx = cx - ux * halfW;
  const hy = cy - uy * halfW;

  // Tip of door leaf (perpendicular from hinge)
  const tx = hx + px * doorWidth;
  const ty = hy + py * doorWidth;

  // Arc endpoint (right side of door opening, perpendicular from hinge)
  const ax = hx + ux * doorWidth;
  const ay = hy + uy * doorWidth;

  // SVG arc: rx ry x-rotation large-arc-flag sweep-flag x y
  const leafPath = `M ${hx} ${hy} L ${tx} ${ty}`;
  const arcPath = `M ${tx} ${ty} A ${doorWidth} ${doorWidth} 0 0 1 ${ax} ${ay}`;

  return { arcPath, leafPath, hinge: [hx, hy] };
}

// ─── Window Gap Symbol ───

/**
 * Generate window gap-in-wall with frame lines.
 * Creates a gap in the wall and adds 2 parallel frame lines inside.
 */
export function makeWindowGap(
  opening: Opening,
  wallThickness: number = OUTER_WALL
): WindowGap | null {
  const dx = opening.x2 - opening.x1;
  const dy = opening.y2 - opening.y1;
  const len = Math.hypot(dx, dy);
  if (len < 100) return null;

  const start: [number, number] = [opening.x1, opening.y1];
  const end: [number, number] = [opening.x2, opening.y2];

  // Direction and perpendicular
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;

  const halfT = wallThickness / 2;
  const frameOffset = halfT * 0.3; // Frame lines at 30% of wall thickness

  const frameLines: [[number, number][], [number, number][]] = [
    // Inner frame line
    [
      [opening.x1 + px * frameOffset, opening.y1 + py * frameOffset],
      [opening.x2 + px * frameOffset, opening.y2 + py * frameOffset],
    ],
    // Outer frame line
    [
      [opening.x1 - px * frameOffset, opening.y1 - py * frameOffset],
      [opening.x2 - px * frameOffset, opening.y2 - py * frameOffset],
    ],
  ];

  return { start, end, frameLines };
}

/**
 * Convert a WindowGap to SVG path data.
 */
export function windowGapToPath(gap: WindowGap): string {
  // Two frame lines
  const [[ix, iy], [jx, jy]] = gap.frameLines[0];
  const [[kx, ky], [lx, ly]] = gap.frameLines[1];
  return `M ${ix} ${iy} L ${jx} ${jy} M ${kx} ${ky} L ${lx} ${ly}`;
}

// ─── Wall Merging ───

/**
 * Deduplicate overlapping wall segments from multiple rooms.
 * Adjacent rooms share walls; we only need one copy.
 */
export function mergeSharedWalls(walls: WallSegment[]): WallSegment[] {
  const EPS = 1;
  const merged: WallSegment[] = [];

  for (const wall of walls) {
    const isDuplicate = merged.some((m) => {
      // Check if walls are collinear and overlapping
      const sameLine =
        Math.abs(m.x1 * (m.y2 - wall.y1) + m.x2 * (wall.y1 - m.y1) + wall.x1 * (m.y1 - m.y2)) < EPS;
      if (!sameLine) return false;

      // Check overlap
      const minX = Math.min(m.x1, m.x2);
      const maxX = Math.max(m.x1, m.x2);
      const minY = Math.min(m.y1, m.y2);
      const maxY = Math.max(m.y1, m.y2);
      const wMinX = Math.min(wall.x1, wall.x2);
      const wMaxX = Math.max(wall.x1, wall.x2);
      const wMinY = Math.min(wall.y1, wall.y2);
      const wMaxY = Math.max(wall.y1, wall.y2);

      // Check if ranges overlap
      const xOverlap = minX < wMaxX + EPS && maxX > wMinX - EPS;
      const yOverlap = minY < wMaxY + EPS && maxY > wMinY - EPS;

      return xOverlap && yOverlap;
    });

    if (!isDuplicate) {
      merged.push(wall);
    }
  }

  return merged;
}

/**
 * Convert WallSegments to SVG path data for rendering.
 * Each segment becomes a rectangle with proper thickness.
 */
export function wallsToSvgPath(
  walls: WallSegment[],
  thickness: number = INNER_WALL
): string {
  let d = "";
  const t = thickness / 2;

  for (const wall of walls) {
    const dx = wall.x2 - wall.x1;
    const dy = wall.y2 - wall.y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) continue;

    // Unit vectors: along wall and perpendicular
    const ux = dx / len;
    const uy = dy / len;
    const px = -uy;
    const py = ux;

    // 4 corners of the wall rectangle
    const x1 = wall.x1 + px * t;
    const y1 = wall.y1 + py * t;
    const x2 = wall.x1 - px * t;
    const y2 = wall.y1 - py * t;
    const x3 = wall.x2 - px * t;
    const y3 = wall.y2 - py * t;
    const x4 = wall.x2 + px * t;
    const y4 = wall.y2 + py * t;

    d += `M ${x1} ${y1} L ${x2} ${y2} L ${x3} ${y3} L ${x4} ${y4} Z `;
  }

  return d;
}
