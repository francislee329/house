# 3D Floor Plan Visualization — Implementation Plan (rev 2026-09-01)

## Overview
Build an interactive 3D interior design system from existing `room_details`. **Do not jump to Three.js until a 2D layout assembler is validated.** The original Phase 1 treated each room as an isolated box; that cannot produce a correct unit and is the main source of geometry errors.

**Current status**: Phase 0 implemented (normalize → assemble → diagnose → 2D debug). Furniture / R3F is blocked on layout correctness.

**Tech Stack (later 3D)**: Three.js + @react-three/fiber v9 + @react-three/drei (match fiber major) + Zustand v5  
**Now**: TypeScript layout engine + Next.js debug page, no Three.js

---

## Why the original plan produced errors

| Original design | What actually happens | Fix |
|-----------------|----------------------|-----|
| `buildRoomFromDetails` per room at origin | Rooms stack / float; not a unit | `assembleLayout()` packs bands from `position` |
| CSG "subtract window from BoxGeometry" | Three.js has no built-in CSG; brittle meshes | Wall **segments** + opening polylines |
| Mix of mm (spec) and meters (plan) | Collision / clearance off by 1000× | **mm internally**, convert to meters once at scene build |
| `width_mm` vs `length_mm` undefined axes | 90° rotated living rooms | Facade rule: window on bottom/top → long side along X |
| `DragControls` on `scene.children` | Drags walls and lights | Only furniture object ids; disable orbit while dragging |
| `GET /api/floor-plans/{id}/scene` | Collides with existing `/{estate_id}` | Keep layout on the client; if API added, use `/floor-plans/scene?estate_id=&block=&flat=` |
| Auto-furnish from room type only | No door/window world positions | Furnish in **room-local** coords after layout exists |
| Skip validation | Missing dims silently become 0-size meshes | Diagnostics: `missing_dimensions`, `overlap`, `window_not_on_facade` |
| drei `^9` with fiber `^9` | Version skew | When adding 3D, pin drei to fiber v9 compatible release |

### Data constraints (do not ignore)

`room_details` is **not** a CAD file:

- `position` is qualitative (`top` / `bottom` / `left` / `center` / `top_right`…) relative to the **entrance**, not world XY
- `window_side` is which side of the **room drawing** has a window
- No adjacency graph, no door geometry, no guaranteed axis for width vs length
- Payload may be a **array** or `{ rooms: [...] }` — both exist

A 3D mesh per room without assembly **cannot** be accurate. Debug in 2D first.

---

## Phase 0: Layout assembler + debug (done)

Pipeline:

```
room_details
  → extractRooms / normalizeRooms   (schema, types, numbers)
  → assembleLayout                  (bands in mm, balcony protrusion)
  → diagnostics                     (overlap, missing dims, window vs facade)
  → LayoutDebugView (SVG top-down)
  → (later) toMeters → wall segments → R3F
```

Coordinate system (plan millimetres):

- **+X** = right on the Centanet drawing
- **+Y** = corridor / entrance (`top`)
- **Y = 0** = exterior / living band
- Balcony sits at **negative Y** (protrusion)

Band packing:

1. Split indoor rooms by `position` Y token: `bottom` | `mid` | `top`
2. Sort each band left → center → right
3. Stack bands along +Y
4. Attach `balcony` to living instead of packing it in the living row

Window/door: mark openings on room edges. **Never boolean-subtract volumes.**

### Files

```
frontend/src/engine/
  types.ts
  normalize-rooms.ts
  collision.ts          # AABB + shared edges
  layout-assembler.ts
  fixtures/kaihui-1e.ts
  layout-assembler.test.ts
frontend/src/components/3d/
  LayoutDebugView.tsx
  UnitSelector.tsx
frontend/src/app/3d-design/page.tsx
```

### Debug loop

```bash
cd frontend
npm run test:layout
npx next dev --port 3000 --hostname 0.0.0.0
# open /3d-design — 嘉匯 1/E fixture works without API
```

Golden case: 嘉匯 1座 E室 (`docs/unit-analysis-method.md`). Tests require: 6 rooms, living on exterior band, wet rooms toward corridor, no indoor overlap, living window on bottom edge, entrance on top edge.

---

## Phase 1: Core 3D engine (after Phase 0 is green)

Only start when `npm run test:layout` passes and `/3d-design` shows no overlap errors on a few real units.

### 1.1 Dependencies (pinned versions)

