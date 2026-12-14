import { aabbOverlap, overlapRect, sharedEdgeLength, sharedEdgeSegment } from "./collision";
import { normalizeRooms } from "./normalize-rooms";
import type {
  LayoutDiagnostic,
  NormalizedRoom,
  Opening,
  PlacedRoom,
  Side,
  UnitInput,
  UnitLayout,
  WallSegment,
} from "./types";

type Band = "bottom" | "mid" | "top";

const PLACEHOLDER_MM = 2000;
const MIN_DOOR_MM = 700;
const WINDOW_RATIO = 0.55;

/**
 * Classify a room's vertical band from its position field.
 * position IS spatial layout — "bottom" = exterior, "top" = corridor side.
 */
function bandOf(position: string): Band {
  if (position.includes("bottom")) return "bottom";
  if (position.includes("top")) return "top";
  return "mid";
}

/**
 * Classify horizontal slot from position field.
 */
function xSlot(position: string): number {
  if (position.includes("left")) return 0;
  if (position.includes("right")) return 2;
  return 1;
}

/**
 * Compute placed size from raw dimensions.
 * Fixture dimensions are already in the correct orientation:
 * width_mm = dimension along X axis (horizontal)
 * length_mm = dimension along Y axis (vertical/depth)
 */
function roomSize(room: NormalizedRoom): { w: number; h: number; flipped: boolean } {
  const w = room.width_mm ?? PLACEHOLDER_MM;
  const h = room.length_mm ?? PLACEHOLDER_MM;
  return { w, h, flipped: false };
}

/**
 * Place rooms side by side within a band, each keeping its actual dimensions.
 * No stretching — rooms are placed at their natural width.
 */
function packBand(rooms: NormalizedRoom[], y: number): PlacedRoom[] {
  const sorted = [...rooms].sort((a, b) => {
    const slot = xSlot(a.position) - xSlot(b.position);
    if (slot !== 0) return slot;
    return a.name.localeCompare(b.name, "zh-Hant");
  });
  let x = 0;
  return sorted.map((room) => {
    const size = roomSize(room);
    const placed: PlacedRoom = {
      id: room.id,
      name: room.name,
      type: room.type,
      x,
      y,
      w: size.w,
      h: size.h,
      window_side: room.window_side,
      window_facing: room.window_facing,
      has_window: room.has_window,
      flipped: size.flipped,
      missing_dimensions: room.missing_dimensions,
    };
    x += size.w;
    return placed;
  });
}

function bandHeight(rooms: PlacedRoom[]): number {
  return rooms.reduce((max, room) => Math.max(max, room.h), 0);
}

/**
 * Scale rooms in a band horizontally so the band fills targetWidth.
 * Distributes extra width proportionally among all rooms (capped at 2x stretch).
 */
function scaleBandToWidth(rooms: PlacedRoom[], targetWidth: number): void {
  const currentWidth = rooms.reduce((sum, r) => sum + r.w, 0);
  if (currentWidth <= 0 || Math.abs(currentWidth - targetWidth) < 1) return;

  const ratio = targetWidth / currentWidth;
  // Cap stretch ratio to prevent extreme distortion (max 1.2x original width)
  const cappedRatio = Math.min(ratio, 1.2);
  const distributedWidth = currentWidth * cappedRatio;
  const leftover = targetWidth - distributedWidth;

  let x = 0;
  for (let i = 0; i < rooms.length; i++) {
    rooms[i].x = x;
    const baseW = rooms[i].w;
    // Distribute proportionally, last room gets the leftover
    if (i === rooms.length - 1) {
      rooms[i].w = targetWidth - x;
    } else {
      rooms[i].w = Math.round(baseW * cappedRatio);
    }
    x += rooms[i].w;
  }
}

function attachBalcony(indoor: PlacedRoom[], balcony: NormalizedRoom): PlacedRoom {
  const size = roomSize(balcony);
  const living = indoor.find((r) => r.type === "living_dining") ?? indoor[0];
  const pos = balcony.position;
  let x = living ? living.x + living.w - size.w : 0;
  if (pos.includes("left")) x = living ? living.x : 0;
  if (pos.includes("center") || pos.includes("middle") || (!pos.includes("left") && !pos.includes("right"))) {
    if (living) x = living.x + (living.w - size.w) / 2;
  }
  return {
    id: balcony.id,
    name: balcony.name,
    type: "balcony",
    x,
    y: -size.h,
    w: size.w,
    h: size.h,
    window_side: balcony.window_side,
    window_facing: balcony.window_facing,
    has_window: balcony.has_window,
    flipped: size.flipped,
    missing_dimensions: balcony.missing_dimensions,
  };
}

