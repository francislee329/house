export interface FurnitureDef {
  id: string;
  name: string;
  name_zh: string;
  category: "bed" | "sofa" | "table" | "chair" | "wardrobe" | "light";
  width: number; // mm
  depth: number; // mm
  height: number; // mm
  color: string;
}

export const FURNITURE_CATALOG: FurnitureDef[] = [
  // Beds
  { id: "bed-single", name: "Single Bed", name_zh: "單人床", category: "bed", width: 900, depth: 1900, height: 450, color: "#8B4513" },
  { id: "bed-double", name: "Double Bed", name_zh: "雙人床", category: "bed", width: 1350, depth: 1900, height: 450, color: "#8B4513" },
  { id: "bed-queen", name: "Queen Bed", name_zh: "雙人床 (Queen)", category: "bed", width: 1500, depth: 2000, height: 450, color: "#8B4513" },

  // Sofas
  { id: "sofa-2", name: "2-Seater Sofa", name_zh: "雙人梳化", category: "sofa", width: 1500, depth: 800, height: 750, color: "#4A90A4" },
  { id: "sofa-3", name: "3-Seater Sofa", name_zh: "三人梳化", category: "sofa", width: 2100, depth: 800, height: 750, color: "#4A90A4" },

  // Tables
  { id: "coffee-table", name: "Coffee Table", name_zh: "咖啡枱", category: "table", width: 1000, depth: 500, height: 400, color: "#DEB887" },
  { id: "dining-4", name: "Dining Table (4)", name_zh: "飯枱 (4人)", category: "table", width: 1200, depth: 800, height: 750, color: "#DEB887" },
  { id: "dining-6", name: "Dining Table (6)", name_zh: "飯枱 (6人)", category: "table", width: 1800, depth: 900, height: 750, color: "#DEB887" },
  { id: "desk", name: "Office Desk", name_zh: "辦公桌", category: "table", width: 1200, depth: 600, height: 750, color: "#A0522D" },
  { id: "bedside", name: "Bedside Table", name_zh: "床頭櫃", category: "table", width: 400, depth: 400, height: 500, color: "#A0522D" },

  // Chairs
  { id: "chair-office", name: "Office Chair", name_zh: "辦公椅", category: "chair", width: 600, depth: 600, height: 900, color: "#2F4F4F" },
  { id: "dining-chair", name: "Dining Chair", name_zh: "餐椅", category: "chair", width: 450, depth: 450, height: 900, color: "#8B4513" },

  // Wardrobes
  { id: "wardrobe", name: "Wardrobe", name_zh: "衣櫃", category: "wardrobe", width: 1800, depth: 600, height: 2000, color: "#8B4513" },
  { id: "tv-cabinet", name: "TV Cabinet", name_zh: "電視櫃", category: "wardrobe", width: 1600, depth: 400, height: 500, color: "#696969" },
  { id: "bookshelf", name: "Bookshelf", name_zh: "書架", category: "wardrobe", width: 800, depth: 300, height: 1800, color: "#8B4513" },

  // Lights
  { id: "lamp-floor", name: "Floor Lamp", name_zh: "落地燈", category: "light", width: 300, depth: 300, height: 1500, color: "#FFD700" },
  { id: "lamp-table", name: "Table Lamp", name_zh: "枱燈", category: "light", width: 200, depth: 200, height: 400, color: "#FFD700" },
];

export function getFurnitureById(id: string): FurnitureDef | undefined {
  return FURNITURE_CATALOG.find((f) => f.id === id);
}

export function getFurnitureByCategory(category: FurnitureDef["category"]): FurnitureDef[] {
  return FURNITURE_CATALOG.filter((f) => f.category === category);
}
