import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildNavMesh, canPlaceFurniture, findBestPosition, isPointWalkable } from "./navmesh";
import type { Opening, PlacedRoom, WallSegment } from "./types";

const SAMPLE_ROOM: PlacedRoom = {
  id: "living",
  name: "客飯廳",
  type: "living_dining",
  x: 0,
  y: 0,
  w: 5000,
  h: 3000,
  window_side: "bottom",
  window_facing: "S",
  has_window: true,
  flipped: false,
  missing_dimensions: false,
};

const SAMPLE_WALLS: WallSegment[] = [
  { x1: 0, y1: 0, x2: 5000, y2: 0 },     // bottom
  { x1: 5000, y1: 0, x2: 5000, y2: 3000 }, // right
  { x1: 5000, y1: 3000, x2: 0, y2: 3000 }, // top
  { x1: 0, y1: 3000, x2: 0, y2: 0 },       // left
];

const SAMPLE_OPENINGS: Opening[] = [
  { kind: "window", roomId: "living", x1: 1000, y1: 0, x2: 4000, y2: 0 },
  { kind: "door", roomId: "living", x1: 2000, y1: 3000, x2: 2900, y2: 3000 },
];

describe("buildNavMesh", () => {
  it("creates a valid navmesh for a simple room", () => {
    const navmesh = buildNavMesh(SAMPLE_ROOM, SAMPLE_WALLS, SAMPLE_OPENINGS);

    assert.ok(navmesh.roomAABB);
    assert.ok(navmesh.walkableArea);
    assert.ok(navmesh.forbiddenZones.length > 0);
    assert.ok(navmesh.windowClearance.length > 0);
  });

  it("walkable area is inset from room bounds", () => {
    const navmesh = buildNavMesh(SAMPLE_ROOM, SAMPLE_WALLS, SAMPLE_OPENINGS);
    const wa = navmesh.walkableArea;

    assert.ok(wa.x > SAMPLE_ROOM.x, "walkable x inset from room x");
    assert.ok(wa.y > SAMPLE_ROOM.y, "walkable y inset from room y");
    assert.ok(wa.x + wa.width < SAMPLE_ROOM.x + SAMPLE_ROOM.w, "walkable right inset");
    assert.ok(wa.y + wa.depth < SAMPLE_ROOM.y + SAMPLE_ROOM.h, "walkable bottom inset");
  });
});

describe("isPointWalkable", () => {
  it("returns true for center of room", () => {
    const navmesh = buildNavMesh(SAMPLE_ROOM, SAMPLE_WALLS, SAMPLE_OPENINGS);
    assert.equal(isPointWalkable(2500, 1500, navmesh), true);
  });

  it("returns false outside room", () => {
    const navmesh = buildNavMesh(SAMPLE_ROOM, SAMPLE_WALLS, SAMPLE_OPENINGS);
    assert.equal(isPointWalkable(-100, 1500, navmesh), false);
    assert.equal(isPointWalkable(6000, 1500, navmesh), false);
  });

  it("returns false in door clearance zone", () => {
    const navmesh = buildNavMesh(SAMPLE_ROOM, SAMPLE_WALLS, SAMPLE_OPENINGS);
    // Door at top, clearance extends inward (downward)
    assert.equal(isPointWalkable(2450, 2500, navmesh), false);
  });
});

describe("canPlaceFurniture", () => {
  it("allows placement in center of room", () => {
    const navmesh = buildNavMesh(SAMPLE_ROOM, SAMPLE_WALLS, SAMPLE_OPENINGS);
    assert.equal(canPlaceFurniture(2000, 1000, 1500, 800, navmesh), true);
  });

  it("rejects placement overlapping forbidden zone", () => {
    const navmesh = buildNavMesh(SAMPLE_ROOM, SAMPLE_WALLS, SAMPLE_OPENINGS);
    // Place near wall (forbidden zone)
    assert.equal(canPlaceFurniture(0, 0, 1500, 800, navmesh), false);
  });

  it("rejects placement overlapping existing furniture", () => {
    const navmesh = buildNavMesh(SAMPLE_ROOM, SAMPLE_WALLS, SAMPLE_OPENINGS);
    const existing = [{ x: 2000, y: 1000, width: 1500, depth: 800 }];
    assert.equal(canPlaceFurniture(2000, 1000, 1500, 800, navmesh, existing), false);
  });

  it("allows placement that doesn't overlap existing furniture", () => {
    const navmesh = buildNavMesh(SAMPLE_ROOM, SAMPLE_WALLS, SAMPLE_OPENINGS);
    const existing = [{ x: 0, y: 0, width: 1500, depth: 800 }];
    assert.equal(canPlaceFurniture(2000, 1000, 1500, 800, navmesh, existing), true);
  });
});

describe("findBestPosition", () => {
  it("finds a position for a small item", () => {
    const navmesh = buildNavMesh(SAMPLE_ROOM, SAMPLE_WALLS, SAMPLE_OPENINGS);
    const pos = findBestPosition(400, 400, navmesh);
    assert.ok(pos, "should find a position");
    assert.ok(pos!.x >= 0);
    assert.ok(pos!.y >= 0);
  });

  it("returns null if furniture is too large", () => {
    const navmesh = buildNavMesh(SAMPLE_ROOM, SAMPLE_WALLS, SAMPLE_OPENINGS);
    const pos = findBestPosition(10000, 10000, navmesh);
    assert.equal(pos, null);
  });

  it("prefers positions against walls", () => {
    const navmesh = buildNavMesh(SAMPLE_ROOM, SAMPLE_WALLS, SAMPLE_OPENINGS);
    const pos = findBestPosition(1000, 600, navmesh);
    assert.ok(pos);
    // Should be near a wall edge
    const distToEdge = Math.min(
      pos!.x - navmesh.walkableArea.x,
      navmesh.walkableArea.x + navmesh.walkableArea.width - pos!.x - 1000,
      pos!.y - navmesh.walkableArea.y,
      navmesh.walkableArea.y + navmesh.walkableArea.depth - pos!.y - 600
    );
    assert.ok(distToEdge < 500, `should be near wall, distance: ${distToEdge}`);
  });
});
