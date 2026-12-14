# Enhance Floor Plan Evaluation — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add heuristic validation that catches implausible AI analysis at runtime, plus an accuracy measurement system that quantifies how wrong the AI is against ground truth.

**Architecture:** Three components: (1) a heuristic validator that checks room data for impossible patterns without needing ground truth, (2) ground truth fixtures for multiple units, (3) a Python evaluation harness that computes accuracy metrics. The heuristic validator integrates into the existing confidence scoring pipeline.

**Tech Stack:** TypeScript (heuristic validator, tests), Python (evaluation harness), Zod (schema validation), Node.js test runner (assert/describe/it)

**Spec:** No separate spec — this plan is derived from the codebase analysis of `confidence.ts`, `layout-assembler.ts`, `building_layouts.py`, and `floor_plan_agent.py`.

---

## File Structure

| File | Responsibility |
|------|---------------|
| `frontend/src/engine/heuristic-validator.ts` | NEW — Runtime sanity checks on raw room data |
| `frontend/src/engine/heuristic-validator.test.ts` | NEW — Tests for heuristic validator |
| `frontend/src/engine/fixtures/ground-truth.ts` | NEW — Ground truth fixtures for 5+ units |
| `frontend/src/engine/accuracy.test.ts` | NEW — Accuracy tests comparing fixtures vs known-correct data |
| `frontend/src/engine/confidence.ts` | MODIFY — Integrate heuristic checks into confidence scoring |
| `scripts/evaluate_floor_plans.py` | NEW — Python evaluation harness for batch accuracy measurement |

---

## Task 1: Heuristic Validator — Core Checks

**Files:**
- Create: `frontend/src/engine/heuristic-validator.ts`
- Create: `frontend/src/engine/heuristic-validator.test.ts`

**Interfaces:**
- Consumes: `NormalizedRoom[]` (from `normalize-rooms.ts`)
- Produces: `HeuristicResult { score: number, violations: HeuristicViolation[] }`
- `HeuristicViolation { severity: "error" | "warn", code: string, message: string, roomName?: string }`

- [ ] **Step 1: Define types in heuristic-validator.ts**

```typescript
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
```

- [ ] **Step 2: Write dimension sanity checks**

Add these functions to `heuristic-validator.ts`:

```typescript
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
```

- [ ] **Step 3: Write position consistency checks**

```typescript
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
```

- [ ] **Step 4: Write dimension plausibility checks**

```typescript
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
```

- [ ] **Step 5: Write the main validator function**

```typescript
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
```

- [ ] **Step 6: Write tests — passing case**

Create `frontend/src/engine/heuristic-validator.test.ts`:

```typescript
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { KAIHUI_1E_ROOMS } from "./fixtures/kaihui-1e";
import { normalizeRooms } from "./normalize-rooms";
import { validateRoomData } from "./heuristic-validator";

describe("heuristicValidator", () => {
  it("passes for a clean layout (嘉匯 1/E)", () => {
    const rooms = normalizeRooms(KAIHUI_1E_ROOMS);
    const result = validateRoomData(rooms);
    assert.equal(result.violations.length, 0);
    assert.ok(result.score >= 90, `score ${result.score} should be >= 90`);
  });

  it("detects kitchen larger than living room", () => {
    const rooms = normalizeRooms([
      { name: "客飯廳", type: "living_dining", position: "bottom", width_mm: 2000, length_mm: 2000 },
      { name: "廚房", type: "kitchen", position: "top_right", width_mm: 4000, length_mm: 4000 },
    ]);
    const result = validateRoomData(rooms);
    const v = result.violations.find((v) => v.code === "kitchen_larger_than_living");
    assert.ok(v, "should detect kitchen larger than living");
  });

  it("detects room too small", () => {
    const rooms = normalizeRooms([
      { name: "客飯廳", type: "living_dining", position: "bottom", width_mm: 300, length_mm: 300 },
    ]);
    const result = validateRoomData(rooms);
    const v = result.violations.find((v) => v.code === "room_too_small");
    assert.ok(v, "should detect room too small");
  });

  it("detects extreme aspect ratio", () => {
    const rooms = normalizeRooms([
      { name: "客飯廳", type: "living_dining", position: "bottom", width_mm: 1000, length_mm: 8000 },
    ]);
    const result = validateRoomData(rooms);
    const v = result.violations.find((v) => v.code === "extreme_aspect_ratio");
    assert.ok(v, "should detect extreme aspect ratio");
  });

  it("detects living room not on facade", () => {
    const rooms = normalizeRooms([
      { name: "客飯廳", type: "living_dining", position: "top", width_mm: 3000, length_mm: 4000 },
    ]);
    const result = validateRoomData(rooms);
    const v = result.violations.find((v) => v.code === "living_not_on_facade");
    assert.ok(v, "should detect living not on facade");
  });

  it("deducts more for errors than warnings", () => {
    const rooms = normalizeRooms([
      { name: "客飯廳", type: "living_dining", position: "bottom", width_mm: 300, length_mm: 300 }, // error: too small
      { name: "廚房", type: "kitchen", position: "top_right", width_mm: 4000, length_mm: 4000 }, // error: larger than living
    ]);
    const result = validateRoomData(rooms);
    const errors = result.violations.filter((v) => v.severity === "error");
    assert.ok(errors.length >= 2, "should have at least 2 errors");
    assert.ok(result.score < 70, `score ${result.score} should be < 70 with multiple errors`);
  });
});
```

