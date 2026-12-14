import type { NormalizedRoom, RoomType } from "./types";

export interface HeuristicViolation {
  severity: "error" | "warn";
  code: string;
  message: string;
  roomName?: string;
}

export interface HeuristicResult {
  score: number; // 0-100, starts at 100, deductions per violation
  violations: HeuristicViolation[];
}

const MIN_ROOM_SQFT = 2;
const MAX_ROOM_SQFT = 500;
const MAX_ASPECT_RATIO = 5;
const MAX_AREA_MISMATCH_RATIO = 0.3; // 30%

function checkDimensionSanity(rooms: NormalizedRoom[]): HeuristicViolation[] {
  const v: HeuristicViolation[] = [];
  const living = rooms.find((r) => r.type === "living_dining");
  const kitchen = rooms.find((r) => r.type === "kitchen");
  const bathroom = rooms.find((r) => r.type === "bathroom");
  const balcony = rooms.find((r) => r.type === "balcony");

  for (const room of rooms) {
    if (room.missing_dimensions) continue;
    const area = (room.width_mm! * room.length_mm!) / (304.8 * 304.8); // mm² to sqft

    // Room too small
    if (area < MIN_ROOM_SQFT && room.type !== "balcony") {
      v.push({ severity: "error", code: "room_too_small", message: `${room.name} 面積 ${area.toFixed(1)} sqft 低於最小值 ${MIN_ROOM_SQFT}`, roomName: room.name });
    }

    // Room too large
    if (area > MAX_ROOM_SQFT) {
      v.push({ severity: "error", code: "room_too_large", message: `${room.name} 面積 ${area.toFixed(1)} sqft 超過最大值 ${MAX_ROOM_SQFT}`, roomName: room.name });
    }

    // Impossible aspect ratio
    const w = room.width_mm!;
    const h = room.length_mm!;
    const ratio = Math.max(w, h) / Math.min(w, h);
    if (ratio > MAX_ASPECT_RATIO) {
      v.push({ severity: "warn", code: "extreme_aspect_ratio", message: `${room.name} 長寬比 ${ratio.toFixed(1)}:1 超過 ${MAX_ASPECT_RATIO}:1`, roomName: room.name });
    }
  }

  // Kitchen should not be larger than living room
  if (kitchen && living && !kitchen.missing_dimensions && !living.missing_dimensions) {
    const kitchenArea = (kitchen.width_mm! * kitchen.length_mm!) / (304.8 * 304.8);
    const livingArea = (living.width_mm! * living.length_mm!) / (304.8 * 304.8);
    if (kitchenArea > livingArea) {
      v.push({ severity: "error", code: "kitchen_larger_than_living", message: `廚房 (${kitchenArea.toFixed(0)} sqft) 大過客飯廳 (${livingArea.toFixed(0)} sqft)` });
    }
  }

  // Bathroom should not be larger than any bedroom
  const bedrooms = rooms.filter((r) => r.type === "master_bedroom" || r.type === "bedroom");
  if (bathroom && !bathroom.missing_dimensions) {
    const bathArea = (bathroom.width_mm! * bathroom.length_mm!) / (304.8 * 304.8);
    for (const bed of bedrooms) {
      if (bed.missing_dimensions) continue;
      const bedArea = (bed.width_mm! * bed.length_mm!) / (304.8 * 304.8);
      if (bathArea > bedArea) {
        v.push({ severity: "warn", code: "bathroom_larger_than_bedroom", message: `浴室 (${bathArea.toFixed(0)} sqft) 大過 ${bed.name} (${bedArea.toFixed(0)} sqft)` });
      }
    }
  }

  // Balcony should not be larger than living room
  if (balcony && living && !balcony.missing_dimensions && !living.missing_dimensions) {
    const balconyArea = (balcony.width_mm! * balcony.length_mm!) / (304.8 * 304.8);
    const livingArea = (living.width_mm! * living.length_mm!) / (304.8 * 304.8);
    if (balconyArea > livingArea) {
      v.push({ severity: "error", code: "balcony_larger_than_living", message: `露台 (${balconyArea.toFixed(0)} sqft) 大過客飯廳 (${livingArea.toFixed(0)} sqft)` });
    }
  }

  return v;
}

function checkPositionConsistency(rooms: NormalizedRoom[]): HeuristicViolation[] {
  const v: HeuristicViolation[] = [];
  const living = rooms.find((r) => r.type === "living_dining");
  const kitchen = rooms.find((r) => r.type === "kitchen");
  const bathroom = rooms.find((r) => r.type === "bathroom");

  // Living room should typically be on exterior (bottom)
  if (living && living.position && !living.position.includes("bottom")) {
    v.push({ severity: "warn", code: "living_not_on_facade", message: `客飯廳 position="${living.position}" 但通常喺外牆 (bottom)` });
  }

  // Kitchen/bathroom on exterior band is unusual
  if (kitchen && kitchen.position && kitchen.position.includes("bottom")) {
    v.push({ severity: "warn", code: "kitchen_on_facade", message: `廚房 position="${kitchen.position}" 喺外牆，通常喺走廊側` });
  }
  if (bathroom && bathroom.position && bathroom.position.includes("bottom")) {
    v.push({ severity: "warn", code: "bathroom_on_facade", message: `浴室 position="${bathroom.position}" 喺外牆，通常喺走廊側` });
  }

  return v;
}

function checkDimensionPlausibility(rooms: NormalizedRoom[]): HeuristicViolation[] {
  const v: HeuristicViolation[] = [];
  const totalArea = rooms
    .filter((r) => r.type !== "balcony" && !r.missing_dimensions)
    .reduce((sum, r) => sum + (r.width_mm! * r.length_mm!) / (304.8 * 304.8), 0);

  // Check area_sqft consistency
  const declaredArea = rooms
    .filter((r) => r.type !== "balcony" && r.area_sqft != null)
    .reduce((sum, r) => sum + (r.area_sqft as number), 0);

  if (declaredArea > 0 && totalArea > 0) {
    const mismatch = Math.abs(totalArea - declaredArea) / declaredArea;
    if (mismatch > MAX_AREA_MISMATCH_RATIO) {
      v.push({ severity: "warn", code: "area_mismatch", message: `計算總面積 (${totalArea.toFixed(0)} sqft) 同声明面積 (${declaredArea.toFixed(0)} sqft) 差距 ${(mismatch * 100).toFixed(0)}%` });
    }
  }

  return v;
}

export function validateRoomData(rooms: NormalizedRoom[]): HeuristicResult {
  let score = 100;
  const violations: HeuristicViolation[] = [];

  const dimViolations = checkDimensionSanity(rooms);
  const posViolations = checkPositionConsistency(rooms);
  const plausViolations = checkDimensionPlausibility(rooms);

  violations.push(...dimViolations, ...posViolations, ...plausViolations);

  for (const v of violations) {
    score -= v.severity === "error" ? 15 : 5;
  }

  return {
    score: Math.max(0, score),
    violations,
  };
}
