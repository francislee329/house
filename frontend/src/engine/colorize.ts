import type { RoomType } from "./types";

const COLORIZE_PALETTE: Record<RoomType, { fill: string; stroke: string }> = {
  living_dining: { fill: "#E8D5B7", stroke: "#C4A882" },
  master_bedroom: { fill: "#B8D4E3", stroke: "#8AAFC4" },
  bedroom: { fill: "#C8E6C9", stroke: "#98C49A" },
  kitchen: { fill: "#D4C4A8", stroke: "#B0A088" },
  bathroom: { fill: "#A8D4D4", stroke: "#80B0B0" },
  balcony: { fill: "#E0E0D8", stroke: "#B8B8B0" },
  unknown: { fill: "#E8E8E8", stroke: "#C0C0C0" },
};

export interface ColorizedRoom {
  id: string;
  type: RoomType;
  fill: string;
  stroke: string;
}

export function getColorizedRooms(
  rooms: { id: string; type: RoomType }[]
): ColorizedRoom[] {
  return rooms.map((room) => ({
    id: room.id,
    type: room.type,
    fill: COLORIZE_PALETTE[room.type]?.fill ?? COLORIZE_PALETTE.unknown.fill,
    stroke: COLORIZE_PALETTE[room.type]?.stroke ?? COLORIZE_PALETTE.unknown.stroke,
  }));
}

export { COLORIZE_PALETTE };