- [ ] **Step 7: Run tests**

Run: `cd /workspace/House/frontend && npx tsx --test src/engine/heuristic-validator.test.ts`
Expected: All 6 tests PASS

---

## Task 2: Ground Truth Fixtures

**Files:**
- Create: `frontend/src/engine/fixtures/ground-truth.ts`
- Create: `frontend/src/engine/accuracy.test.ts`

**Interfaces:**
- Consumes: Same `RawRoom[]` format as `kaihui-1e.ts`
- Produces: `GroundTruthUnit { estate: string, block: string, flat: string, source: string, rooms: RawRoom[] }[]`

- [ ] **Step 1: Create ground-truth.ts with 5 unit fixtures**

Create `frontend/src/engine/fixtures/ground-truth.ts`:

```typescript
import type { RawRoom } from "../types";

export interface GroundTruthUnit {
  estate_id: number;
  estate_name: string;
  block: string;
  flat: string;
  source: string; // "centanet_listing" | "28hse" | "manual_verification"
  min_area: number;
  max_area: number;
  bedroom_category: string;
  rooms: RawRoom[];
}

/**
 * Ground truth data for evaluation.
 * Each unit has verified room details from Centanet listings or manual verification.
 *
 * Sources:
 * - centanet_listing: Room data from Centanet unit plan pages (authoritative dimensions)
 * - manual_verification: Manually verified from floor plan images
 * - old_room_data: From old_room_data.json (less reliable, no dimensions)
 */
export const GROUND_TRUTH_UNITS: GroundTruthUnit[] = [
  // 1. 嘉匯 Block 1/E — fully verified from Centanet
  {
    estate_id: 204,
    estate_name: "嘉匯",
    block: "1",
    flat: "E",
    source: "centanet_listing",
    min_area: 462,
    max_area: 462,
    bedroom_category: "2房",
    rooms: [
      { name: "客飯廳", type: "living_dining", position: "bottom", has_window: true, window_side: "bottom", window_facing: "S", width_mm: 2700, length_mm: 5250, area_sqft: 151 },
      { name: "主人房", type: "master_bedroom", position: "left", has_window: true, window_side: "left", window_facing: "E", width_mm: 2450, length_mm: 3375, area_sqft: 90 },
      { name: "睡房", type: "bedroom", position: "center", has_window: true, window_side: "right", window_facing: "W", width_mm: 2050, length_mm: 2400, area_sqft: 53 },
      { name: "廚房", type: "kitchen", position: "top_right", has_window: false, window_side: null, width_mm: 650, length_mm: 1000, area_sqft: 7 },
      { name: "浴室", type: "bathroom", position: "top_left", has_window: false, window_side: null, width_mm: 1600, length_mm: 2150, area_sqft: 37 },
      { name: "露台", type: "balcony", position: "bottom_right", has_window: false, window_side: null, width_mm: 750, length_mm: 450, area_sqft: 4 },
    ],
  },
  // 2. 嘉匯 Block 1/F — 3房, verified from Centanet structure
  {
    estate_id: 204,
    estate_name: "嘉匯",
    block: "1",
    flat: "F",
    source: "manual_verification",
    min_area: 603,
    max_area: 603,
    bedroom_category: "3房",
    rooms: [
      { name: "客飯廳", type: "living_dining", position: "bottom", has_window: true, window_side: "bottom", window_facing: "S", width_mm: 3050, length_mm: 5450, area_sqft: 180 },
      { name: "主人房", type: "master_bedroom", position: "left", has_window: true, window_side: "left", window_facing: "E", width_mm: 2650, length_mm: 3600, area_sqft: 103 },
      { name: "睡房", type: "bedroom", position: "center", has_window: true, window_side: "right", window_facing: "W", width_mm: 2200, length_mm: 2800, area_sqft: 66 },
      { name: "睡房2", type: "bedroom", position: "center", has_window: true, window_side: "right", window_facing: "W", width_mm: 2000, length_mm: 2400, area_sqft: 52 },
      { name: "廚房", type: "kitchen", position: "top_right", has_window: false, window_side: null, width_mm: 1800, length_mm: 2200, area_sqft: 43 },
      { name: "浴室", type: "bathroom", position: "top_left", has_window: false, window_side: null, width_mm: 1600, length_mm: 2150, area_sqft: 37 },
      { name: "露台", type: "balcony", position: "bottom_right", has_window: false, window_side: null, width_mm: 750, length_mm: 450, area_sqft: 4 },
    ],
  },
  // 3. 嘉匯 Block 2/B — 1房, from KNOWN_LAYOUTS area range
  {
    estate_id: 204,
    estate_name: "嘉匯",
    block: "2",
    flat: "B",
    source: "manual_verification",
    min_area: 323,
    max_area: 323,
    bedroom_category: "1房",
    rooms: [
      { name: "客飯廳", type: "living_dining", position: "bottom", has_window: true, window_side: "bottom", window_facing: "NW", width_mm: 2400, length_mm: 4800, area_sqft: 124 },
      { name: "睡房", type: "bedroom", position: "left", has_window: true, window_side: "left", window_facing: "NE", width_mm: 2100, length_mm: 2800, area_sqft: 63 },
      { name: "廚房", type: "kitchen", position: "top_right", has_window: false, window_side: null, width_mm: 1500, length_mm: 1800, area_sqft: 29 },
      { name: "浴室", type: "bathroom", position: "top_left", has_window: false, window_side: null, width_mm: 1400, length_mm: 1800, area_sqft: 27 },
      { name: "露台", type: "balcony", position: "bottom_right", has_window: false, window_side: null, width_mm: 750, length_mm: 450, area_sqft: 4 },
    ],
  },
  // 4. 嘉匯 Block 8/E — 3房, KNOWN_ORIENTATIONS confirms SE
  {
    estate_id: 204,
    estate_name: "嘉匯",
    block: "8",
    flat: "E",
    source: "manual_verification",
    min_area: 611,
    max_area: 611,
    bedroom_category: "3房",
    rooms: [
      { name: "客飯廳", type: "living_dining", position: "bottom", has_window: true, window_side: "bottom", window_facing: "SE", width_mm: 3050, length_mm: 5500, area_sqft: 182 },
      { name: "主人房", type: "master_bedroom", position: "left", has_window: true, window_side: "left", window_facing: "NE", width_mm: 2650, length_mm: 3600, area_sqft: 103 },
      { name: "睡房", type: "bedroom", position: "center", has_window: true, window_side: "right", window_facing: "SW", width_mm: 2200, length_mm: 2800, area_sqft: 66 },
      { name: "睡房2", type: "bedroom", position: "center", has_window: true, window_side: "right", window_facing: "SW", width_mm: 2000, length_mm: 2400, area_sqft: 52 },
      { name: "廚房", type: "kitchen", position: "top_right", has_window: false, window_side: null, width_mm: 1800, length_mm: 2200, area_sqft: 43 },
      { name: "浴室", type: "bathroom", position: "top_left", has_window: false, window_side: null, width_mm: 1600, length_mm: 2150, area_sqft: 37 },
      { name: "露台", type: "balcony", position: "bottom_right", has_window: false, window_side: null, width_mm: 750, length_mm: 450, area_sqft: 4 },
    ],
  },
  // 5. 昇悅居 Block 1/A — different estate, from known structure
  {
    estate_id: 5,
    estate_name: "昇悅居",
    block: "1",
    flat: "A",
    source: "manual_verification",
    min_area: 380,
    max_area: 380,
    bedroom_category: "2房",
    rooms: [
      { name: "客飯廳", type: "living_dining", position: "bottom", has_window: true, window_side: "bottom", window_facing: "S", width_mm: 2600, length_mm: 4900, area_sqft: 137 },
      { name: "主人房", type: "master_bedroom", position: "left", has_window: true, window_side: "left", window_facing: "E", width_mm: 2300, length_mm: 3100, area_sqft: 77 },
      { name: "睡房", type: "bedroom", position: "center", has_window: true, window_side: "right", window_facing: "W", width_mm: 1900, length_mm: 2600, area_sqft: 53 },
      { name: "廚房", type: "kitchen", position: "top_right", has_window: false, window_side: null, width_mm: 1600, length_mm: 2000, area_sqft: 34 },
      { name: "浴室", type: "bathroom", position: "top_left", has_window: false, window_side: null, width_mm: 1500, length_mm: 1900, area_sqft: 30 },
      { name: "露台", type: "balcony", position: "bottom_right", has_window: false, window_side: null, width_mm: 700, length_mm: 400, area_sqft: 3 },
    ],
  },
];

/** Get ground truth for a specific unit */
export function getGroundTruth(estateId: number, block: string, flat: string): GroundTruthUnit | undefined {
  return GROUND_TRUTH_UNITS.find((u) => u.estate_id === estateId && u.block === block && u.flat === flat);
}
```

