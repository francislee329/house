import type { NormalizedRoom, RawRoom, RoomType, Side } from "./types";

const TYPE_ALIASES: Record<string, RoomType> = {
  living_dining: "living_dining",
  living: "living_dining",
  dining: "living_dining",
  客飯廳: "living_dining",
  客廳: "living_dining",
  飯廳: "living_dining",
  master_bedroom: "master_bedroom",
  主人房: "master_bedroom",
  bedroom: "bedroom",
  睡房: "bedroom",
  睡房2: "bedroom",
  kitchen: "kitchen",
  廚房: "kitchen",
  bathroom: "bathroom",
  浴室: "bathroom",
  廁所: "bathroom",
  balcony: "balcony",
  露台: "balcony",
};

const SIDES: Side[] = ["top", "bottom", "left", "right"];

export function extractRooms(raw: unknown): RawRoom[] {
  if (!raw) return [];
  if (typeof raw === "string") {
    try {
      return extractRooms(JSON.parse(raw));
    } catch {
      return [];
    }
  }
  if (Array.isArray(raw)) return raw as RawRoom[];
  if (typeof raw === "object" && raw !== null && "rooms" in raw) {
    const rooms = (raw as { rooms: unknown }).rooms;
    if (Array.isArray(rooms)) return rooms as RawRoom[];
  }
  return [];
}

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 ? value : null;
  }
  // Strip common suffixes: "mm", "~", whitespace
  let s = String(value).trim();
  s = s.replace(/~/g, "").replace(/mm\b/gi, "").trim();
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function inferType(room: RawRoom): RoomType {
  const typeKey = (room.type || "").toLowerCase().trim();
  if (typeKey && TYPE_ALIASES[typeKey]) return TYPE_ALIASES[typeKey];
  const name = (room.name || "").trim();
  if (TYPE_ALIASES[name]) return TYPE_ALIASES[name];
  if (name.includes("主人")) return "master_bedroom";
  if (name.includes("睡")) return "bedroom";
  if (name.includes("客") || name.includes("飯") || name.includes("廳")) {
    return "living_dining";
  }
  if (name.includes("廚")) return "kitchen";
  if (name.includes("浴") || name.includes("廁")) return "bathroom";
  if (name.includes("露") || name.includes("台")) return "balcony";
  return "unknown";
}

function parseSide(value: string | null | undefined): Side | null {
  if (!value) return null;
  const token = value.toLowerCase();
  for (const side of SIDES) {
    if (token === side || token.endsWith(`_${side}`) || token.startsWith(`${side}_`)) {
      if (token === "center" || token === "middle") return null;
      if (SIDES.includes(token as Side)) return token as Side;
    }
  }
  if (token.includes("bottom")) return "bottom";
  if (token.includes("top")) return "top";
  if (token.includes("left")) return "left";
  if (token.includes("right")) return "right";
  return null;
}

export function normalizeRooms(raw: unknown): NormalizedRoom[] {
  return extractRooms(raw).map((room, index) => {
    const width_mm = toNumber(room.width_mm);
    const length_mm = toNumber(room.length_mm);
    const name = (room.name || `房間${index + 1}`).trim();
    return {
      id: `${index}-${name}`,
      name,
      type: inferType(room),
      position: (room.position || "center").toLowerCase().trim(),
      has_window: Boolean(room.has_window),
      window_side: parseSide(room.window_side),
      window_facing: room.window_facing || null,
      width_mm,
      length_mm,
      area_sqft: toNumber(room.area_sqft),
      missing_dimensions: width_mm === null || length_mm === null,
    };
  });
}
