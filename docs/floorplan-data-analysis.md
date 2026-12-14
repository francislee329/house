# Floor Plan Data Analysis

## Executive Summary

Compared all 5 ground truth fixtures against actual Centanet floor plan images.

| Unit | Room Count | Dimensions | Positions | window_side | window_facing | Verdict |
|------|-----------|------------|-----------|-------------|---------------|---------|
| 嘉匯 1/E (2BR) | ✅ MATCH | ✅ MATCH | ✅ MATCH | ❌ 2 WRONG | ❌ 2 WRONG | **PARTIAL** |
| 嘉匯 1/F (claimed 3BR) | ❌ WRONG | ❌ ALL WRONG | ❌ WRONG | ❌ WRONG | ❌ WRONG | **FAIL** |
| 嘉匯 2/B (1BR) | ✅ MATCH | ❌ ALL WRONG | ❌ INVERTED | ❌ ALL WRONG | ❌ ALL WRONG | **FAIL** |
| 嘉匯 8/E (claimed 3BR) | ❌ WRONG | ❌ ALL WRONG | ❌ WRONG | ❌ WRONG | ❌ WRONG | **FAIL** |
| 昇悅居 1/A (2BR) | ⚠️ LIKELY | ⚠️ UNVERIFIABLE | ⚠️ UNVERIFIABLE | ⚠️ UNVERIFIABLE | ⚠️ UNVERIFIABLE | **UNVERIFIED** |

**Only 1 of 5 units is partially correct. 3 are fundamentally wrong. 1 cannot be verified.**

---

## Per-Unit Analysis

### Unit 1: 嘉匯 Block 1/E — 2房 ✅ PARTIAL

**Centanet Image**: `204_2房_12393_centanet.png`
**Fixture Source**: `centanet_listing` (authoritative)
**KNOWN_ORIENTATIONS**: Block 1/E = S

#### What's Correct
- Room count: 6 (correct)
- All dimensions: Match Centanet image exactly
- Room positions: Correct (LIV=bottom, M.B.R.=left, B.R.=center, KIT=top_right, BATH=top_left, BAL=bottom_right)
- Balcony position and size: Correct
- LIV.&DIN. window_side and window_facing: Correct (bottom, S)

#### What's Wrong

| Room | Fixture `window_side` | Fixture `window_facing` | Actual (from floor plan) | Correct `window_side` | Correct `window_facing` |
|------|----------------------|------------------------|--------------------------|----------------------|------------------------|
| 主人房 | `left` | `E` | Window on bottom wall (facade) | `bottom` | `S` |
| 睡房 | `right` | `W` | Window on bottom wall (facade) | `bottom` | `S` |

**Root Cause**: The AI prompt example (line 111-112 of `floor_plan_agent.py`) teaches the AI to use `window_side: "left"` for M.B.R. and `window_side: "right"` for B.R.(1). But on the actual floor plan, all exterior rooms share the same south-facing facade wall.

**Impact**: 2D layout shows windows on left/right walls instead of bottom. 3D scene has window openings on wrong walls. Compass directions wrong (E/W instead of S).

---

### Unit 2: 嘉匯 Block 1/F — claimed 3房 ❌ FAIL

**Centanet Image**: `204_1房_12377_centanet.png` (UPG 12377)
**Fixture Source**: `manual_verification`
**Actual Unit Type**: 1房 (371-372 sqft per `building_layouts.py`)

#### What's Wrong — Everything

The fixture data is for a **completely different unit type**. It has 7 rooms (3 bedrooms) but the actual UPG 12377 is a 1-bedroom unit with 5 rooms.

| Field | Fixture | Actual (UPG 12377) |
|-------|---------|-------------------|
| Bedroom category | 3房 | 1房 |
| Room count | 7 | 5 |
| Min/max area | 603 sqft | 371-372 sqft |
| M.B.R. dimensions | 2650×3600 | 2450×3375 |
| LIV dimensions | 3050×5450 | 2600×6125 |
| B.R. rooms | 2 rooms present | 0 rooms (only M.B.R.) |
| KIT. dimensions | 1800×2200 | 650 (open counter) |