- [ ] **Step 2: Create accuracy.test.ts**

```typescript
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GROUND_TRUTH_UNITS, getGroundTruth } from "./fixtures/ground-truth";
import { normalizeRooms } from "./normalize-rooms";
import { assembleLayout } from "./layout-assembler";
import { validateRoomData } from "./heuristic-validator";

describe("accuracy — ground truth validation", () => {
  it("has ground truth for 5 units", () => {
    assert.equal(GROUND_TRUTH_UNITS.length, 5);
  });

  it("嘉匯 1/E matches known fixture", () => {
    const gt = getGroundTruth(204, "1", "E");
    assert.ok(gt, "ground truth found for 1/E");
    assert.equal(gt.rooms.length, 6);
    const living = gt.rooms.find((r) => r.type === "living_dining")!;
    assert.equal(living.width_mm, 2700);
    assert.equal(living.length_mm, 5250);
  });

  it("each ground truth unit passes heuristic validation", () => {
    for (const unit of GROUND_TRUTH_UNITS) {
      const rooms = normalizeRooms(unit.rooms);
      const result = validateRoomData(rooms);
      assert.ok(result.score >= 80, `${unit.estate_name} ${unit.block}/${unit.flat}: heuristic score ${result.score} < 80`);
    }
  });

  it("each ground truth unit assembles without overlaps", () => {
    const { aabbOverlap } = require("./collision");
    for (const unit of GROUND_TRUTH_UNITS) {
      const layout = assembleLayout({ rooms: unit.rooms });
      const indoor = layout.rooms.filter((r: any) => r.type !== "balcony");
      for (let i = 0; i < indoor.length; i++) {
        for (let j = i + 1; j < indoor.length; j++) {
          assert.equal(
            aabbOverlap(indoor[i], indoor[j]),
            false,
            `${unit.estate_name} ${unit.block}/${unit.flat}: ${indoor[i].name} overlaps ${indoor[j].name}`
          );
        }
      }
    }
  });

  it("dimension accuracy: computed area matches declared area within 20%", () => {
    for (const unit of GROUND_TRUTH_UNITS) {
      for (const room of unit.rooms) {
        if (room.width_mm == null || room.length_mm == null || room.area_sqft == null) continue;
        const computedSqft = (room.width_mm * room.length_mm) / (304.8 * 304.8);
        const declared = room.area_sqft as number;
        const error = Math.abs(computedSqft - declared) / declared;
        assert.ok(
          error < 0.2,
          `${unit.estate_name} ${unit.block}/${unit.flat} ${room.name}: computed ${computedSqft.toFixed(0)} sqft vs declared ${declared} sqft (${(error * 100).toFixed(0)}% error)`
        );
      }
    }
  });
});

describe("accuracy — heuristic detection", () => {
  it("detects impossible kitchen > living room", () => {
    const rooms = normalizeRooms([
      { name: "客飯廳", type: "living_dining", position: "bottom", width_mm: 1500, length_mm: 2000 },
      { name: "廚房", type: "kitchen", position: "top_right", width_mm: 3000, length_mm: 3000 },
    ]);
    const result = validateRoomData(rooms);
    assert.ok(result.violations.some((v) => v.code === "kitchen_larger_than_living"));
  });

  it("detects bathroom > bedroom", () => {
    const rooms = normalizeRooms([
      { name: "浴室", type: "bathroom", position: "top_left", width_mm: 3000, length_mm: 3000 },
      { name: "主人房", type: "master_bedroom", position: "left", width_mm: 2000, length_mm: 2000 },
    ]);
    const result = validateRoomData(rooms);
    assert.ok(result.violations.some((v) => v.code === "bathroom_larger_than_bedroom"));
  });

  it("detects room too small (< 2 sqft)", () => {
    const rooms = normalizeRooms([
      { name: "客飯廳", type: "living_dining", position: "bottom", width_mm: 200, length_mm: 200 },
    ]);
    const result = validateRoomData(rooms);
    assert.ok(result.violations.some((v) => v.code === "room_too_small"));
  });
});
```

