import { aabbOverlap } from "./collision";
import type { PlacedRoom, Side, UnitLayout } from "./types";

/** Snap distance in mm — when within this distance, rooms snap to edges */
const SNAP_THRESHOLD_MM = 200;

/**
 * Check if placing a room at (newX, newY) would overlap any other indoor room.
 */
export function hasRoomOverlap(
  rooms: PlacedRoom[],
  excludeId: string,
  newX: number,
  newY: number,
  w: number,
  h: number
): boolean {
  for (const room of rooms) {
    if (room.id === excludeId) continue;
    if (room.type === "balcony") continue;
    if (aabbOverlap({ x: newX, y: newY, w, h }, room)) return true;
  }
  return false;
}

/**
 * Calculate the facade boundaries (exterior walls) from indoor rooms.
 * The facade is the outermost edges of all indoor rooms.
 */
export function getFacadeBounds(layout: UnitLayout) {
  const indoor = layout.rooms.filter((r) => r.type !== "balcony");
  if (indoor.length === 0) return { minX: 0, maxX: 10000, minY: 0, maxY: 10000 };

  const minX = indoor.reduce((m, r) => Math.min(m, r.x), Infinity);
  const maxX = indoor.reduce((m, r) => Math.max(m, r.x + r.w), 0);
  const minY = indoor.reduce((m, r) => Math.min(m, r.y), Infinity);
  const maxY = indoor.reduce((m, r) => Math.max(m, r.y + r.h), 0);

  return { minX, maxX, minY, maxY };
}

/**
 * Check if a room's window is on the correct facade.
 */
export function isWindowOnFacade(
  room: PlacedRoom,
  facade: ReturnType<typeof getFacadeBounds>,
  tolerance: number = 100
): boolean {
  if (!room.window_side) return true;
  if (room.type === "bathroom" || room.type === "kitchen") return true;

  switch (room.window_side) {
    case "bottom":
      return Math.abs(room.y - facade.minY) <= tolerance;
    case "top":
      return Math.abs(room.y + room.h - facade.maxY) <= tolerance;
    case "left":
      return Math.abs(room.x - facade.minX) <= tolerance;
    case "right":
      return Math.abs(room.x + room.w - facade.maxX) <= tolerance;
    default:
      return true;
  }
}

/**
 * Constrain a room's position so its window stays on the correct facade.
 * Only applies to rooms with windows (not bathrooms/kitchens).
 */
export function constrainToFacade(
  room: PlacedRoom,
  targetX: number,
  targetY: number,
  facade: ReturnType<typeof getFacadeBounds>
): { x: number; y: number } {
  if (!room.window_side) return { x: targetX, y: targetY };
  if (room.type === "bathroom" || room.type === "kitchen") return { x: targetX, y: targetY };

  let x = targetX;
  let y = targetY;

  switch (room.window_side) {
    case "bottom":
      y = facade.minY;
      break;
    case "top":
      y = facade.maxY - room.h;
      break;
    case "left":
      x = facade.minX;
      break;
    case "right":
      x = facade.maxX - room.w;
      break;
  }

  return { x, y };
}

/**
 * Try to snap a coordinate to the nearest edge of any other room.
 * Returns the snapped coordinate if within threshold, otherwise the original.
 */
function snapToEdge(
  value: number,
  size: number,
  otherEdges: number[],
  threshold: number
): number {
  let best = value;
  let bestDist = threshold;

  for (const edge of otherEdges) {
    // Snap left edge to other's right edge
    const dist = Math.abs(value - edge);
    if (dist < bestDist) {
      bestDist = dist;
      best = edge;
    }
    // Snap right edge to other's left edge
    const dist2 = Math.abs(value + size - edge);
    if (dist2 < bestDist) {
      bestDist = dist2;
      best = edge - size;
    }
  }

  return best;
}

/**
 * Find the nearest valid position for a room that doesn't overlap any other room.
 *
 * Strategy:
 * 1. If window_room, constrain to facade first
 * 2. Try exact target — if no overlap, use it
 * 3. Try edge-snapping (snap to nearby room edges)
 * 4. Try corner-snapping (snap to room corners)
 * 5. Fall back to original position
 */
