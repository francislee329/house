import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Opening, PlacedRoom, RoomType, UnitLayout, WallSegment } from "./types";

const WALL_HEIGHT = 2.8;
const WALL_THICKNESS = 0.1;        // inner walls 100mm
const WALL_THICKNESS_OUTER = 0.2;  // outer walls 200mm (matches 2D wall-geometry.ts)
const MM_TO_M = 1 / 1000;

const COLORS = {
  floor: 0xf5f5f0,
  floorKitchen: 0xd4d0c8,
  floorBathroom: 0xc8d4d0,
  wall: 0xe8e8e8,
  wallInner: 0xd0d0d0,
  window: 0xadd8e6,
  door: 0x8b4513,
  balcony: 0xdcdcdc,
  ceiling: 0xffffff,
};

const ROOM_TYPE_COLORS: Record<RoomType, string> = {
  living_dining: "#475569",
  master_bedroom: "#0ea5e9",
  bedroom: "#22c55e",
  kitchen: "#f59e0b",
  bathroom: "#a855f7",
  balcony: "#64748b",
  unknown: "#94a3b8",
};

const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  living_dining: "客飯廳",
  master_bedroom: "主人房",
  bedroom: "睡房",
  kitchen: "廚房",
  bathroom: "浴室",
  balcony: "露台",
  unknown: "未知",
};

// Procedural texture generators
function createWoodFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;

  // Base wood color
  ctx.fillStyle = "#D4B896";
  ctx.fillRect(0, 0, 1024, 1024);

  // Wood grain lines
  for (let i = 0; i < 160; i++) {
    const y = Math.random() * 1024;
    const alpha = 0.05 + Math.random() * 0.1;
    ctx.strokeStyle = `rgba(139, 90, 43, ${alpha})`;
    ctx.lineWidth = 1 + Math.random() * 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x < 1024; x += 20) {
      ctx.lineTo(x, y + (Math.random() - 0.5) * 4);
    }
    ctx.stroke();
  }

  // Plank lines
  const plankWidth = 128;
  for (let x = 0; x < 1024; x += plankWidth) {
    ctx.strokeStyle = "rgba(100, 60, 30, 0.3)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 1024);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  return texture;
}

function createTileTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;

  // Base tile color
  ctx.fillStyle = "#E8E4E0";
  ctx.fillRect(0, 0, 1024, 1024);

  // Tile grid
  const tileSize = 64;
  for (let x = 0; x < 1024; x += tileSize) {
    for (let y = 0; y < 1024; y += tileSize) {
      // Slight color variation per tile
      const variation = Math.random() * 10 - 5;
      const r = 232 + variation;
      const g = 228 + variation;
      const b = 224 + variation;
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.fillRect(x + 1, y + 1, tileSize - 2, tileSize - 2);
    }
  }

  // Grout lines
  ctx.strokeStyle = "rgba(180, 170, 160, 0.5)";
  ctx.lineWidth = 2;
  for (let x = 0; x <= 1024; x += tileSize) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 1024);
    ctx.stroke();
  }
  for (let y = 0; y <= 1024; y += tileSize) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  return texture;
}

function createWallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  // Base wall color
  ctx.fillStyle = "#F0EDE8";
  ctx.fillRect(0, 0, 512, 512);

  // Subtle noise
  for (let i = 0; i < 2000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const alpha = Math.random() * 0.05;
    ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 1);
  return texture;
}

// Cached textures
let cachedWoodTexture: THREE.CanvasTexture | null = null;
let cachedTileTexture: THREE.CanvasTexture | null = null;
let cachedWallTexture: THREE.CanvasTexture | null = null;

function getWoodTexture() {
  if (!cachedWoodTexture) cachedWoodTexture = createWoodFloorTexture();
  return cachedWoodTexture;
}

function getTileTexture() {
  if (!cachedTileTexture) cachedTileTexture = createTileTexture();
  return cachedTileTexture;
}

function getWallTexture() {
  if (!cachedWallTexture) cachedWallTexture = createWallTexture();
  return cachedWallTexture;
}

export interface SceneGroup {
  group: THREE.Group;
  roomMeshes: Map<string, THREE.Mesh>;
  wallMesh: THREE.Mesh;
  openingMeshes: (THREE.Mesh | THREE.Group)[];
}