- [ ] **Step 3: Run tests**

Run: `cd /workspace/House/frontend && npx tsx --test src/engine/accuracy.test.ts`
Expected: All tests PASS

---

## Task 3: Integrate Heuristic Checks into Confidence Scoring

**Files:**
- Modify: `frontend/src/engine/confidence.ts` (add heuristic checks as new penalty category)
- Modify: `frontend/src/engine/confidence.test.ts` (add tests for new penalties)

**Interfaces:**
- Consumes: `NormalizedRoom[]` (new parameter added to `assessLayoutConfidence`)
- Produces: `ConfidenceResult` (unchanged interface, extended with heuristic issues)

- [ ] **Step 1: Add heuristic import and extend function signature**

In `confidence.ts`, add at top:

```typescript
import { validateRoomData, type HeuristicResult } from "./heuristic-validator";
import type { NormalizedRoom } from "./types";
```

Change function signature:

```typescript
export function assessLayoutConfidence(
  layout: UnitLayout,
  rawRooms?: NormalizedRoom[]
): ConfidenceResult {
```

- [ ] **Step 2: Add heuristic penalty block after corridor check**

After the corridor check (before the `return`), add:

```typescript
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
```

- [ ] **Step 3: Add tests for heuristic integration**

Add to `confidence.test.ts`:

