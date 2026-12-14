import { getFurnitureById, type FurnitureDef } from "@/data/furniture-catalog";
import { PLACEMENT_RULES, type PlacementRule } from "@/data/placement-rules";
import type { PlacedRoom, UnitLayout, Opening } from "./types";
import { buildNavMesh, canPlaceFurniture, type BBox, type NavMesh } from "./navmesh";

export interface AutoFurnitureResult {
  id: string;
  def: FurnitureDef;
  x: number;
  y: number;
  rotation: number;
  roomId: string;
}

/**
 * Auto-furnish a layout based on room types and placement rules.
 */
export function autoFurnish(layout: UnitLayout): AutoFurnitureResult[] {
  const results: AutoFurnitureResult[] = [];
  const placedBBoxes: BBox[] = [];

  // Sort rooms by priority (living first, then bedrooms)
  const sortedRooms = [...layout.rooms].sort((a, b) => {
    const order = ["living_dining", "master_bedroom", "bedroom"];
    return order.indexOf(a.type) - order.indexOf(b.type);
  });

  for (const room of sortedRooms) {
    const rules = PLACEMENT_RULES[room.type] || [];

    for (const rule of rules) {
      const def = getFurnitureById(rule.furnitureType);
      if (!def) continue;

      // Build navmesh for this room
      const navmesh = buildNavMesh(room, layout.walls, layout.openings);

      // Find valid position
      const pos = findPositionForRule(rule, def, navmesh, placedBBoxes);
      if (pos) {
        results.push({
          id: `auto-${room.id}-${rule.furnitureType}`,
          def,
          x: pos.x,
          y: pos.y,
          rotation: pos.rotation,
          roomId: room.id,
        });

        // Add to placed items for collision detection
        placedBBoxes.push({
          x: pos.x,
          y: pos.y,
          width: def.width,
          depth: def.depth,
        });
      }
    }
  }

  return results;
}

interface PositionResult {
  x: number;
  y: number;
  rotation: number;
}

function findPositionForRule(
  rule: PlacementRule,
  def: FurnitureDef,
  navmesh: NavMesh,
  existing: BBox[]
): PositionResult | null {
  const { clearance_mm } = rule;
  const step = 100; // 100mm grid search (finer)

  const candidates: PositionResult[] = [];

  // Try with full clearance first, then reduce
  for (const clearanceReduction of [0, 0.5, 1]) {
    const effectiveClearance = clearance_mm * (1 - clearanceReduction);

    for (
      let x = navmesh.walkableArea.x;
      x <= navmesh.walkableArea.x + navmesh.walkableArea.width - def.width;
      x += step
    ) {
      for (
        let y = navmesh.walkableArea.y;
        y <= navmesh.walkableArea.y + navmesh.walkableArea.depth - def.depth;
        y += step
      ) {
        // Check if furniture fits within room bounds (not just walkable area)
        const inRoom = x >= navmesh.roomAABB.x && y >= navmesh.roomAABB.y &&
          x + def.width <= navmesh.roomAABB.x + navmesh.roomAABB.width &&
          y + def.depth <= navmesh.roomAABB.y + navmesh.roomAABB.depth;
        if (!inRoom) continue;

        // Check collision with existing furniture
        const furnitureBBox: BBox = { x, y, width: def.width, depth: def.depth };
        const overlapsExisting = existing.some((e) => bboxesOverlap(furnitureBBox, e));
        if (overlapsExisting) continue;

        // Score: prefer positions against walls
        const distToWall = Math.min(
          x,
          navmesh.roomAABB.width - x - def.width,
          y,
          navmesh.roomAABB.depth - y - def.depth
        );
        candidates.push({ x, y, rotation: 0 });
      }
    }

    if (candidates.length > 0) break;
  }

  if (candidates.length === 0) return null;

  // Sort by distance to wall (closest first)
  candidates.sort((a, b) => {
    const distA = Math.min(
      a.x,
      navmesh.roomAABB.width - a.x - def.width,
      a.y,
      navmesh.roomAABB.depth - a.y - def.depth
    );
    const distB = Math.min(
      b.x,
      navmesh.roomAABB.width - b.x - def.width,
      b.y,
      navmesh.roomAABB.depth - b.y - def.depth
    );
    return distA - distB;
  });

  return candidates[0];
}

function bboxesOverlap(a: BBox, b: BBox): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.depth &&
    a.y + a.depth > b.y
  );
}