```bash
cd frontend
npm install three@0.172.0 @react-three/fiber@8.17.10 @react-three/drei@9.117.3 zustand@5.0.2
npm install -D @types/three@0.172.0
```

**⚠️ 版本鎖定原因**: R3F v9 + React 19 仍有兼容性問題，v8 + React 19 已穩定。drei 必須用 fiber v8 對應版本。確認 npm list 無 warn 後才繼續。

### 1.1.1 版本兼容性驗證 (Phase 1 前置)

**⚠️ 關鍵步驟**: 安裝後必須執行以下驗證：

```bash
cd frontend
# 1. 檢查依賴樹
npm list three @react-three/fiber @react-three/drei
# 預期: 無 peer dependency warnings

# 2. 檢查 React 版本
npm list react
# 預期: react@19.x.x

# 3. 運行 TypeScript 檢查
npx tsc --noEmit
# 預期: 無類型錯誤

# 4. 運行構建測試
npm run build
# 預期: 成功，無 three.js 相關錯誤
```

若任何步驟失敗，回退到已知穩定版本：
- `@react-three/fiber@8.15.12` + `@react-three/drei@9.88.0` (React 18 兼容)
- 或升級到 `@react-three/fiber@9.0.0` + `@react-three/drei@9.117.3` (若 React 19 穩定)

**記錄**: 將最終確認的版本號寫入 `package.json` 並固定（不用 `^`）。

### 1.2 Scene builder (`src/engine/scene-builder.ts`)

Input: `UnitLayout` (not raw `RoomDetail`).

- Convert mm → m (`/1000`) **once**
- Floor: one plane per room AABB
- Walls: boxes along `WallSegment`, height 2.8m, thickness 0.1m; skip or thin shared edges
- Openings: omit wall segment interval (split the wall into two boxes). No CSG.
- Ceiling optional / toggle

### 1.3 牆體接縫處理

**⚠️ 關鍵步驟**: 牆段生成後必須執行頂點合併，否則轉角處（T型/L型）會出現縫隙或光照洩漏。

```typescript
// src/engine/weld-walls.ts
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function weldWallSegments(segments: THREE.BoxGeometry[]): THREE.BufferGeometry {
  // 1. 合併所有牆段幾何
  const merged = mergeGeometries(segments);
  // 2. 合併重疊頂點 (tolerance: 0.1mm)
  merged.mergeVertices(0.1);
  return merged;
}
```

在 Scene Builder 完成後、R3F 渲染前調用 `weldWallSegments()`。

### 1.4 Viewport

R3F canvas + orbit + grid. Default camera from `layout.bounds`. Keep 2D debug toggle on the same page.

### 1.5 Unit selector

Already loads `room_details` from `GET /api/floor-plans/{estate_id}`.

**Deliverable**: load unit → 2D debug OK → 3D walls/floors/windows match the 2D plan.

---

## Phase 2: Furniture System

Keep catalog dimensions in **mm** in data; convert at instance time.

Do **not** use `DragControls` on the whole scene. Per-item pointer drag on XZ, clamp to parent room AABB using `collision.ts`.

---

## Phase 3: Auto-Furnishing

Rules stay by room type, but `findValidPosition` uses **placed room AABB + openings**:

- Keep window segments clear
- Leave 800mm walkway where a door opening exists
- Collision in mm

---

## Phase 4–5

Unchanged in intent (styles, save/load, export). Camera presets should derive from `layout.bounds`, not hardcoded `[5,5,5]`.

Export must convert the **assembled** group, not leftover helper meshes from debug.

---

## Layout Confidence Scoring

**⚠️ 風險控制**: 佈局置信度評分低於 80 分時，禁止進入 3D 階段並報警。

