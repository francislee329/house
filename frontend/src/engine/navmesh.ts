import type { PlacedRoom, Opening, WallSegment } from "./types";

export interface BBox {
  x: number;
  y: number;
  width: number;
  depth: number;
}

export interface NavMesh {
  roomAABB: BBox;
  forbiddenZones: BBox[];
  windowClearance: BBox[];
  walkableArea: BBox;
}

const WALL_THICKNESS_MM = 100;
const DOOR_CLEARANCE_MM = 800;
const WINDOW_CLEARANCE_MM = 300;

/**
 * Build a navigation mesh for a room, defining where furniture can be placed.
 * Excludes wall thickness, door swing zones, and window clearance areas.
 */
export function buildNavMesh(
  room: PlacedRoom,
  walls: WallSegment[],
  openings: Opening[]
): NavMesh {
  const forbiddenZones: BBox[] = [];
  const windowClearance: BBox[] = [];

  // Room AABB in mm
  const roomAABB: BBox = {
    x: room.x,
    y: room.y,
    width: room.w,
    depth: room.h,
  };

  // Walkable area (inset by wall thickness)
  const walkableArea: BBox = {
    x: room.x + WALL_THICKNESS_MM / 2,
    y: room.y + WALL_THICKNESS_MM / 2,
    width: Math.max(0, room.w - WALL_THICKNESS_MM),
    depth: Math.max(0, room.h - WALL_THICKNESS_MM),
  };

  // Find walls that bound this room
  const roomWalls = walls.filter((wall) => {
    return isWallBoundedByRoom(wall, room);
  });

  // Add wall forbidden zones
  for (const wall of roomWalls) {
    const wallBBox = wallToBBox(wall);
    if (wallBBox) {
      forbiddenZones.push(wallBBox);
    }
  }

  // Find openings (doors) that bound this room
  const roomDoors = openings.filter((o) => {
    return o.kind === "door" && isOpeningBoundedByRoom(o, room);
  });

  // Add door clearance zones
  for (const door of roomDoors) {
    const doorClearance = doorToClearance(door);
    if (doorClearance) {
      forbiddenZones.push(doorClearance);
    }
  }

  // Find window openings
  const roomWindows = openings.filter((o) => {
    return o.kind === "window" && isOpeningBoundedByRoom(o, room);
  });

  // Add window clearance zones
  for (const window of roomWindows) {
    const windowZone = windowToClearance(window, room);
    if (windowZone) {
      windowClearance.push(windowZone);
    }
  }

  return { roomAABB, forbiddenZones, windowClearance, walkableArea };
}

/**
 * Check if a point is on a valid (walkable) area within a NavMesh.
 */