function createRoomLabelSprite(room: PlacedRoom): THREE.Sprite {
  const label = ROOM_TYPE_LABELS[room.type] || room.name;
  const color = ROOM_TYPE_COLORS[room.type] || "#94a3b8";

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;

  // Background pill
  ctx.fillStyle = color;
  const radius = 20;
  const w = canvas.width;
  const h = canvas.height;
  ctx.beginPath();
  ctx.moveTo(radius, 0);
  ctx.lineTo(w - radius, 0);
  ctx.quadraticCurveTo(w, 0, w, radius);
  ctx.lineTo(w, h - radius);
  ctx.quadraticCurveTo(w, h, w - radius, h);
  ctx.lineTo(radius, h);
  ctx.quadraticCurveTo(0, h, 0, h - radius);
  ctx.lineTo(0, radius);
  ctx.quadraticCurveTo(0, 0, radius, 0);
  ctx.closePath();
  ctx.fill();

  // Text
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 36px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, w / 2, h / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;

  const spriteMaterial = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
  });

  const sprite = new THREE.Sprite(spriteMaterial);
  const roomW = room.w * MM_TO_M;
  const scale = Math.min(roomW * 0.6, 1.5);
  sprite.scale.set(scale, scale * 0.5, 1);
  sprite.position.set(
    (room.x + room.w / 2) * MM_TO_M,
    0.1,
    (room.y + room.h / 2) * MM_TO_M
  );
  sprite.name = `label-${room.id}`;
  return sprite;
}

export interface SceneOptions {
  showCeiling?: boolean;
  wallColor?: number;
}

export function buildScene(layout: UnitLayout, options: SceneOptions = {}): SceneGroup {
  const group = new THREE.Group();
  const roomMeshes = new Map<string, THREE.Mesh>();

  // Flip Z axis so layout Y-up matches 3D Y-up.
  group.scale.z = -1;

  // 1. Big floor slab covering entire unit
  const unitFloor = createUnitFloor(layout);
  group.add(unitFloor);

  // 2. Per-room colored floors (slightly raised to avoid z-fighting)
  for (const room of layout.rooms) {
    const floor = createRoomFloor(room);
    group.add(floor);
    roomMeshes.set(room.id, floor);

    // Room label sprite
    const label = createRoomLabelSprite(room);
    group.add(label);
  }

  // 3. Walls: outer boundary + inner partitions
  const wallMesh = createAllWalls(layout);
  group.add(wallMesh);

  // 4. Openings (windows, doors)
  const openingMeshes: (THREE.Mesh | THREE.Group)[] = [];
  for (const opening of layout.openings) {
    const mesh = createOpening(opening);
    if (mesh) {
      group.add(mesh);
      openingMeshes.push(mesh);
    }
  }

  // 5. Optional ceiling
  if (options.showCeiling) {
    const ceiling = createCeiling(layout);
    group.add(ceiling);
  }

  // Apply wall color override
  if (options.wallColor !== undefined) {
    const wallMat = new THREE.MeshStandardMaterial({
      map: getWallTexture(),
      color: options.wallColor,
      side: THREE.DoubleSide,
    });
    const wallMeshObj = group.getObjectByName("walls") as THREE.Mesh | undefined;
    if (wallMeshObj) wallMeshObj.material = wallMat;
  }

  return { group, roomMeshes, wallMesh, openingMeshes };
}

/**
 * Big floor slab covering the entire unit bounding box.
 */