export function snapToValidPosition(
  layout: UnitLayout,
  roomId: string,
  targetX: number,
  targetY: number
): { x: number; y: number } {
  const room = layout.rooms.find((r) => r.id === roomId);
  if (!room) return { x: targetX, y: targetY };

  const { w, h } = room;
  const indoor = layout.rooms.filter((r) => r.type !== "balcony");
  const facade = getFacadeBounds(layout);

  // Step 1: If room has window, constrain to facade
  let constrained = constrainToFacade(room, targetX, targetY, facade);
  let x = constrained.x;
  let y = constrained.y;

  // Step 2: Try exact (facade-constrained) position
  if (!hasRoomOverlap(indoor, roomId, x, y, w, h)) {
    return { x, y };
  }

  // Step 3: Edge snapping — collect all edges from other rooms
  const leftEdges: number[] = [];
  const rightEdges: number[] = [];
  const topEdges: number[] = [];
  const bottomEdges: number[] = [];

  for (const other of indoor) {
    if (other.id === roomId) continue;
    leftEdges.push(other.x);
    rightEdges.push(other.x + other.w);
    topEdges.push(other.y);
    bottomEdges.push(other.y + other.h);
  }

  // Try snapping X to vertical edges, Y to horizontal edges
  const snappedX = snapToEdge(x, w, [...leftEdges, ...rightEdges], SNAP_THRESHOLD_MM);
  const snappedY = snapToEdge(y, h, [...topEdges, ...bottomEdges], SNAP_THRESHOLD_MM);

  // Try combinations: (snappedX, y), (x, snappedY), (snappedX, snappedY)
  const candidates = [
    { x: snappedX, y },
    { x, y: snappedY },
    { x: snappedX, y: snappedY },
  ];

  for (const c of candidates) {
    if (!hasRoomOverlap(indoor, roomId, c.x, c.y, w, h)) {
      return c;
    }
  }

  // Step 4: Corner snapping — snap to exact corners of other rooms
  for (const other of indoor) {
    if (other.id === roomId) continue;

    const corners = [
      { x: other.x - w, y: other.y - h },       // Top-left of other → bottom-right of dragged
      { x: other.x + other.w, y: other.y - h },  // Top-right of other → bottom-left of dragged
      { x: other.x - w, y: other.y + other.h },   // Bottom-left of other → top-right of dragged
      { x: other.x + other.w, y: other.y + other.h }, // Bottom-right of other → top-left of dragged
      { x: other.x, y: other.y },                  // Left edge → left edge, top → top
      { x: other.x + other.w - w, y: other.y },   // Right edge → right edge, top → top
      { x: other.x, y: other.y + other.h - h },   // Left edge → left edge, bottom → bottom
      { x: other.x + other.w - w, y: other.y + other.h - h }, // Right → right, bottom → bottom
    ];

    for (const c of corners) {
      if (!hasRoomOverlap(indoor, roomId, c.x, c.y, w, h)) {
        return c;
      }
    }
  }

  // Step 5: No valid position — keep original
  return { x: room.x, y: room.y };
}

/**
 * Validate a proposed position and return constraint violations.
 * Used for visual feedback (ghost color) during drag.
 */
export function validatePosition(
  layout: UnitLayout,
  roomId: string,
  x: number,
  y: number
): { valid: boolean; reasons: string[] } {
  const room = layout.rooms.find((r) => r.id === roomId);
  if (!room) return { valid: false, reasons: ["Room not found"] };

  const reasons: string[] = [];
  const indoor = layout.rooms.filter((r) => r.type !== "balcony");
  const facade = getFacadeBounds(layout);

  if (hasRoomOverlap(indoor, roomId, x, y, room.w, room.h)) {
    reasons.push("overlap");
  }

  if (room.window_side && room.type !== "bathroom" && room.type !== "kitchen") {
    if (!isWindowOnFacade({ ...room, x, y }, facade)) {
      reasons.push("window_facade");
    }
  }

  return { valid: reasons.length === 0, reasons };
}