export function isPointWalkable(
  x: number,
  y: number,
  navmesh: NavMesh
): boolean {
  // Check within walkable area
  if (
    x < navmesh.walkableArea.x ||
    x > navmesh.walkableArea.x + navmesh.walkableArea.width ||
    y < navmesh.walkableArea.y ||
    y > navmesh.walkableArea.y + navmesh.walkableArea.depth
  ) {
    return false;
  }

  // Check not in forbidden zone
  for (const zone of navmesh.forbiddenZones) {
    if (
      x >= zone.x &&
      x <= zone.x + zone.width &&
      y >= zone.y &&
      y <= zone.y + zone.depth
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Check if a rectangular furniture piece can be placed at a position
 * without overlapping forbidden zones or existing furniture.
 */
export function canPlaceFurniture(
  furnitureX: number,
  furnitureY: number,
  furnitureWidth: number,
  furnitureDepth: number,
  navmesh: NavMesh,
  existingFurniture: BBox[] = []
): boolean {
  const furniture: BBox = {
    x: furnitureX,
    y: furnitureY,
    width: furnitureWidth,
    depth: furnitureDepth,
  };

  // Check within walkable area
  if (!isBBoxInside(furniture, navmesh.walkableArea)) {
    return false;
  }

  // Check no overlap with forbidden zones
  for (const zone of navmesh.forbiddenZones) {
    if (bboxesOverlap(furniture, zone)) {
      return false;
    }
  }

  // Check no overlap with window clearance
  for (const zone of navmesh.windowClearance) {
    if (bboxesOverlap(furniture, zone)) {
      return false;
    }
  }

  // Check no overlap with existing furniture
  for (const existing of existingFurniture) {
    if (bboxesOverlap(furniture, existing)) {
      return false;
    }
  }

  return true;
}

/**
 * Find the best position for a furniture piece within a room.
 * Prioritizes positions against walls (away from center).
 */
export function findBestPosition(
  furnitureWidth: number,
  furnitureDepth: number,
  navmesh: NavMesh,
  existingFurniture: BBox[] = []
): { x: number; y: number } | null {
  const candidates: { x: number; y: number; score: number }[] = [];

  // Try positions along walls (preferring corners)
  const step = 200; // 200mm grid

  for (let x = navmesh.walkableArea.x; x <= navmesh.walkableArea.x + navmesh.walkableArea.width - furnitureWidth; x += step) {
    for (let y = navmesh.walkableArea.y; y <= navmesh.walkableArea.y + navmesh.walkableArea.depth - furnitureDepth; y += step) {
      if (canPlaceFurniture(x, y, furnitureWidth, furnitureDepth, navmesh, existingFurniture)) {
        // Score: prefer positions against walls (closer to edges)
        const distToWall = Math.min(
          x - navmesh.walkableArea.x,
          navmesh.walkableArea.x + navmesh.walkableArea.width - x - furnitureWidth,
          y - navmesh.walkableArea.y,
          navmesh.walkableArea.y + navmesh.walkableArea.depth - y - furnitureDepth
        );
        candidates.push({ x, y, score: -distToWall }); // Negative because closer to wall = higher score
      }
    }
  }

  if (candidates.length === 0) return null;

  // Sort by score (highest first)
  candidates.sort((a, b) => b.score - a.score);
  return { x: candidates[0].x, y: candidates[0].y };
}

// --- Helper functions ---

function isWallBoundedByRoom(wall: WallSegment, room: PlacedRoom): boolean {
  // Check if wall segment is on the boundary of this room
  const minX = room.x;
  const maxX = room.x + room.w;
  const minY = room.y;
  const maxY = room.y + room.h;

  // Wall is horizontal
  if (wall.y1 === wall.y2) {
    const wallY = wall.y1;
    if (wallY === minY || wallY === maxY) {
      const wallMinX = Math.min(wall.x1, wall.x2);
      const wallMaxX = Math.max(wall.x1, wall.x2);
      return wallMinX < maxX && wallMaxX > minX;
    }
  }

  // Wall is vertical
  if (wall.x1 === wall.x2) {
    const wallX = wall.x1;
    if (wallX === minX || wallX === maxX) {
      const wallMinY = Math.min(wall.y1, wall.y2);
      const wallMaxY = Math.max(wall.y1, wall.y2);
      return wallMinY < maxY && wallMaxY > minY;
    }
  }

  return false;
}

function wallToBBox(wall: WallSegment): BBox | null {
  const dx = wall.x2 - wall.x1;
  const dy = wall.y2 - wall.y1;
  const length = Math.hypot(dx, dy);

  if (length < 1) return null;

  // Horizontal wall
  if (Math.abs(dy) < 1) {
    const minX = Math.min(wall.x1, wall.x2);
    return {
      x: minX,
      y: wall.y1 - WALL_THICKNESS_MM / 2,
      width: length,
      depth: WALL_THICKNESS_MM,
    };
  }

  // Vertical wall
  if (Math.abs(dx) < 1) {
    const minY = Math.min(wall.y1, wall.y2);
    return {
      x: wall.x1 - WALL_THICKNESS_MM / 2,
      y: minY,
      width: WALL_THICKNESS_MM,
      depth: length,
    };
  }

  return null;
}

function isOpeningBoundedByRoom(opening: Opening, room: PlacedRoom): boolean {
  const minX = room.x;
  const maxX = room.x + room.w;
  const minY = room.y;
  const maxY = room.y + room.h;

  const openMinX = Math.min(opening.x1, opening.x2);
  const openMaxX = Math.max(opening.x1, opening.x2);
  const openMinY = Math.min(opening.y1, opening.y2);
  const openMaxY = Math.max(opening.y1, opening.y2);

  // Opening center
  const cx = (openMinX + openMaxX) / 2;
  const cy = (openMinY + openMaxY) / 2;

  return cx >= minX && cx <= maxX && cy >= minY && cy <= maxY;
}

function doorToClearance(door: Opening): BBox | null {
  const minX = Math.min(door.x1, door.x2);
  const maxX = Math.max(door.x1, door.x2);
  const minY = Math.min(door.y1, door.y2);
  const maxY = Math.max(door.y1, door.y2);

  const doorWidth = maxX - minX;
  const doorHeight = maxY - minY;

  // Assume door opens inward (into the room)
  if (doorWidth > doorHeight) {
    // Horizontal door (opens vertically)
    return {
      x: minX,
      y: minY - DOOR_CLEARANCE_MM,
      width: doorWidth,
      depth: DOOR_CLEARANCE_MM,
    };
  } else {
    // Vertical door (opens horizontally)
    return {
      x: minX - DOOR_CLEARANCE_MM,
      y: minY,
      width: DOOR_CLEARANCE_MM,
      depth: doorHeight,
    };
  }
}

function windowToClearance(window: Opening, room: PlacedRoom): BBox | null {
  const minX = Math.min(window.x1, window.x2);
  const maxX = Math.max(window.x1, window.x2);
  const minY = Math.min(window.y1, window.y2);
  const maxY = Math.max(window.y1, window.y2);

  const windowWidth = maxX - minX;
  const windowHeight = maxY - minY;

  // Window clearance extends into the room
  if (windowWidth > windowHeight) {
    // Horizontal window
    const direction = minY === room.y ? 1 : -1;
    return {
      x: minX,
      y: minY,
      width: windowWidth,
      depth: WINDOW_CLEARANCE_MM * direction,
    };
  } else {
    // Vertical window
    const direction = minX === room.x ? 1 : -1;
    return {
      x: minX,
      y: minY,
      width: WINDOW_CLEARANCE_MM * direction,
      depth: windowHeight,
    };
  }
}

function isBBoxInside(inner: BBox, outer: BBox): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.depth <= outer.y + outer.depth
  );
}

function bboxesOverlap(a: BBox, b: BBox): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.depth &&
    a.y + a.depth > b.y
  );
}