**Root Cause**: Fixture data was likely copied from a different Centanet UPG (possibly 12451 or 12448, which are 3BR units) and incorrectly assigned to Block 1/F.

**Impact**: Entire layout is wrong. All dimensions, positions, and room counts are fabricated.

**Fix**: Replace with correct data from UPG 12377 (1房 unit).

---

### Unit 3: 嘉匯 Block 2/B — 1房 ❌ FAIL

**Centanet Image**: `204_1房_12243_centanet.png` (UPG 12243)
**Fixture Source**: `manual_verification`
**KNOWN_ORIENTATIONS**: Block 2/B = NW

#### What's Wrong — Entrance Inverted

The critical issue is that **this Centanet plan has the entrance at the BOTTOM**, not the top. The AI prompt assumes entrance is always at top. This inverts ALL position calculations.

| Field | Fixture | Actual (from floor plan) |
|-------|---------|--------------------------|
| Entrance position | Assumed top | **Bottom** (door arc at bottom-right) |
| LIV.&DIN. position | bottom | **Left side** (spans top-to-bottom) |
| LIV.&DIN. window_side | bottom | **Left wall** (exterior) |
| LIV.&DIN. dimensions | 2400×4800 | **2600×3150** |
| M.B.R. position | left | **Right side** |
| M.B.R. window_side | left | **Right wall** (exterior) |
| M.B.R. dimensions | 2100×2800 | **2450×3050** |
| BATH dimensions | 1400×1800 | **1600×2150** |
| KIT. position | top_right | **Top-left** (near entrance) |
| KIT. dimensions | 1500×1800 | **650** (open counter) |
| BAL. position | bottom_right | **Top** (exterior wall) |

**Root Cause**: Two compounding issues:
1. Centanet plans can have entrance at bottom (not always top)
2. `convert_positions_to_compass()` assumes entrance is always at top

**Impact**: All positions inverted. All compass directions wrong. All dimensions wrong.

**Fix**: Replace with correct data from the actual floor plan.

---

### Unit 4: 嘉匯 Block 8/E — claimed 3房 ❌ FAIL

**Centanet Image**: `204_1房_12239_centanet.png` (UPG 12239)
**Fixture Source**: `manual_verification`
**Actual Unit Type**: 1房 (348-356 sqft per `building_layouts.py`)

#### What's Wrong — Same Issue as 1/F

The fixture data is for a **completely different unit type**. It has 7 rooms (3 bedrooms) but the actual UPG 12239 is a 1-bedroom unit with 5 rooms.

| Field | Fixture | Actual (UPG 12239) |
|-------|---------|-------------------|
| Bedroom category | 3房 | 1房 |
| Room count | 7 | 5 |
| Min/max area | 611 sqft | 348-356 sqft |
| M.B.R. dimensions | 2650×3600 | 2450×3050 |
| LIV dimensions | 3050×5500 | 2600×~6500 |
| B.R. rooms | 2 rooms present | 0 rooms (only M.B.R.) |

**Root Cause**: Same as 1/F — fixture data copied from a different UPG.

**Fix**: Replace with correct data from UPG 12239 (1房 unit).

---

### Unit 5: 昇悅居 Block 1/A — 2房 ⚠️ UNVERIFIED

**Centanet Images**: `5_2房_582_centanet.png`, `5_2房_562_centanet.png`, `5_2房_598_centanet.png`
**Fixture Source**: `manual_verification`

#### Why It Can't Be Verified

1. **No KNOWN_ORIENTATIONS**: Estate 5 (昇悅居) is not in `building_layouts.py`. The `convert_positions_to_compass()` function returns "unknown" for all rooms.
2. **No dimension labels**: The Centanet images for 昇悅居 do not have dimension numbers, so fixture dimensions cannot be verified.
3. **Multiple image variants**: There are 3 different 2BR images (582, 562, 598). It's unclear which corresponds to Block 1/A.

**Fix Needed**: Add 昇悅居 to `KNOWN_ORIENTATIONS` and `KNOWN_LAYOUTS` in `building_layouts.py`.

---

## Systemic Issues

### Issue 1: AI Prompt Contains Wrong Examples (CRITICAL)