```typescript
// src/engine/confidence.ts
interface ConfidenceResult {
  score: number;           // 0-100
  issues: string[];        // 具體問題描述
  canProceedTo3D: boolean; // score >= 80
}

function assessLayoutConfidence(layout: UnitLayout): ConfidenceResult {
  let score = 100;
  const issues: string[] = [];

  // 1. 尺寸完整性 (20分)
  const missingDims = layout.rooms.filter(r => !r.width_mm || !r.length_mm);
  if (missingDims.length > 0) {
    score -= missingDims.length * 10;
    issues.push(`${missingDims.length} 個房間缺少尺寸數據`);
  }

  // 2. 無重疊 (30分)
  const overlaps = detectOverlaps(layout.rooms);
  if (overlaps.length > 0) {
    score -= overlaps.length * 15;
    issues.push(`${overlaps.length} 處房間重疊`);
  }

  // 3. 窗戶朝向正確 (20分)
  const windowIssues = validateWindowFacade(layout);
  if (windowIssues.length > 0) {
    score -= windowIssues.length * 10;
    issues.push(`${windowIssues.length} 處窗戶朝向異常`);
  }

  // 4. 位置描述一致性 (20分)
  const positionConflicts = detectPositionConflicts(layout.rooms);
  if (positionConflicts.length > 0) {
    score -= positionConflicts.length * 10;
    issues.push(`${positionConflicts.length} 處位置描述衝突`);
  }

  // 5. 通道寬度 (10分)
  const narrowCorridors = checkCorridorWidth(layout, 800); // 最小 800mm
  if (narrowCorridors > 0) {
    score -= narrowCorridors * 5;
    issues.push(`${narrowCorridors} 處通道過窄 (<800mm)`);
  }

  return {
    score: Math.max(0, score),
    issues,
    canProceedTo3D: score >= 80,
  };
}
```

**使用方式**: Phase 0 完成後、Phase 1 開始前調用。若 `canProceedTo3D === false`，顯示紅色警告並禁止 3D 生成。

---

## Zod Schema Validation

**⚠️ 數據容錯**: 原始 `room_details` 可能缺失字段或格式異常，必須嚴格校驗。

```typescript
// src/engine/schema.ts
import { z } from 'zod';

const RoomDetailSchema = z.object({
  name: z.string().min(1),
  type: z.enum(['living_dining', 'master_bedroom', 'bedroom', 'kitchen', 'bathroom', 'balcony']),
  position: z.string().regex(/^(top|bottom|left|right|center|top_left|top_right|bottom_left|bottom_right)$/),
  has_window: z.boolean(),
  window_side: z.string().nullable().default(null),
  window_facing: z.string().nullable().default(null),
  width_mm: z.number().positive().nullable().default(null),
  length_mm: z.number().positive().nullable().default(null),
  area_sqft: z.number().positive().nullable().default(null),
});

const RoomDetailsSchema = z.union([
  z.array(RoomDetailSchema),
  z.object({ rooms: z.array(RoomDetailSchema) }),
]);
```

在 `normalizeRooms` 階段調用：
```typescript
function normalizeRooms(raw: unknown): RoomDetail[] {
  const result = RoomDetailsSchema.safeParse(raw);
  if (!result.success) {
    console.error('Schema validation failed:', result.error.issues);
    throw new Error(`Invalid room_details: ${result.error.issues.map(i => i.message).join(', ')}`);
  }
  return Array.isArray(result.data) ? result.data : result.data.rooms;
}
```

---

## Wall Seam Verification Demo

**⚠️ Phase 1 前置驗證**: 在開始完整 3D 引擎前，先寫一個小型 Demo 驗證牆段拼接效果。

```
tests/wall-seam-demo.ts
```

**測試內容**:
1. 創建兩個相鄰牆段（L型轉角）
2. 執行 `mergeVertices()`
3. 驗證頂點數量減少（重疊頂點被合併）
4. 驗證法線連續（無光照裂縫）

```typescript
describe('Wall seam welding', () => {
  it('should merge overlapping vertices at L-corner', () => {
    const wall1 = new THREE.BoxGeometry(2, 2.8, 0.1);
    const wall2 = new THREE.BoxGeometry(0.1, 2.8, 2);
    // 定位形成 L 型
    wall1.translate(1, 0, 0);
    wall2.translate(0, 0, 1);

    const welded = weldWallSegments([wall1, wall2]);
    
    // 原始頂點數: 24 (12×2)
    // 合併後應減少
    expect(welded.attributes.position.count).toBeLessThan(24);
  });
});
```

通過後才允許進入 Phase 1。

---

## Improved Collision Detection (NavMesh)

**⚠️ 家具碰撞細化**: 基於可用地面網格而非簡單房間包圍盒。