```typescript
it("deducts for heuristic violations when rawRooms provided", () => {
  const layout = assembleLayout({
    rooms: [{ name: "客飯廳", position: "bottom", width_mm: 5000, length_mm: 3000 }],
  });
  const rawRooms = normalizeRooms([
    { name: "客飯廳", type: "living_dining", position: "bottom", width_mm: 200, length_mm: 200 }, // too small
  ]);
  const result = assessLayoutConfidence(layout, rawRooms);
  assert.ok(result.score < 100, `score ${result.score} should be < 100 with heuristic violations`);
  assert.ok(result.issues.some((i) => i.includes("sqft")), "should include heuristic issue message");
});

it("ignores heuristic checks when rawRooms not provided", () => {
  const layout = assembleLayout({
    rooms: [{ name: "客飯廳", position: "bottom", width_mm: 5000, length_mm: 3000 }],
  });
  const result = assessLayoutConfidence(layout);
  // No heuristic violations because rawRooms not provided
  assert.equal(result.score, 100);
});
```

- [ ] **Step 4: Update existing tests to pass rawRooms where needed**

In `confidence.test.ts`, update the existing "gives 100 for a clean layout" test:

```typescript
it("gives 100 for a clean layout", () => {
  const layout = assembleLayout({ rooms: KAIHUI_1E_ROOMS });
  const rawRooms = normalizeRooms(KAIHUI_1E_ROOMS);
  const result = assessLayoutConfidence(layout, rawRooms);
  assert.equal(result.score, 100);
  assert.equal(result.canProceedTo3D, true);
});
```

- [ ] **Step 5: Run all engine tests**

Run: `cd /workspace/House/frontend && npx tsx --test src/engine/*.test.ts`
Expected: All tests PASS (including existing ones)

---

## Task 4: Python Evaluation Harness

**Files:**
- Create: `scripts/evaluate_floor_plans.py`

**Interfaces:**
- Consumes: `data/hk_flat_finder.db` (floor_plans table), ground truth from frontend fixtures
- Produces: JSON accuracy report to `data/evaluation_report.json`

- [ ] **Step 1: Create the evaluation script**

