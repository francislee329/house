import { aabbOverlap } from "./collision";
import { validateRoomData } from "./heuristic-validator";
import type { NormalizedRoom, PlacedRoom, UnitLayout } from "./types";

export interface ConfidenceResult {
  score: number;
  issues: string[];
  canProceedTo3D: boolean;
}

const THRESHOLD = 80;
const MIN_CORRIDOR_MM = 800;

export function assessLayoutConfidence(
  layout: UnitLayout,
  rawRooms?: NormalizedRoom[]
): ConfidenceResult {
  let score = 100;
  const issues: string[] = [];

  const { rooms } = layout;

  // 1. Dimension completeness — up to -20 pts
  const missingDims = rooms.filter((r) => r.missing_dimensions);
  if (missingDims.length > 0) {
    score -= missingDims.length * 10;
    issues.push(`${missingDims.length} 個房間缺少尺寸數據 (${missingDims.map((r) => r.name).join(", ")})`);
  }

  // 2. No overlaps — up to -30 pts
  const indoor = rooms.filter((r) => r.type !== "balcony");
  let overlapCount = 0;
  for (let i = 0; i < indoor.length; i++) {
    for (let j = i + 1; j < indoor.length; j++) {
      if (aabbOverlap(indoor[i], indoor[j])) overlapCount++;
    }
  }
  if (overlapCount > 0) {
    score -= overlapCount * 15;
    issues.push(`${overlapCount} 處房間重疊`);
  }

  // 3. Window-facade correctness — up to -20 pts
  if (indoor.length > 0) {
    const facadeY = indoor.reduce((m, r) => Math.min(m, r.y), Infinity);
    const maxX = indoor.reduce((m, r) => Math.max(m, r.x + r.w), 0);
    const maxY = indoor.reduce((m, r) => Math.max(m, r.y + r.h), 0);
    let windowIssues = 0;
    for (const room of indoor) {
      if (room.window_side === "bottom" && room.y > facadeY + 1) {
        windowIssues++;
        issues.push(`${room.name} 窗戶標為 bottom 但唔喺外牆`);
      }
      if (room.window_side === "top" && room.y + room.h < maxY - 1) {
        windowIssues++;
        issues.push(`${room.name} 窗戶標為 top 但唔喺外牆`);
      }
      if (room.window_side === "left" && room.x > 1) {
        windowIssues++;
        issues.push(`${room.name} 窗戶標為 left 但唔喺外牆`);
      }
      if (room.window_side === "right" && room.x + room.w < maxX - 1) {
        windowIssues++;
        issues.push(`${room.name} 窗戶標為 right 但唔喺外牆`);
      }
    }
    score -= windowIssues * 10;
  }

  // 4. Position consistency — up to -20 pts
  const positionConflicts = detectPositionConflicts(indoor);
  if (positionConflicts.length > 0) {
    score -= positionConflicts.length * 10;
    issues.push(...positionConflicts);
  }

  // 5. Corridor / walkway width — up to -10 pts
  const narrowCorridors = checkCorridorWidth(rooms);
  if (narrowCorridors > 0) {
    score -= narrowCorridors * 5;
    issues.push(`${narrowCorridors} 處通道過窄 (<${MIN_CORRIDOR_MM}mm)`);
  }

  // 6. Heuristic room data validation — up to -30 pts
  if (rawRooms && rawRooms.length > 0) {
    const heuristic = validateRoomData(rawRooms);
    if (heuristic.violations.length > 0) {
      const errorCount = heuristic.violations.filter((v) => v.severity === "error").length;
      const warnCount = heuristic.violations.filter((v) => v.severity === "warn").length;
      score -= errorCount * 15 + warnCount * 5;
      for (const v of heuristic.violations) {
        issues.push(v.message);
      }
    }
  }

  return {
    score: Math.max(0, score),
    issues,
    canProceedTo3D: score >= THRESHOLD,
  };
}

function detectPositionConflicts(rooms: PlacedRoom[]): string[] {
  const conflicts: string[] = [];
  const byType = new Map<string, PlacedRoom[]>();
  for (const room of rooms) {
    const key = room.type;
    if (!byType.has(key)) byType.set(key, []);
    byType.get(key)!.push(room);
  }
  for (const [type, group] of byType) {
    if (group.length <= 1) continue;
    const names = group.map((r) => r.name);
    conflicts.push(`${type} 類型有多個房間 (${names.join(", ")})，可能位置衝突`);
  }
  return conflicts;
}

function checkCorridorWidth(rooms: PlacedRoom[]): number {
  let narrowCount = 0;
  const indoor = rooms.filter((r) => r.type !== "balcony");

  // Check gaps between rooms in same band
  for (let i = 0; i < indoor.length; i++) {
    for (let j = i + 1; j < indoor.length; j++) {
      const a = indoor[i];
      const b = indoor[j];

      // Same vertical band (overlapping y ranges)
      const yOverlap = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (yOverlap > 0) {
        // Horizontal gap
        const gap = Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w));
        if (gap > 1 && gap < MIN_CORRIDOR_MM) narrowCount++;
      }

      // Same horizontal band (overlapping x ranges)
      const xOverlap = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      if (xOverlap > 0) {
        // Vertical gap
        const gap = Math.max(0, Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h));
        if (gap > 1 && gap < MIN_CORRIDOR_MM) narrowCount++;
      }
    }
  }

  return narrowCount;
}
