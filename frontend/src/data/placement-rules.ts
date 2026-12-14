export interface PlacementRule {
  furnitureType: string;
  priority: number;
  position: "center-wall" | "side-wall" | "facing-window" | "opposite-door";
  wallPreference: "opposite-door" | "window-wall" | "any";
  clearance_mm: number;
}

export const PLACEMENT_RULES: Record<string, PlacementRule[]> = {
  master_bedroom: [
    { furnitureType: "bed-queen", priority: 1, position: "center-wall", wallPreference: "opposite-door", clearance_mm: 600 },
    { furnitureType: "wardrobe", priority: 2, position: "side-wall", wallPreference: "any", clearance_mm: 400 },
    { furnitureType: "bedside", priority: 3, position: "side-wall", wallPreference: "any", clearance_mm: 200 },
  ],
  bedroom: [
    { furnitureType: "bed-double", priority: 1, position: "center-wall", wallPreference: "opposite-door", clearance_mm: 600 },
    { furnitureType: "wardrobe", priority: 2, position: "side-wall", wallPreference: "any", clearance_mm: 400 },
  ],
  living_dining: [
    { furnitureType: "sofa-3", priority: 1, position: "facing-window", wallPreference: "window-wall", clearance_mm: 800 },
    { furnitureType: "coffee-table", priority: 2, position: "center-wall", wallPreference: "any", clearance_mm: 400 },
    { furnitureType: "tv-cabinet", priority: 3, position: "opposite-door", wallPreference: "any", clearance_mm: 400 },
  ],
  kitchen: [],
  bathroom: [],
  balcony: [],
  unknown: [],
};