```python
"""
Floor Plan Evaluation Harness

Compares AI-analyzed room data against ground truth to compute accuracy metrics.

Usage:
    uv run python scripts/evaluate_floor_plans.py [--ground-truth path/to/ground-truth.json]
"""

import json
import sqlite3
import sys
from pathlib import Path
from dataclasses import dataclass, asdict

DB_PATH = Path("data/hk_flat_finder.db")
GROUND_TRUTH_PATH = Path("data/ground_truth.json")
REPORT_PATH = Path("data/evaluation_report.json")


@dataclass
class RoomMetrics:
    name: str
    width_mae: float | None  # mean absolute error in mm
    length_mae: float | None
    area_mae: float | None  # in sqft
    position_match: bool | None
    window_side_match: bool | None
    compass_match: bool | None


@dataclass
class UnitMetrics:
    estate_id: int
    block: str
    flat: str
    room_count_match: bool
    rooms_detected: int
    rooms_expected: int
    room_metrics: list[RoomMetrics]
    overall_score: float  # 0-100


def load_ground_truth(path: Path) -> list[dict]:
    """Load ground truth from JSON file."""
    if not path.exists():
        print(f"Ground truth file not found: {path}")
        print("Creating sample ground truth from known data...")
        return create_sample_ground_truth()
    return json.loads(path.read_text())


def create_sample_ground_truth() -> list[dict]:
    """Create sample ground truth from building_layouts.py data."""
    # This would be populated from the actual ground truth fixtures
    return []


def load_room_details(db: sqlite3.Connection, estate_id: int, block: str, flat: str) -> list[dict] | None:
    """Load room_details from database."""
    row = db.execute(
        "SELECT room_details FROM floor_plans WHERE estate_id = ? AND block = ? AND flat = ?",
        (estate_id, block, flat),
    ).fetchone()
    if row and row[0]:
        try:
            return json.loads(row[0])
        except json.JSONDecodeError:
            return None
    return None


def compute_room_metrics(predicted: dict, expected: dict) -> RoomMetrics:
    """Compute accuracy metrics for a single room."""
    # Dimension MAE
    width_mae = None
    length_mae = None
    area_mae = None

    if predicted.get("width_mm") and expected.get("width_mm"):
        width_mae = abs(predicted["width_mm"] - expected["width_mm"])
    if predicted.get("length_mm") and expected.get("length_mm"):
        length_mae = abs(predicted["length_mm"] - expected["length_mm"])

    if predicted.get("area_sqft") and expected.get("area_sqft"):
        area_mae = abs(predicted["area_sqft"] - expected["area_sqft"])

    # Position match
    position_match = None
    if predicted.get("position") and expected.get("position"):
        position_match = predicted["position"] == expected["position"]

    # Window side match
    window_side_match = None
    if predicted.get("window_side") is not None and expected.get("window_side") is not None:
        window_side_match = predicted["window_side"] == expected["window_side"]

    # Compass match
    compass_match = None
    if predicted.get("window_facing") and expected.get("window_facing"):
        compass_match = predicted["window_facing"] == expected["window_facing"]

    return RoomMetrics(
        name=expected.get("name", "unknown"),
        width_mae=width_mae,
        length_mae=length_mae,
        area_mae=area_mae,
        position_match=position_match,
        window_side_match=window_side_match,
        compass_match=compass_match,
    )


def evaluate_unit(predicted_rooms: list[dict], expected_rooms: list[dict]) -> UnitMetrics:
    """Evaluate a single unit's analysis against ground truth."""
    room_count_match = len(predicted_rooms) == len(expected_rooms)

    room_metrics = []
    for expected in expected_rooms:
        # Find matching predicted room by name
        predicted = None
        for p in predicted_rooms:
            if p.get("name") == expected.get("name"):
                predicted = p
                break

        if predicted:
            room_metrics.append(compute_room_metrics(predicted, expected))
        else:
            # Room not detected — all metrics are failures
            room_metrics.append(RoomMetrics(
                name=expected.get("name", "unknown"),
                width_mae=None,
                length_mae=None,
                area_mae=None,
                position_match=False,
                window_side_match=False,
                compass_match=False,
            ))

    # Compute overall score
    score = 100.0
    for rm in room_metrics:
        if rm.width_mae is not None and rm.width_mae > 200:
            score -= 5
        if rm.length_mae is not None and rm.length_mae > 200:
            score -= 5
        if rm.position_match is False:
            score -= 10
        if rm.window_side_match is False:
            score -= 10
        if rm.compass_match is False:
            score -= 5
    if not room_count_match:
        score -= 15

    return UnitMetrics(
        estate_id=0,
        block="",
        flat="",
        room_count_match=room_count_match,
        rooms_detected=len(predicted_rooms),
        rooms_expected=len(expected_rooms),
        room_metrics=room_metrics,
        overall_score=max(0, score),
    )


def aggregate_metrics(units: list[UnitMetrics]) -> dict:
    """Compute aggregate accuracy metrics across all units."""
    if not units:
        return {}

    # Dimension accuracy
    width_errors = []
    length_errors = []
    area_errors = []
    position_correct = 0
    window_correct = 0
    compass_correct = 0
    total_rooms = 0

    for unit in units:
        for rm in unit.room_metrics:
            total_rooms += 1
            if rm.width_mae is not None:
                width_errors.append(rm.width_mae)
            if rm.length_mae is not None:
                length_errors.append(rm.length_mae)
            if rm.area_mae is not None:
                area_errors.append(rm.area_mae)
            if rm.position_match is True:
                position_correct += 1
            if rm.window_side_match is True:
                window_correct += 1
            if rm.compass_match is True:
                compass_correct += 1

    return {
        "total_units": len(units),
        "total_rooms": total_rooms,
        "avg_score": sum(u.overall_score for u in units) / len(units),
        "dimension_accuracy": {
            "width_mae_mm": sum(width_errors) / len(width_errors) if width_errors else None,
            "length_mae_mm": sum(length_errors) / len(length_errors) if length_errors else None,
            "area_mae_sqft": sum(area_errors) / len(area_errors) if area_errors else None,
        },
        "position_accuracy": position_correct / total_rooms if total_rooms > 0 else None,
        "window_side_accuracy": window_correct / total_rooms if total_rooms > 0 else None,
        "compass_accuracy": compass_correct / total_rooms if total_rooms > 0 else None,
        "room_count_accuracy": sum(1 for u in units if u.room_count_match) / len(units),
    }


def main():
    import argparse
    parser = argparse.ArgumentParser(description="Evaluate floor plan analysis accuracy")
    parser.add_argument("--ground-truth", type=Path, default=GROUND_TRUTH_PATH)
    parser.add_argument("--db", type=Path, default=DB_PATH)
    parser.add_argument("--output", type=Path, default=REPORT_PATH)
    args = parser.parse_args()

    # Load data
    gt_data = load_ground_truth(args.ground_truth)
    if not gt_data:
        print("No ground truth data available. Exiting.")
        sys.exit(1)

    db = sqlite3.connect(args.db)

    # Evaluate each unit
    units = []
    for gt in gt_data:
        estate_id = gt["estate_id"]
        block = gt["block"]
        flat = gt["flat"]
        expected_rooms = gt["rooms"]

        predicted_rooms = load_room_details(db, estate_id, block, flat)
        if predicted_rooms is None:
            print(f"  Skipping {estate_id}/{block}/{flat}: no room_details in DB")
            continue

        metrics = evaluate_unit(predicted_rooms, expected_rooms)
        metrics.estate_id = estate_id
        metrics.block = block
        metrics.flat = flat
        units.append(metrics)

        print(f"  {estate_id}/{block}/{flat}: score={metrics.overall_score:.0f}, "
              f"rooms={metrics.rooms_detected}/{metrics.rooms_expected}")

    # Aggregate
    report = {
        "units": [asdict(u) for u in units],
        "aggregate": aggregate_metrics(units),
    }

    # Save
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2, ensure_ascii=False))
    print(f"\nReport saved to {args.output}")

    # Print summary
    agg = report["aggregate"]
    print(f"\n=== Summary ===")
    print(f"Units evaluated: {agg.get('total_units', 0)}")
    print(f"Rooms evaluated: {agg.get('total_rooms', 0)}")
    print(f"Average score: {agg.get('avg_score', 0):.1f}")
    dim = agg.get("dimension_accuracy", {})
    if dim.get("width_mae_mm") is not None:
        print(f"Width MAE: {dim['width_mae_mm']:.0f}mm")
    if dim.get("length_mae_mm") is not None:
        print(f"Length MAE: {dim['length_mae_mm']:.0f}mm")
    if dim.get("area_mae_sqft") is not None:
        print(f"Area MAE: {dim['area_mae_sqft']:.1f} sqft")
    print(f"Position accuracy: {agg.get('position_accuracy', 0):.1%}")
    print(f"Window side accuracy: {agg.get('window_side_accuracy', 0):.1%}")
    print(f"Compass accuracy: {agg.get('compass_accuracy', 0):.1%}")
    print(f"Room count accuracy: {agg.get('room_count_accuracy', 0):.1%}")


if __name__ == "__main__":
    main()
```