function resolveOverlaps(rooms: PlacedRoom[]): PlacedRoom[] {
  const next = rooms.map((room) => ({ ...room }));
  for (let iter = 0; iter < 24; iter++) {
    let moved = false;
    for (let i = 0; i < next.length; i++) {
      for (let j = i + 1; j < next.length; j++) {
        if (next[i].type === "balcony" || next[j].type === "balcony") continue;
        const overlap = overlapRect(next[i], next[j]);
        if (!overlap) continue;
        if (overlap.w <= overlap.h) next[j].x += overlap.w;
        else next[j].y += overlap.h;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return next;
}

export function wallForRoom(room: PlacedRoom): WallSegment[] {
  const { x, y, w, h } = room;
  return [
    { x1: x, y1: y, x2: x + w, y2: y },
    { x1: x + w, y1: y, x2: x + w, y2: y + h },
    { x1: x + w, y1: y + h, x2: x, y2: y + h },
    { x1: x, y1: y + h, x2: x, y2: y },
  ];
}

function openingOnSide(room: PlacedRoom, side: Side, ratio = WINDOW_RATIO): Opening {
  const span = side === "left" || side === "right" ? room.h : room.w;
  const length = Math.max(600, span * ratio);
  const inset = (span - length) / 2;
  if (side === "bottom") {
    return {
      kind: "window",
      roomId: room.id,
      x1: room.x + inset,
      y1: room.y,
      x2: room.x + inset + length,
      y2: room.y,
    };
  }
  if (side === "top") {
    return {
      kind: "window",
      roomId: room.id,
      x1: room.x + inset,
      y1: room.y + room.h,
      x2: room.x + inset + length,
      y2: room.y + room.h,
    };
  }
  if (side === "left") {
    return {
      kind: "window",
      roomId: room.id,
      x1: room.x,
      y1: room.y + inset,
      x2: room.x,
      y2: room.y + inset + length,
    };
  }
  return {
    kind: "window",
    roomId: room.id,
    x1: room.x + room.w,
    y1: room.y + inset,
    x2: room.x + room.w,
    y2: room.y + inset + length,
  };
}

function doorOnSegment(
  seg: { x1: number; y1: number; x2: number; y2: number },
  roomId: string
): Opening {
  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  const len = Math.hypot(dx, dy);
  const door = Math.min(900, Math.max(700, len * 0.35));
  const t0 = (len - door) / 2 / len;
  const t1 = t0 + door / len;
  return {
    kind: "door",
    roomId,
    x1: seg.x1 + dx * t0,
    y1: seg.y1 + dy * t0,
    x2: seg.x1 + dx * t1,
    y2: seg.y1 + dy * t1,
  };
}

function collectDiagnostics(rooms: PlacedRoom[]): LayoutDiagnostic[] {
  const diagnostics: LayoutDiagnostic[] = [];
  for (const room of rooms) {
    if (room.missing_dimensions) {
      diagnostics.push({
        severity: "error",
        code: "missing_dimensions",
        message: `${room.name} 缺少 width_mm / length_mm，已用 ${PLACEHOLDER_MM}mm 佔位`,
        roomId: room.id,
      });
    }
    if (room.flipped) {
      diagnostics.push({
        severity: "info",
        code: "axis_flipped",
        message: `${room.name} 按窗邊把長邊對準外牆`,
        roomId: room.id,
      });
    }
  }
  const indoor = rooms.filter((r) => r.type !== "balcony");
  const facadeY = indoor.reduce((m, r) => Math.min(m, r.y), Infinity);

  // Collect rooms by band for cross-checking
  const bandRooms: Record<string, PlacedRoom[]> = { bottom: [], mid: [], top: [] };
  for (const room of indoor) {
    const b = room.y + room.h / 2 < (facadeY + (indoor.reduce((mx, r) => Math.max(mx, r.y + r.h), 0)) / 2) ? "bottom" : "top";
    // Approximate band from Y position
    const maxY = indoor.reduce((mx, r) => Math.max(mx, r.y + r.h), 0);
    const third = (maxY - facadeY) / 3;
    if (room.y + room.h / 2 < facadeY + third) bandRooms["bottom"].push(room);
    else if (room.y + room.h / 2 > facadeY + third * 2) bandRooms["top"].push(room);
    else bandRooms["mid"].push(room);
  }

  for (const room of indoor) {
    // Window side vs facade check
    if (room.window_side === "bottom" && room.y > facadeY + 1) {
      diagnostics.push({
        severity: "warn",
        code: "window_not_on_facade",
        message: `${room.name} 標了 bottom 窗，但組裝後唔喺外牆（position 可能同 window_side 衝突）`,
        roomId: room.id,
      });
    }
    // Window on corridor side (top band with window_side top = likely wrong)
    if (room.window_side === "top" && room.y > facadeY + 1) {
      diagnostics.push({
        severity: "warn",
        code: "window_on_corridor",
        message: `${room.name} 窗喺走廊面，可能 AI 方向搞反`,
        roomId: room.id,
      });
    }
    // Bathroom/kitchen window should not be on exterior (rare exception)
    if ((room.type === "bathroom" || room.type === "kitchen") && room.window_side && room.window_side !== "top") {
      diagnostics.push({
        severity: "info",
        code: "service_room_window",
        message: `${room.name} 有窗喺 ${room.window_side} 面，浴室/廚房通常無外窗`,
        roomId: room.id,
      });
    }
  }
  for (let i = 0; i < rooms.length; i++) {
    for (let j = i + 1; j < rooms.length; j++) {
      if (rooms[i].type === "balcony" || rooms[j].type === "balcony") continue;
      if (aabbOverlap(rooms[i], rooms[j])) {
        diagnostics.push({
          severity: "error",
          code: "overlap",
          message: `${rooms[i].name} 與 ${rooms[j].name} 重疊`,
          roomId: rooms[i].id,
        });
      }
    }
  }
  if (rooms.length === 0) {
    diagnostics.push({
      severity: "error",
      code: "empty",
      message: "沒有可用的 room_details",
    });
  }
  return diagnostics;
}

export function assembleLayout(input: UnitInput): UnitLayout {
  const normalized = normalizeRooms(input.rooms);
  const indoor = normalized.filter((room) => room.type !== "balcony");
  const balconies = normalized.filter((room) => room.type === "balcony");

  // ── Step 1: Classify rooms into vertical bands using position field ──
  // position IS spatial layout: "bottom" = exterior/facade, "top" = corridor/entrance
  const bands: Record<Band, NormalizedRoom[]> = { bottom: [], mid: [], top: [] };
  for (const room of indoor) bands[bandOf(room.position)].push(room);

  const placed: PlacedRoom[] = [];
  let y = 0;
  const bandWidths: { band: Band; rooms: PlacedRoom[]; width: number }[] = [];

  // ── Step 2: Pack each band — rooms keep their actual dimensions ──
  for (const band of ["bottom", "mid", "top"] as Band[]) {
    if (bands[band].length === 0) continue;
    const packed = packBand(bands[band], y);
    const bandWidth = packed.reduce((sum, r) => sum + r.w, 0);
    bandWidths.push({ band, rooms: packed, width: bandWidth });
    placed.push(...packed);
    y += bandHeight(packed);
  }

  // ── Step 3: Scale all bands to the maximum width ──
  // This ensures all bands are aligned and there are no gaps
  const maxWidth = Math.max(...bandWidths.map((b) => b.width));
  for (const { rooms: bandRooms } of bandWidths) {
    scaleBandToWidth(bandRooms, maxWidth);
  }

  // ── Step 4: Attach balconies ──
  for (const balcony of balconies) {
    placed.push(attachBalcony(placed, balcony));
  }

  // ── Step 5: Resolve overlaps ──
  const rooms = resolveOverlaps(placed);

  const walls: WallSegment[] = rooms.flatMap(wallForRoom);
  const openings: Opening[] = [];

  // ── Step 6: Place windows ──
  for (const room of rooms) {
    if (room.has_window === false && !room.window_side) continue;
    if (room.type === "balcony") continue;
    const side = room.window_side;
    if (side) openings.push(openingOnSide(room, side));
  }

  // ── Step 7: Place doors between adjacent rooms ──
  for (let i = 0; i < rooms.length; i++) {
    for (let j = i + 1; j < rooms.length; j++) {
      if (rooms[i].type === "balcony" || rooms[j].type === "balcony") continue;
      if (sharedEdgeLength(rooms[i], rooms[j]) < MIN_DOOR_MM) continue;
      const seg = sharedEdgeSegment(rooms[i], rooms[j]);
      if (seg) openings.push(doorOnSegment(seg, rooms[i].id));
    }
  }

  // ── Step 8: Compute bounds and entrance ──
  const xs = rooms.flatMap((r) => [r.x, r.x + r.w]);
  const ys = rooms.flatMap((r) => [r.y, r.y + r.h]);
  const minX = xs.length ? Math.min(...xs) : 0;
  const minY = ys.length ? Math.min(...ys) : 0;
  const maxX = xs.length ? Math.max(...xs) : 0;
  const maxY = ys.length ? Math.max(...ys) : 0;

  const topRooms = rooms.filter((r) => r.type !== "balcony" && Math.abs(r.y + r.h - maxY) < 1);
  const entranceX = topRooms.length
    ? topRooms.reduce((sum, r) => sum + r.x + r.w / 2, 0) / topRooms.length
    : (minX + maxX) / 2;
  openings.push({
    kind: "entrance",
    x1: entranceX - 450,
    y1: maxY,
    x2: entranceX + 450,
    y2: maxY,
  });

  return {
    rooms,
    walls,
    openings,
    bounds: { x: minX, y: minY, w: maxX - minX, h: maxY - minY },
    diagnostics: collectDiagnostics(rooms),
    entrance: { x: entranceX, y: maxY },
  };
}

export function layoutHasErrors(layout: UnitLayout): boolean {
  return layout.diagnostics.some((d) => d.severity === "error");
}
