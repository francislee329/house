import type { SymbolDef } from "@/engine/types";

export const SYMBOL_CATEGORIES = [
  { id: "door" as const, label: "門", icon: "🚪" },
  { id: "window" as const, label: "窗", icon: "🪟" },
  { id: "stair" as const, label: "樓梯", icon: "🪜" },
  { id: "pillar" as const, label: "柱", icon: "🏛️" },
];

export const SYMBOLS: SymbolDef[] = [
  // ── Doors ──
  {
    id: "single-door",
    category: "door",
    name: "單門",
    nameEn: "Single Door",
    width_mm: 900,
    height_mm: 100,
    svgPath: "M0,0 L0,900 A900,900 0 0,1 900,0 Z",
    snapToWall: true,
  },
  {
    id: "double-door",
    category: "door",
    name: "雙門",
    nameEn: "Double Door",
    width_mm: 1500,
    height_mm: 100,
    svgPath: "M0,0 L0,750 A750,750 0 0,1 750,0 Z M1500,0 L1500,750 A750,750 0 0,0 750,0 Z",
    snapToWall: true,
  },
  {
    id: "sliding-door",
    category: "door",
    name: "趟門",
    nameEn: "Sliding Door",
    width_mm: 1800,
    height_mm: 80,
    svgPath: "M0,0 L1800,0 L1800,40 L0,40 Z M20,40 L1820,40 L1820,80 L20,80 Z",
    snapToWall: true,
  },
  {
    id: "pocket-door",
    category: "door",
    name: "隱藏門",
    nameEn: "Pocket Door",
    width_mm: 900,
    height_mm: 80,
    svgPath: "M0,0 L900,0 L900,40 L0,40 Z M0,45 L900,45 L900,75 L0,75 Z",
    snapToWall: true,
  },

  // ── Windows ──
  {
    id: "casement-window",
    category: "window",
    name: "平開窗",
    nameEn: "Casement Window",
    width_mm: 1200,
    height_mm: 100,
    svgPath: "M0,10 L1200,10 L1200,90 L0,90 Z M600,10 L600,90",
    snapToWall: true,
  },
  {
    id: "bay-window",
    category: "window",
    name: "飄窗",
    nameEn: "Bay Window",
    width_mm: 1800,
    height_mm: 600,
    svgPath: "M0,0 L400,600 L1400,600 L1800,0 Z",
    snapToWall: true,
  },
  {
    id: "sliding-window",
    category: "window",
    name: "推拉窗",
    nameEn: "Sliding Window",
    width_mm: 1500,
    height_mm: 100,
    svgPath: "M0,10 L1500,10 L1500,50 L0,50 Z M10,50 L1510,50 L1510,90 L10,90 Z",
    snapToWall: true,
  },
  {
    id: "picture-window",
    category: "window",
    name: "固定窗",
    nameEn: "Picture Window",
    width_mm: 1200,
    height_mm: 100,
    svgPath: "M0,10 L1200,10 L1200,90 L0,90 Z",
    snapToWall: true,
  },

  // ── Stairs ──
  {
    id: "straight-stair",
    category: "stair",
    name: "直樓梯",
    nameEn: "Straight Stair",
    width_mm: 900,
    height_mm: 3000,
    svgPath: "M0,0 L900,0 L900,3000 L0,3000 Z M0,300 L900,300 M0,600 L900,600 M0,900 L900,900 M0,1200 L900,1200 M0,1500 L900,1500 M0,1800 L900,1800 M0,2100 L900,2100 M0,2400 L900,2400 M0,2700 L900,2700 M450,2800 L450,200 L420,250 L480,250 Z",
    snapToWall: false,
  },
  {
    id: "l-stair",
    category: "stair",
    name: "L型樓梯",
    nameEn: "L-Shaped Stair",
    width_mm: 1200,
    height_mm: 2400,
    svgPath: "M0,0 L1200,0 L1200,1200 L600,1200 L600,2400 L0,2400 Z M0,300 L600,300 M0,600 L600,600 M0,900 L600,900 M600,1500 L1200,1500 M600,1800 L1200,1800 M600,2100 L1200,2100",
    snapToWall: false,
  },

  // ── Pillars ──
  {
    id: "square-pillar",
    category: "pillar",
    name: "方柱",
    nameEn: "Square Pillar",
    width_mm: 400,
    height_mm: 400,
    svgPath: "M0,0 L400,0 L400,400 L0,400 Z",
    snapToWall: false,
  },
  {
    id: "round-pillar",
    category: "pillar",
    name: "圓柱",
    nameEn: "Round Pillar",
    width_mm: 400,
    height_mm: 400,
    svgPath: "M200,0 A200,200 0 1,1 200,399 A200,200 0 1,1 200,0 Z",
    snapToWall: false,
  },
];

export function getSymbolsByCategory(category: SymbolDef["category"]): SymbolDef[] {
  return SYMBOLS.filter((s) => s.category === category);
}

export function getSymbolById(id: string): SymbolDef | undefined {
  return SYMBOLS.find((s) => s.id === id);
}