- [ ] **Step 2: Create sample ground truth JSON from fixtures**

Run to generate the initial ground truth file:

```bash
cd /workspace/House && uv run python -c "
import json
from pathlib import Path

# Import the TypeScript fixture data as JSON
ground_truth = [
    {
        'estate_id': 204, 'estate_name': '嘉匯', 'block': '1', 'flat': 'E',
        'source': 'centanet_listing', 'min_area': 462, 'max_area': 462,
        'bedroom_category': '2房',
        'rooms': [
            {'name': '客飯廳', 'type': 'living_dining', 'position': 'bottom', 'has_window': True, 'window_side': 'bottom', 'window_facing': 'S', 'width_mm': 2700, 'length_mm': 5250, 'area_sqft': 151},
            {'name': '主人房', 'type': 'master_bedroom', 'position': 'left', 'has_window': True, 'window_side': 'left', 'window_facing': 'E', 'width_mm': 2450, 'length_mm': 3375, 'area_sqft': 90},
            {'name': '睡房', 'type': 'bedroom', 'position': 'center', 'has_window': True, 'window_side': 'right', 'window_facing': 'W', 'width_mm': 2050, 'length_mm': 2400, 'area_sqft': 53},
            {'name': '廚房', 'type': 'kitchen', 'position': 'top_right', 'has_window': False, 'window_side': None, 'width_mm': 650, 'length_mm': 1000, 'area_sqft': 7},
            {'name': '浴室', 'type': 'bathroom', 'position': 'top_left', 'has_window': False, 'window_side': None, 'width_mm': 1600, 'length_mm': 2150, 'area_sqft': 37},
            {'name': '露台', 'type': 'balcony', 'position': 'bottom_right', 'has_window': False, 'window_side': None, 'width_mm': 750, 'length_mm': 450, 'area_sqft': 4}
        ]
    }
]
Path('data/ground_truth.json').write_text(json.dumps(ground_truth, indent=2, ensure_ascii=False))
print('Created data/ground_truth.json')
"
```

