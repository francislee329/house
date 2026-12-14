import type { RoomType } from "@/engine/types";

export interface StylePreset {
  id: string;
  name: string;
  nameEn: string;
  floorColors: Record<RoomType, number>;
  unitFloorColor: number;
  wallColor: number;
  wallInnerColor: number;
  ambientIntensity: number;
  ambientColor: string;
  directionalIntensity: number;
  directionalColor: string;
  hemisphereSky: string;
  hemisphereGround: string;
  hemisphereIntensity: number;
}

export const STYLE_PRESETS: StylePreset[] = [
  {
    id: "modern",
    name: "現代",
    nameEn: "Modern",
    floorColors: {
      living_dining: 0xf5f0e8,
      master_bedroom: 0xe8e0d4,
      bedroom: 0xe0ddd4,
      kitchen: 0xd8d0c4,
      bathroom: 0xc8d0d0,
      balcony: 0xc0c0b8,
      unknown: 0xe0e0e0,
    },
    unitFloorColor: 0xe8e8e8,
    wallColor: 0xe8e8e8,
    wallInnerColor: 0xd0d0d0,
    ambientIntensity: 0.5,
    ambientColor: "#ffffff",
    directionalIntensity: 0.8,
    directionalColor: "#fff8f0",
    hemisphereSky: "#f0f0ff",
    hemisphereGround: "#d0c8b8",
    hemisphereIntensity: 0.3,
  },
  {
    id: "nordic",
    name: "北歐",
    nameEn: "Nordic",
    floorColors: {
      living_dining: 0xf0e8d8,
      master_bedroom: 0xe8dcc8,
      bedroom: 0xe4d8c4,
      kitchen: 0xdcd0bc,
      bathroom: 0xd0d4d0,
      balcony: 0xc8c8c0,
      unknown: 0xe0dcd4,
    },
    unitFloorColor: 0xf0ece4,
    wallColor: 0xf5f0e8,
    wallInnerColor: 0xe0dcd4,
    ambientIntensity: 0.6,
    ambientColor: "#fff8f0",
    directionalIntensity: 0.7,
    directionalColor: "#fffaf0",
    hemisphereSky: "#f8f4ff",
    hemisphereGround: "#e0d8c8",
    hemisphereIntensity: 0.35,
  },
  {
    id: "chinese",
    name: "中式",
    nameEn: "Chinese",
    floorColors: {
      living_dining: 0xc8a882,
      master_bedroom: 0xb89878,
      bedroom: 0xb09070,
      kitchen: 0xa88868,
      bathroom: 0x90a0a0,
      balcony: 0x888880,
      unknown: 0xa8a098,
    },
    unitFloorColor: 0xb0a898,
    wallColor: 0xd4c4a8,
    wallInnerColor: 0xc0b098,
    ambientIntensity: 0.4,
    ambientColor: "#f5e8d8",
    directionalIntensity: 0.9,
    directionalColor: "#fff0d8",
    hemisphereSky: "#f0e8d8",
    hemisphereGround: "#a08868",
    hemisphereIntensity: 0.25,
  },
  {
    id: "industrial",
    name: "工業",
    nameEn: "Industrial",
    floorColors: {
      living_dining: 0xa0a0a0,
      master_bedroom: 0x989898,
      bedroom: 0x909090,
      kitchen: 0x888888,
      bathroom: 0x808888,
      balcony: 0x787878,
      unknown: 0x909090,
    },
    unitFloorColor: 0x909090,
    wallColor: 0xb0b0b0,
    wallInnerColor: 0x989898,
    ambientIntensity: 0.35,
    ambientColor: "#e8e8f0",
    directionalIntensity: 1.0,
    directionalColor: "#f0f0ff",
    hemisphereSky: "#e0e0f0",
    hemisphereGround: "#808080",
    hemisphereIntensity: 0.2,
  },
];

export function getStylePreset(id: string): StylePreset {
  return STYLE_PRESETS.find((p) => p.id === id) ?? STYLE_PRESETS[0];
}