**File**: `agents/floor_plan_agent.py`, lines 110-115

The `SINGLE_UNIT_PROMPT` example shows:
```json
{"name": "主人房", "window_side": "bottom", ...}
{"name": "睡房", "window_side": "bottom", ...}
```

But the fixture data (which was likely produced by this prompt or a predecessor) has:
```json
{"name": "主人房", "window_side": "left", ...}
{"name": "睡房", "window_side": "right", ...}
```

The prompt example uses `window_side: "bottom"` for both, which is actually correct for Block 1/E. But the fixture data has wrong values. This suggests the prompt was updated at some point but the fixtures were not re-generated.

**Fix**: Ensure prompt example matches the actual floor plan. Update fixtures to match.

### Issue 2: Entrance Position Assumption (CRITICAL)

**File**: `agents/floor_plan_agent.py`, line 93

The prompt says: "Find the ENTRANCE DOOR: Look for a door arc (扇形弧線). This is the unit entrance, typically near the corridor side."

But `convert_positions_to_compass()` (line 157-162) hardcodes:
```python
# - entrance at "top" → corridor side (interior)
# - "bottom" → opposite to entrance = main exterior direction (overall_facing)
```

This assumes entrance is always at "top". Block 2/B has entrance at "bottom", which inverts everything.

**Fix**: Make `convert_positions_to_compass()` detect entrance position, or normalize all plans to have entrance at top.

### Issue 3: Wrong Unit Types in Fixtures (CRITICAL)

Two fixtures (1/F and 8/E) claim to be 3房 but are actually 1房 units. The data was likely copied from a different Centanet UPG.

**Fix**: Replace with correct data from the actual UPGs.

### Issue 4: position vs window_side Conflation (HIGH)

The `position` field describes WHERE the room is in the unit (left/center/right). The `window_side` field should describe WHICH WALL of the room has the window. These are independent — a room on the "left" can have its window on the "bottom" wall (facade).

The AI (and possibly the human who created the fixtures) confused these two concepts.

**Fix**: Ensure `window_side` always reflects the actual wall position, not the room's location in the unit.

---

## Proposed Fixes

### Fix 1: Correct AI Prompt Example
- Update `SINGLE_UNIT_PROMPT` to use correct `window_side` values
- Ensure the example matches the actual Block 1/E floor plan

### Fix 2: Correct Ground Truth Fixtures
- **1/E**: Change M.B.R. `window_side` from "left" to "bottom", `window_facing` from "E" to "S"
- **1/E**: Change B.R. `window_side` from "right" to "bottom", `window_facing` from "W" to "S"
- **1/F**: Replace entire fixture with correct 1房 data from UPG 12377
- **2/B**: Replace with correct data from actual floor plan (entrance at bottom)
- **8/E**: Replace entire fixture with correct 1房 data from UPG 12239

### Fix 3: Add 昇悅居 to building_layouts.py
- Add KNOWN_ORIENTATIONS for estate 5
- Add KNOWN_LAYOUTS with room structure

### Fix 4: Fix kaihui-1e.ts Fixture
- Same corrections as ground-truth.ts for 1/E

### Fix 5: Handle Entrance Position Variations
- Update `convert_positions_to_compass()` to handle entrance at bottom
- Or normalize Centanet plans during AI analysis

---

## Data Flow Diagram

```
Centanet Image
    │
    ▼
AI Agent (SINGLE_UNIT_PROMPT)
    │  ← PROMPT HAS WRONG EXAMPLES
    ▼
AI Response (room_details JSON)
    │  ← AI PRODUCES WRONG window_side
    ▼
floor_plans DB (room_details column)
    │
    ▼
Frontend API (GET /api/floor-plans/{id})
    │
    ▼
normalizeRooms() → assembleLayout() → LayoutDebugView (2D)
    │                                       │
    │                                       ▼
    │                              WINDOWS ON WRONG WALLS
    │
    ▼
buildScene() → Viewport3D (3D)
    │
    ▼
WINDOW OPENINGS ON WRONG WALLS
```

Errors enter at the AI prompt stage and propagate through the entire pipeline.