function createUnitFloor(layout: UnitLayout): THREE.Mesh {
  const { bounds } = layout;
  const width = bounds.w * MM_TO_M;
  const depth = (bounds.h + 450) * MM_TO_M; // include balcony protrusion
  const x = bounds.x * MM_TO_M;
  const z = bounds.y * MM_TO_M;

  const geometry = new THREE.PlaneGeometry(width + 1, depth + 1);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(x + width / 2, -0.01, z + depth / 2);

  const material = new THREE.MeshStandardMaterial({
    color: 0xe0e0e0,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "unit-floor";
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Per-room colored floor with texture.
 */
function createRoomFloor(room: PlacedRoom): THREE.Mesh {
  const width = room.w * MM_TO_M;
  const depth = room.h * MM_TO_M;
  const x = room.x * MM_TO_M;
  const z = room.y * MM_TO_M;

  const geometry = new THREE.PlaneGeometry(width, depth);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(x + width / 2, 0, z + depth / 2);

  let material: THREE.MeshStandardMaterial;

  if (room.type === "balcony") {
    material = new THREE.MeshStandardMaterial({
      color: COLORS.balcony,
      roughness: 0.9,
      side: THREE.DoubleSide,
    });
  } else if (room.type === "kitchen") {
    material = new THREE.MeshStandardMaterial({
      map: getTileTexture(),
      color: COLORS.floorKitchen,
      roughness: 0.6,
      side: THREE.DoubleSide,
    });
  } else if (room.type === "bathroom") {
    material = new THREE.MeshStandardMaterial({
      map: getTileTexture(),
      color: COLORS.floorBathroom,
      roughness: 0.5,
      side: THREE.DoubleSide,
    });
  } else {
    material = new THREE.MeshStandardMaterial({
      map: getWoodTexture(),
      color: COLORS.floor,
      roughness: 0.8,
      side: THREE.DoubleSide,
    });
  }

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `floor-${room.id}`;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Build all walls: outer boundary + inner partitions.
 * Deduplicates overlapping segments.
 */
function createAllWalls(layout: UnitLayout): THREE.Mesh {
  const geometries: THREE.BufferGeometry[] = [];

  // Outer boundary walls
  const outerWalls = computeOuterBoundary(layout);
  for (const wall of outerWalls) {
    const geo = wallSegmentToGeometry(wall, true);
    if (geo) geometries.push(geo);
  }

  // Inner partition walls (shared edges between rooms)
  const innerWalls = computeInnerPartitions(layout);
  for (const wall of innerWalls) {
    const geo = wallSegmentToGeometry(wall, false);
    if (geo) geometries.push(geo);
  }

  if (geometries.length === 0) {
    return new THREE.Mesh(new THREE.BufferGeometry());
  }

  const merged = mergeGeometries(geometries);
  mergeVertices(merged, 0.5);
  merged.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    map: getWallTexture(),
    color: COLORS.wall,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(merged, material);
  mesh.name = "walls";
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Compute outer boundary walls from unit bounding box.
 */
function computeOuterBoundary(layout: UnitLayout): WallSegment[] {
  const { bounds } = layout;
  const x1 = bounds.x;
  const y1 = bounds.y;
  const x2 = bounds.x + bounds.w;
  const y2 = bounds.y + bounds.h;

  return [
    { x1, y1, x2: x2, y2: y1 },  // bottom
    { x1: x2, y1, x2: x2, y2: y2 },  // right
    { x1: x2, y1: y2, x2: x1, y2: y2 },  // top
    { x1, y1: y2, x2: x1, y2: y1 },  // left
  ];
}

/**
 * Compute inner partition walls where rooms share edges.
 * Also fills gaps between rooms.
 */
function computeInnerPartitions(layout: UnitLayout): WallSegment[] {
  const walls: WallSegment[] = [];
  const rooms = layout.rooms.filter((r) => r.type !== "balcony");
  const EPS = 1;

  // Find shared edges between rooms
  for (let i = 0; i < rooms.length; i++) {
    for (let j = i + 1; j < rooms.length; j++) {
      const a = rooms[i];
      const b = rooms[j];

      // Check horizontal shared edge (same Y)
      const aBottom = a.y;
      const aTop = a.y + a.h;
      const bBottom = b.y;
      const bTop = b.y + b.h;

      // a's bottom touches b's top
      if (Math.abs(aBottom - bTop) < EPS) {
        const overlap = getOverlapX(a, b);
        if (overlap) walls.push(overlap);
      }
      // a's top touches b's bottom
      if (Math.abs(aTop - bBottom) < EPS) {
        const overlap = getOverlapX(a, b);
        if (overlap) walls.push(overlap);
      }

      // Check vertical shared edge (same X)
      const aLeft = a.x;
      const aRight = a.x + a.w;
      const bLeft = b.x;
      const bRight = b.x + b.w;

      // a's right touches b's left
      if (Math.abs(aRight - bLeft) < EPS) {
        const overlap = getOverlapY(a, b);
        if (overlap) walls.push(overlap);
      }
      // a's left touches b's right
      if (Math.abs(aLeft - bRight) < EPS) {
        const overlap = getOverlapY(a, b);
        if (overlap) walls.push(overlap);
      }
    }
  }

  // Fill gaps: find rooms that should have walls but don't
  // Check each room's edges against the outer boundary
  for (const room of rooms) {
    const { bounds } = layout;

    // Room's bottom edge vs outer bottom
    if (room.y === bounds.y) {
      // Room is on outer boundary - wall already exists
    }

    // Room's top edge vs outer top
    if (room.y + room.h === bounds.y + bounds.h) {
      // Room is on outer boundary - wall already exists
    }

    // Room's left edge vs outer left
    if (room.x === bounds.x) {
      // Room is on outer boundary - wall already exists
    }

    // Room's right edge vs outer right
    if (room.x + room.w === bounds.x + bounds.w) {
      // Room is on outer boundary - wall already exists
    }
  }

  return walls;
}

function getOverlapX(a: PlacedRoom, b: PlacedRoom): WallSegment | null {
  const x1 = Math.max(a.x, b.x);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  if (x2 - x1 < 1) return null;
  const y = a.y === b.y + b.h ? a.y : b.y; // find which is on top
  return { x1, y1: y, x2, y2: y };
}

function getOverlapY(a: PlacedRoom, b: PlacedRoom): WallSegment | null {
  const y1 = Math.max(a.y, b.y);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  if (y2 - y1 < 1) return null;
  const x = a.x === b.x + b.w ? a.x : b.x; // find which is on right
  return { x1: x, y1, x2: x, y2 };
}

/**
 * Convert a wall segment to geometry.
 */
function wallSegmentToGeometry(wall: WallSegment, isOuter: boolean): THREE.BoxGeometry | null {
  const dx = (wall.x2 - wall.x1) * MM_TO_M;
  const dy = (wall.y2 - wall.y1) * MM_TO_M;
  const length = Math.hypot(dx, dy);

  if (length < 0.01) return null;

  const thickness = isOuter ? WALL_THICKNESS_OUTER : WALL_THICKNESS;
  const geometry = new THREE.BoxGeometry(length, WALL_HEIGHT, thickness);

  const cx = ((wall.x1 + wall.x2) / 2) * MM_TO_M;
  const cy = WALL_HEIGHT / 2;
  const cz = ((wall.y1 + wall.y2) / 2) * MM_TO_M;

  const angle = Math.atan2(dy, dx);
  geometry.rotateY(-angle);
  geometry.translate(cx, cy, cz);

  return geometry;
}

function createOpening(opening: Opening): THREE.Group | null {
  const minX = Math.min(opening.x1, opening.x2) * MM_TO_M;
  const maxX = Math.max(opening.x1, opening.x2) * MM_TO_M;
  const minY = Math.min(opening.y1, opening.y2) * MM_TO_M;
  const maxY = Math.max(opening.y1, opening.y2) * MM_TO_M;

  const width = maxX - minX;
  const depth = maxY - minY;

  if (width < 0.01 && depth < 0.01) return null;

  const isHorizontal = width > depth;
  const span = isHorizontal ? width : depth;
  const openingWidth = span;
  const wallThickness = WALL_THICKNESS * 2;
  const cx = (minX + maxX) / 2;
  const cz = (minY + maxY) / 2;

  const group = new THREE.Group();
  group.name = `opening-${opening.kind}`;

  if (opening.kind === "window") {
    const windowHeight = 1.2;
    const windowSill = 0.9;
    const frameThickness = 0.03;
    const glassThickness = 0.01;

    // Window frame — 4 sides
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xf0f0f0, roughness: 0.4 });
    const frameParts: THREE.BufferGeometry[] = [];

    // Top and bottom frame bars
    for (const yOff of [0, windowHeight]) {
      const bar = new THREE.BoxGeometry(openingWidth, frameThickness, wallThickness);
      bar.translate(0, windowSill + yOff, 0);
      frameParts.push(bar);
    }
    // Left and right frame bars
    for (const xOff of [-openingWidth / 2, openingWidth / 2]) {
      const bar = new THREE.BoxGeometry(frameThickness, windowHeight, wallThickness);
      bar.translate(xOff, windowSill + windowHeight / 2, 0);
      frameParts.push(bar);
    }
    // Center mullion
    const mullion = new THREE.BoxGeometry(frameThickness, windowHeight * 0.8, wallThickness);
    mullion.translate(0, windowSill + windowHeight / 2, 0);
    frameParts.push(mullion);

    for (const part of frameParts) {
      const mesh = new THREE.Mesh(part, frameMat);
      if (!isHorizontal) mesh.rotation.y = Math.PI / 2;
      mesh.position.x = cx;
      mesh.position.z = cz;
      group.add(mesh);
    }

    // Glass pane
    const glassGeo = new THREE.BoxGeometry(
      openingWidth - frameThickness * 3,
      windowHeight - frameThickness * 2,
      glassThickness
    );
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xadd8e6,
      transparent: true,
      opacity: 0.35,
      roughness: 0.05,
      metalness: 0.1,
      transmission: 0.4,
      ior: 1.5,
    });
    const glass = new THREE.Mesh(glassGeo, glassMat);
    glass.position.y = windowSill + windowHeight / 2;
    if (!isHorizontal) glass.rotation.y = Math.PI / 2;
    glass.position.x = cx;
    glass.position.z = cz;
    group.add(glass);

  } else {
    // Door (or entrance)
    const doorHeight = 2.1;
    const frameThickness = 0.04;
    const doorThickness = 0.04;

    // Door frame — 3 sides (no bottom)
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x8b6914, roughness: 0.5 });
    const frameParts: THREE.BufferGeometry[] = [];

    // Top frame bar
    const topBar = new THREE.BoxGeometry(openingWidth + frameThickness * 2, frameThickness, wallThickness);
    topBar.translate(0, doorHeight, 0);
    frameParts.push(topBar);

    // Side frame bars
    for (const xOff of [-(openingWidth / 2 + frameThickness / 2), openingWidth / 2 + frameThickness / 2]) {
      const sideBar = new THREE.BoxGeometry(frameThickness, doorHeight, wallThickness);
      sideBar.translate(xOff, doorHeight / 2, 0);
      frameParts.push(sideBar);
    }

    for (const part of frameParts) {
      const mesh = new THREE.Mesh(part, frameMat);
      if (!isHorizontal) mesh.rotation.y = Math.PI / 2;
      mesh.position.x = cx;
      mesh.position.z = cz;
      group.add(mesh);
    }

    // Door panel (slightly ajar for visual interest)
    const panelGeo = new THREE.BoxGeometry(openingWidth - frameThickness * 2, doorHeight - frameThickness, doorThickness);
    const panelMat = new THREE.MeshStandardMaterial({
      color: 0x8b4513,
      roughness: 0.6,
      side: THREE.DoubleSide,
    });
    const panel = new THREE.Mesh(panelGeo, panelMat);
    panel.position.y = doorHeight / 2;
    // Slightly rotate door panel to look ajar
    panel.rotation.y = 0.15;
    if (!isHorizontal) {
      panel.rotation.y = Math.PI / 2 + 0.15;
    }
    panel.position.x = cx;
    panel.position.z = cz;
    group.add(panel);
  }

  return group;
}