```typescript
// src/engine/navmesh.ts
interface NavMesh {
  roomAABB: BBox;
  forbiddenZones: BBox[];  // 牆體厚度 + 門洞禁區
  windowClearance: BBox[]; // 窗戶前留空區域
}

function buildNavMesh(room: RoomGeometry): NavMesh {
  const forbiddenZones: BBox[] = [];

  // 1. 牆體禁區 (牆體厚度 100mm)
  for (const wall of room.walls) {
    forbiddenZones.push({
      x: wall.position.x - wall.width / 2 - 50,
      z: wall.position.z - wall.depth / 2 - 50,
      width: wall.width + 100,
      depth: wall.depth + 100,
    });
  }

  // 2. 門洞禁區 (門前 800mm)
  for (const door of room.doors) {
    forbiddenZones.push({
      x: door.position.x - 400,
      z: door.position.z,
      width: 800,
      depth: 800,
    });
  }

  // 3. 窗戶 clearance (窗前 300mm)
  const windowClearance: BBox[] = [];
  for (const window of room.windows) {
    windowClearance.push({
      x: window.position.x - 150,
      z: window.position.z,
      width: window.width + 300,
      depth: 300,
    });
  }

  return { roomAABB: room.aabb, forbiddenZones, windowClearance };
}

function findValidPositionOnNavMesh(
  furniture: FurnitureDef,
  navmesh: NavMesh,
  existing: FurnitureItem[]
): { x: number; z: number } | null {
  // 在 navmesh.roomAABB 內搜索
  // 跳過 forbiddenZones 和 existing 家具
  // 優先靠牆放置
}
```

---

## Test Cases for Conflict Data

**⚠️ 魯棒性測試**: 在 `layout-assembler.test.ts` 中增加衝突數據測試。

```typescript
describe('Layout assembler - conflict data', () => {
  it('should handle two rooms both labeled "bottom"', () => {
    const rooms = [
      { name: '客飯廳', position: 'bottom', width_mm: 5000, length_mm: 3000 },
      { name: '主人房', position: 'bottom', width_mm: 3000, length_mm: 2500 },
    ];
    const layout = assembleLayout(rooms);
    // 應該水平排列，而非重疊
    expect(layout.rooms[0].aabb.x).not.toBe(layout.rooms[1].aabb.x);
  });

  it('should handle missing dimensions gracefully', () => {
    const rooms = [
      { name: '客飯廳', position: 'bottom', width_mm: null, length_mm: null },
    ];
    const layout = assembleLayout(rooms);
    // 應該使用默認尺寸或報告錯誤
    expect(layout.diagnostics.missing_dimensions).toHaveLength(1);
  });

  it('should handle negative dimensions', () => {
    const rooms = [
      { name: '客飯廳', position: 'bottom', width_mm: -1000, length_mm: 3000 },
    ];
    const layout = assembleLayout(rooms);
    expect(layout.diagnostics.invalid_dimensions).toHaveLength(1);
  });
});
```

---

## Testing Strategy

1. **Unit (now)**: normalize, assemble, AABB — `npm run test:layout`
2. **Visual debug (now)**: `/3d-design` fixture + live API units
3. **Later**: scene-builder meters conversion tests; no screenshot tests until 2D is stable

## Success criteria (revised)

- [x] Invalid / wrapped / missing `room_details` does not throw
- [x] 嘉匯 1/E fixture: no indoor overlap, living on exterior, entrance on corridor
- [ ] Load API unit on `/3d-design` and inspect diagnostics before 3D
- [ ] 3D walls match 2D debug (same assembler)
- [ ] Auto-furnish uses layout openings (not isolated boxes)
- [ ] Style / save / export only after geometry is trusted
- [ ] **NEW**: Layout confidence score ≥ 80 before 3D generation
- [ ] **NEW**: Wall seam verification demo passes
- [ ] **NEW**: Conflict data tests pass (overlapping positions, missing dims)

## Out of scope until layout is trusted

- PBR, GLB upload, first-person walkthrough
- Treating AI `position` as metric coordinates
- Boolean mesh subtraction for windows

---

## Next Steps (執行順序)

1. **完善測試用例**: 在 `layout-assembler.test.ts` 中增加衝突數據測試（如兩個房間爭奪同一位置），驗證算法的魯棒性。
2. **實現置信度檢查**: 在 Phase 0 診斷輸出中增加 `layout_confidence_score`，低於 80 分禁止生成 3D。
3. **鎖定依賴**: 立即確認 `@react-three/drei` 與 `@react-three/fiber` v8 完全兼容的具體版本號並更新 `package.json`。
4. **牆體接縫驗證**: 在 Phase 1 開始前，先編寫一個小型 Demo 驗證牆段拼接後的頂點合併效果，確保無視覺縫隙。
5. **NavMesh 實現**: 在 Phase 3 前完成可用地面網格構建，確保家具不穿牆、不擋門。
6. **Zod 校驗集成**: 在 Phase 0 的 `normalizeRooms` 階段加入 Schema 校驗，缺失字段提供默認值或拋出明確錯誤。