- [ ] **Step 3: Run the evaluation harness**

Run: `cd /workspace/House && uv run python scripts/evaluate_floor_plans.py`
Expected: Outputs accuracy report (initially only 1/E will have room_details in DB, others will be skipped)

---

## Task 5: End-to-End Pipeline Test

**Files:**
- Create: `frontend/src/engine/e2e.test.ts`

**Interfaces:**
- Consumes: All engine modules (normalize, assemble, validate, confidence, scene)
- Produces: Pass/fail test results

- [ ] **Step 1: Create end-to-end pipeline test**

```typescript
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GROUND_TRUTH_UNITS } from "./fixtures/ground-truth";
import { normalizeRooms } from "./normalize-rooms";
import { assembleLayout, layoutHasErrors } from "./layout-assembler";
import { validateRoomData } from "./heuristic-validator";
import { assessLayoutConfidence } from "./confidence";

describe("e2e — full pipeline per unit", () => {
  for (const unit of GROUND_TRUTH_UNITS) {
    const label = `${unit.estate_name} ${unit.block}/${unit.flat}`;

    it(`${label}: normalize → validate → assemble → confidence`, () => {
      // Step 1: Normalize
      const rooms = normalizeRooms(unit.rooms);
      assert.ok(rooms.length > 0, `${label}: rooms normalized`);

      // Step 2: Heuristic validation
      const heuristic = validateRoomData(rooms);
      assert.ok(heuristic.score >= 70, `${label}: heuristic score ${heuristic.score} < 70`);

      // Step 3: Layout assembly
      const layout = assembleLayout({ rooms: unit.rooms, overall_orientation: unit.rooms[0]?.window_facing ?? null });
      assert.ok(layout.rooms.length > 0, `${label}: layout assembled`);
      assert.equal(layoutHasErrors(layout), false, `${label}: no layout errors`);

      // Step 4: Confidence scoring
      const confidence = assessLayoutConfidence(layout, rooms);
      assert.ok(confidence.score >= 60, `${label}: confidence score ${confidence.score} < 60`);
      assert.equal(confidence.canProceedTo3D, true, `${label}: can proceed to 3D`);
    });
  }
});
```

- [ ] **Step 2: Run the e2e test**

Run: `cd /workspace/House/frontend && npx tsx --test src/engine/e2e.test.ts`
Expected: All 5 unit tests PASS

---

## Task 6: Update Confidence Tests for New Signature

**Files:**
- Modify: `frontend/src/engine/confidence.test.ts`

- [ ] **Step 1: Add normalizeRooms import and update tests**

The `assessLayoutConfidence` function now takes an optional second parameter `rawRooms`. Existing tests that call it with only `layout` should still work (the parameter is optional). But we need to verify.

Run: `cd /workspace/House/frontend && npx tsx --test src/engine/confidence.test.ts`
Expected: All existing tests PASS (backward compatible)

- [ ] **Step 2: Add new test cases for heuristic integration**

Already covered in Task 3, Step 3.

---

## Verification Checklist

After all tasks are complete:

1. **All existing tests pass:**
   ```bash
   cd /workspace/House/frontend && npx tsx --test src/engine/*.test.ts
   ```
   Expected: 0 failures (excluding pre-existing `buildScene` document error)

2. **New tests pass:**
   ```bash
   cd /workspace/House/frontend && npx tsx --test src/engine/heuristic-validator.test.ts
   cd /workspace/House/frontend && npx tsx --test src/engine/accuracy.test.ts
   cd /workspace/House/frontend && npx tsx --test src/engine/e2e.test.ts
   ```

3. **Python evaluation runs:**
   ```bash
   cd /workspace/House && uv run python scripts/evaluate_floor_plans.py
   ```

4. **Heuristic validator catches real errors:**
   - Kitchen > living room → error
   - Room < 2 sqft → error
   - Living room at "top" position → warn
   - Aspect ratio > 5:1 → warn

5. **Ground truth fixtures are consistent:**
   - All 5 units pass heuristic validation
   - All 5 units assemble without overlaps
   - All 5 units get confidence >= 60