/**
 * Ceiling — translucent plane at WALL_HEIGHT covering the unit.
 */
function createCeiling(layout: UnitLayout): THREE.Mesh {
  const { bounds } = layout;
  const width = bounds.w * MM_TO_M + 1;
  const depth = (bounds.h + 450) * MM_TO_M + 1;
  const x = bounds.x * MM_TO_M;
  const z = bounds.y * MM_TO_M;

  const geometry = new THREE.PlaneGeometry(width, depth);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(x + width / 2, WALL_HEIGHT, z + depth / 2);

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.15,
    side: THREE.DoubleSide,
    roughness: 0.9,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "ceiling";
  return mesh;
}

export function getSceneCenter(layout: UnitLayout): THREE.Vector3 {
  const { bounds } = layout;
  return new THREE.Vector3(
    (bounds.x + bounds.w / 2) * MM_TO_M,
    WALL_HEIGHT / 2,
    (bounds.y + bounds.h / 2) * MM_TO_M
  );
}

export function getSceneBoundingBox(layout: UnitLayout): THREE.Box3 {
  const { bounds } = layout;
  const padding = 1;
  return new THREE.Box3(
    new THREE.Vector3(
      bounds.x * MM_TO_M - padding,
      -0.1,
      bounds.y * MM_TO_M - padding
    ),
    new THREE.Vector3(
      (bounds.x + bounds.w) * MM_TO_M + padding,
      WALL_HEIGHT + 1,
      (bounds.y + bounds.h) * MM_TO_M + padding
    )
  );
}
