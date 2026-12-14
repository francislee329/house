# Floor Plan Evaluation Documentation & Root Cause Analysis

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Document the updated testing/evaluation method so future sessions use it, and analyze the root causes of floor plan accuracy issues across the entire pipeline.

**Architecture:** Three documents: (1) evaluation testing guide, (2) root cause analysis by pipeline stage, (3) updated AGENTS.md with evaluation commands.

**Tech Stack:** Markdown documentation, no code changes

**Spec:** No separate spec — this plan documents the existing implementation from Tasks 1-6 of the evaluation enhancement.

---

## File Structure

| File | Responsibility |
|------|---------------|
| `docs/floorplan-evaluation-guide.md` | NEW — How to run and extend the evaluation system |
| `docs/floorplan-root-cause-analysis.md` | NEW — Root cause analysis of accuracy issues |
| `AGENTS.md` | MODIFY — Add evaluation commands section |

---

## Task 1: Evaluation Testing Guide

**Files:**
- Create: `docs/floorplan-evaluation-guide.md`

- [ ] **Step 1: Create the evaluation guide document**

```markdown
# Floor Plan Evaluation Guide

## Overview

This document describes how to evaluate the accuracy of floor plan analysis in the HK Flat Value Finder project. The evaluation system has two components:

1. **Heuristic Validation** — Runtime sanity checks that catch impossible room data without ground truth
2. **Accuracy Measurement** — Comparison against ground truth fixtures to quantify how wrong the AI is

## Quick Start

### Run all engine tests (including evaluation tests)
```bash
cd frontend && npx tsx --test src/engine/*.test.ts
```

### Run evaluation-specific tests only
```bash
# Heuristic validator tests
cd frontend && npx tsx --test src/engine/heuristic-validator.test.ts

# Accuracy tests (ground truth validation)
cd frontend && npx tsx --test src/engine/accuracy.test.ts

# End-to-end pipeline tests
cd frontend && npx tsx --test src/engine/e2e.test.ts
```

### Run Python evaluation harness
```bash
UV_PROJECT_ENVIRONMENT=.venv-linux uv run python scripts/evaluate_floor_plans.py
```

## Architecture

### Pipeline Overview

```
Website Scraping → AI Vision Analysis → Database → 2D Layout Assembly → Confidence Gate → 3D Scene
```

### Evaluation Points

| Stage | What's Evaluated | Tool | Metric |
|-------|-----------------|------|--------|
| AI Analysis | Room detection, dimensions, positions | `evaluate_floor_plans.py` | MAE, precision, recall |
| Normalization | Type inference, side parsing | `heuristic-validator.test.ts` | Type match rate |
| Layout Assembly | Room placement, no overlaps | `e2e.test.ts` | Overlap count, bounds |
| Confidence Scoring | Heuristic violations, data quality | `confidence.test.ts` | Score, canProceedTo3D |

## Heuristic Validation

The heuristic validator (`frontend/src/engine/heuristic-validator.ts`) checks room data for impossible patterns **without needing ground truth**.

### Checks Performed

| Code | Severity | What It Catches |
|------|----------|----------------|
| `room_too_small` | error | Room < 2 sqft (AI hallucination) |
| `room_too_large` | error | Room > 500 sqft (merged rooms) |
| `extreme_aspect_ratio` | warn | Room ratio > 5:1 (stretched room) |
| `kitchen_larger_than_living` | error | AI swapped room labels |
| `bathroom_larger_than_bedroom` | warn | AI dimension error |
| `balcony_larger_than_living` | error | AI dimension error |
| `living_not_on_facade` | warn | Living room at corridor side |
| `kitchen_on_facade` | warn | Kitchen at exterior (unusual) |
| `bathroom_on_facade` | warn | Bathroom at exterior (unusual) |
| `area_mismatch` | warn | Computed area ≠ declared area (>30%) |

### Integration with Confidence Scoring

Heuristic violations are integrated into `assessLayoutConfidence()` as category 6:
- Each error: -15 points
- Each warning: -5 points
- Score threshold: 80 (below blocks 3D rendering)

### Usage in Code

```typescript
import { normalizeRooms } from "./normalize-rooms";
import { validateRoomData } from "./heuristic-validator";

const rooms = normalizeRooms(rawRoomData);
const result = validateRoomData(rooms);

if (result.score < 80) {
  console.warn("Room data has issues:", result.violations);
}
```

## Ground Truth Fixtures

### Current Coverage

| Estate | Block | Flat | Category | Source |
|--------|-------|------|----------|--------|
| 嘉匯 (204) | 1 | E | 2房 | Centanet listing |
| 嘉匯 (204) | 1 | F | 3房 | Manual verification |
| 嘉匯 (204) | 2 | B | 1房 | Manual verification |
| 嘉匯 (204) | 8 | E | 3房 | Manual verification |
| 昇悅居 (5) | 1 | A | 2房 | Manual verification |

### Adding New Ground Truth

1. Create fixture in `frontend/src/engine/fixtures/ground-truth.ts`:
```typescript
{
  estate_id: 204,
  estate_name: "嘉匯",
  block: "3",
  flat: "C",
  source: "manual_verification",
  min_area: 500,
  max_area: 500,
  bedroom_category: "3房",
  rooms: [
    { name: "客飯廳", type: "living_dining", position: "bottom", has_window: true, window_side: "bottom", window_facing: "NW", width_mm: 2800, length_mm: 5000, area_sqft: 151 },
    // ... more rooms
  ],
}
```

2. Add corresponding entry in `data/ground_truth.json`:
```json
{
  "estate_id": 204,
  "block": "3",
  "flat": "C",
  "rooms": [
    { "name": "客飯廳", "type": "living_dining", "position": "bottom", "window_side": "bottom", "window_facing": "NW", "width_mm": 2800, "length_mm": 5000, "area_sqft": 151 }
  ]
}
```

3. Run tests to verify:
```bash
cd frontend && npx tsx --test src/engine/accuracy.test.ts
```

### Ground Truth Data Format

Each room in ground truth must have:
- `name` (Chinese): Room name as shown on floor plan
- `type` (enum): living_dining, master_bedroom, bedroom, kitchen, bathroom, balcony
- `position` (string): Spatial position (bottom, left, center, top_right, etc.)
- `has_window` (boolean): Whether room has exterior window
- `window_side` (string|null): Which wall has window (bottom, top, left, right, null)
- `window_facing` (string|null): Compass direction (S, NW, etc., null if no window)
- `width_mm` (number): Room width in millimeters
- `length_mm` (number): Room length in millimeters
- `area_sqft` (number): Room area in square feet

## Python Evaluation Harness

### What It Measures

| Metric | Description | Unit |
|--------|-------------|------|
| Width MAE | Mean absolute error of room widths | mm |
| Length MAE | Mean absolute error of room lengths | mm |
| Area MAE | Mean absolute error of room areas | sqft |
| Position accuracy | % of rooms with correct position | % |
| Window side accuracy | % of rooms with correct window side | % |
| Compass accuracy | % of rooms with correct compass direction | % |
| Room count accuracy | % of units with correct room count | % |

### Running the Harness

```bash
# Basic run (reads from data/ground_truth.json)
UV_PROJECT_ENVIRONMENT=.venv-linux uv run python scripts/evaluate_floor_plans.py

# Custom paths
UV_PROJECT_ENVIRONMENT=.venv-linux uv run python scripts/evaluate_floor_plans.py \
  --ground-truth data/ground_truth.json \
  --db data/hk_flat_finder.db \
  --output data/evaluation_report.json
```

### Interpreting Results

The report is saved to `data/evaluation_report.json`:
```json
{
  "units": [...],           // Per-unit results
  "aggregate": {            // Summary metrics
    "total_units": 5,
    "total_rooms": 30,
    "avg_score": 85.0,
    "dimension_accuracy": { "width_mae_mm": 45, "length_mae_mm": 62 },
    "position_accuracy": 0.87,
    "window_side_accuracy": 0.82,
    "compass_accuracy": 0.90,
    "room_count_accuracy": 1.0
  }
}
```

## Known Limitations

1. **Ground truth coverage**: Only 5 units verified (out of 253 floor plans)
2. **28Hse data gap**: Building-level plans never produce room dimensions
3. **AI variance**: Single-model analysis with no ensemble or retry
4. **Image compression**: 600-800px thumbnails lose fine detail
5. **Room name matching**: Evaluation uses exact name match (no fuzzy/alias)

## Extending the System

### Adding New Heuristic Checks

Edit `frontend/src/engine/heuristic-validator.ts`:

```typescript
function checkNewRule(rooms: NormalizedRoom[]): HeuristicViolation[] {
  const v: HeuristicViolation[] = [];
  // Your check logic here
  return v;
}

export function validateRoomData(rooms: NormalizedRoom[]): HeuristicResult {
  // ... existing checks ...
  const newViolations = checkNewRule(rooms);
  violations.push(...newViolations);
  // ...
}
```

### Adding New Metrics

Edit `scripts/evaluate_floor_plans.py`:

```python
@dataclass
class RoomMetrics:
    # ... existing fields ...
    new_metric: float | None = None  # Add new field

def compute_room_metrics(predicted, expected):
    # ... existing code ...
    new_metric = compute_new_metric(predicted, expected)
    return RoomMetrics(..., new_metric=new_metric)
```
```

- [ ] **Step 2: Verify file is correct**

Read the file back and confirm it covers:
- Quick start commands
- Pipeline architecture
- Heuristic validation details
- Ground truth format and extension guide
- Python harness usage
- Known limitations

---

## Task 2: Root Cause Analysis Document

**Files:**
- Create: `docs/floorplan-root-cause-analysis.md`

- [ ] **Step 1: Create the root cause analysis document**

```markdown
# Floor Plan Accuracy — Root Cause Analysis

## Executive Summary

The floor plan analysis pipeline has **8 data corruption/loss points** across 6 stages. The most critical issues are:

1. **28Hse data never produces room dimensions** — MULTI_UNIT_PROMPT returns coarse data (room count string, not structured rooms)
2. **`room_details` column is never populated** — The evaluation harness can't find any data to evaluate
3. **Room name mismatches** — AI returns "客廳" but ground truth says "客飯廳", causing false "not detected"
4. **Position defaults to "center"** — All rooms without position data collapse into middle band

## Pipeline Stage Analysis

### Stage 1: Data Scraping

**Problem:** Two incompatible data sources produce conflicting schemas.

| Source | Data Quality | Room Details | Dimensions | Positions |
|--------|-------------|--------------|------------|-----------|
| Centanet API | High | Structured array | ✓ (mm) | ✓ (bottom/left/etc) |
| 28Hse | Low | String "2房" | ✗ | ✗ |

**Root Cause:**
- `MULTI_UNIT_PROMPT` (28Hse) returns `{"rooms": "2房", "facing": "S"}` — a string, not room objects
- `SINGLE_UNIT_PROMPT` (Centanet) returns full room details with dimensions
- The merge in `run_combined()` wraps the string: `[rooms]` → `["2房"]` — **schema corruption**

**Impact:** 28Hse-sourced data has zero room dimensions. Frontend substitutes 2000mm placeholders.

**Fix Required:**
- Either skip 28Hse for room details (use only for compass/facing)
- Or create a Centanet mapping for every 28Hse unit type

---

**Problem:** Floor plan image quality kills dimension extraction.

**Root Cause:**
- Images compressed to 600-800px thumbnails (JPEG q75-80)
- Fine text (room labels, dimension numbers) becomes illegible
- No diagnostic on image resolution or clarity

**Impact:** AI can't read small numbers, producing missing or hallucinated dimensions.

**Fix Required:**
- Higher resolution for dimension extraction (1200px+)
- Or separate pass for dimension reading at full resolution

---

### Stage 2: AI Analysis

**Problem:** AI model is the single largest source of variance.

**Root Cause:**
- Single model call (MiMo V2.5), temperature 0.1, max_tokens 800
- No retry-on-different-output, no ensemble
- JSON extracted from freeform text via regex (fragile)
- Malformed JSON → entire analysis silently skipped

**Impact:** Unpredictable accuracy. Some units get perfect analysis, others get garbage.

**Fix Required:**
- Structured output enforcement (function calling / JSON mode)
- Retry with different temperature on failure
- Ensemble of 2-3 models with majority vote

---

**Problem:** Position-to-compass conversion assumes rectangular units.

**Root Cause:**
- `convert_positions_to_compass()` uses fixed 8-direction rotation
- Assumes entrance at top, exterior at bottom
- True for Centanet standard layout but NOT for 28Hse building-level plans
- "center" position maps to null → "unknown" compass

**Impact:** Compass directions wrong for L-shaped or non-standard units.

**Fix Required:**
- Per-source orientation mapping
- Handle "center" position explicitly

---

### Stage 3: Database Storage

**Problem:** `room_details` column is never populated.

**Root Cause:**
- `store_floor_plan_result()` only writes to `rooms` column
- `room_details` column exists in schema but is never written
- Evaluation harness reads `room_details` → finds nothing → skips all units

**Impact:** Current evaluation evaluates 0 units from the database (only manually-created fixtures work).

**Fix Required:**
- Update `store_floor_plan_result()` to write `room_details` from Centanet analysis
- Backfill existing records with room_details from analysis reports

---

**Problem:** Block/flat naming is inconsistent between sources.

**Root Cause:**
- Centanet: `block_num = "centanet"`, `flat_label = "2BR_12393"`
- 28Hse: `block_num = "1"`, `flat_label = "E"`
- KNOWN_LAYOUTS uses numeric blocks ("1", "2", "8")
- Centanet records can never be matched to ground truth

**Impact:** ~50% of records are orphaned from ground truth.

**Fix Required:**
- Normalize block/flat naming across sources
- Map Centanet UPG IDs to block/flat labels

---

### Stage 4: Frontend Normalization

**Problem:** Position defaults to "center" when missing.

**Root Cause:**
- `normalize-rooms.ts` line 90: `position: (room.position || "center")`
- 28Hse data never has positions → all rooms go to middle band
- Layout assembler places all rooms side-by-side in one row

**Impact:** 28Hse-sourced layouts are nonsensical (all rooms in one horizontal strip).

**Fix Required:**
- Use room type to infer position when missing (living→bottom, kitchen→top)
- Or skip layout assembly for data without positions

---

**Problem:** Room type inference has gaps.

**Root Cause:**
- `inferType()` uses Chinese character matching
- "平台" (terrace) → not matched → "unknown"
- "工人房" (maid's room) → not matched → "unknown"
- "unknown" type not checked by heuristic validator

**Impact:** Some rooms get wrong type, affecting band classification and heuristic checks.

**Fix Required:**
- Extend type inference with more aliases
- Add "unknown" type handling in heuristic validator

---

### Stage 5: Layout Assembly

**Problem:** 3-band layout is too coarse for complex units.

**Root Cause:**
- `bandOf()` classifies rooms into bottom/mid/top bands
- All rooms in same band are placed side-by-side
- L-shaped units, duplex units, diagonal rooms impossible

**Impact:** Layouts are always rectangular stacks, not accurate floor plans.

**Fix Required:**
- Column-based layout for rooms with left/right positions
- Support for L-shaped arrangements
- Or accept this as a simplification and document it

---

**Problem:** `scaleBandToWidth()` stretches rooms.

**Root Cause:**
- Was removed in earlier fix but the band alignment concept remains
- Rooms in narrower bands don't fill the full width
- Visual representation doesn't match actual room sizes

**Impact:** Misleading visual layout (though dimensions are now correct).

**Fix Required:**
- Already fixed — rooms keep actual dimensions
- Document that band widths may differ

---

### Stage 6: Heuristic Validation

**Problem:** Validator catches only gross errors, not subtle accuracy problems.

**Root Cause:**
- Checks are structural (size, position, aspect ratio)
- No check for: missing rooms, wrong compass, wrong window_side, wrong room count
- No cross-validation against KNOWN_LAYOUTS area ranges

**Impact:** A layout with every room in the wrong position but correct dimensions passes at 100.

**Fix Required:**
- Add room count validation against KNOWN_LAYOUTS
- Add dimension range validation against KNOWN_LAYOUTS
- Add compass validation against KNOWN_ORIENTATIONS

---

### Stage 7: Evaluation Harness

**Problem:** Room matching uses exact name only.

**Root Cause:**
- `evaluate_floor_plans.py` matches `predicted.name == expected.name`
- AI returns "客廳" but ground truth says "客飯廳" → no match → counted as not detected

**Impact:** False negatives in accuracy metrics.

**Fix Required:**
- Fuzzy name matching (contains, alias list)
- Or normalize room names before comparison

---

**Problem:** Window/compass accuracy metrics are misleading.

**Root Cause:**
- Rooms without windows return `null` for window_side_match and compass_match
- Aggregate function counts `null` as neither correct nor incorrect
- With 3 rooms having windows (correct) and 3 without (null): 3/6 = 50%
- Doesn't mean 50% are wrong — means half have no data to evaluate

**Impact:** Reported accuracy numbers don't reflect actual error rate.

**Fix Required:**
- Report window/compass accuracy only for rooms that have windows
- Add separate metric: "window_coverage" (% of rooms with window data)

---

## Data Corruption/Loss Summary

| Stage | What Gets Lost | Impact | Severity |
|-------|---------------|--------|----------|
| Image compression | Fine text (labels, dimensions) | AI can't read room labels | High |
| MULTI_UNIT_PROMPT | Room positions, dimensions, window_side | 28Hse data has no structured rooms | Critical |
| Merge (run_combined) | Room detail schema reduced to string | `["2房"]` replaces structured array | Critical |
| store_floor_plan_result | `room_details` column never written | Evaluation harness finds nothing | Critical |
| rooms column overwrite | `room_windows` replaces full data | Frontend receives minimal data | High |
| normalize-rooms defaults | Position defaults to "center" | All rooms collapse into middle band | High |
| Layout assembly | Positions flattened to 3 bands | Complex units impossible | Medium |
| Heuristic validator | No check for missing rooms/wrong compass | Silent failures pass validation | Medium |

## Recommended Priority Fixes

### Critical (blocks evaluation)
1. Write `room_details` in `store_floor_plan_result()`
2. Fix room name matching in evaluation harness
3. Add more ground truth fixtures (target: 20+ units)

### High (improves accuracy)
4. Higher resolution images for dimension extraction
5. Structured output enforcement for AI model
6. Fuzzy room name matching
7. Room count validation against KNOWN_LAYOUTS

### Medium (improves coverage)
8. Extend type inference with more aliases
9. Position inference from room type when missing
10. Separate window/compass accuracy metrics

### Low (nice to have)
11. Ensemble of multiple AI models
12. L-shaped layout support
13. Cross-source consistency checks
```

- [ ] **Step 2: Verify file is correct**

Read the file back and confirm it covers all 8 pipeline stages with root causes and fixes.

---

## Task 3: Update AGENTS.md

**Files:**
- Modify: `AGENTS.md` — add evaluation commands section

- [ ] **Step 1: Add evaluation section to AGENTS.md**

Add after the existing "Floor Plan Analysis" section:

```markdown
### Floor Plan Evaluation

```bash
# Run all engine tests (including evaluation)
cd frontend && npx tsx --test src/engine/*.test.ts

# Run heuristic validator tests
cd frontend && npx tsx --test src/engine/heuristic-validator.test.ts

# Run accuracy tests (ground truth validation)
cd frontend && npx tsx --test src/engine/accuracy.test.ts

# Run end-to-end pipeline tests
cd frontend && npx tsx --test src/engine/e2e.test.ts

# Run Python evaluation harness
UV_PROJECT_ENVIRONMENT=.venv-linux uv run python scripts/evaluate_floor_plans.py

# View evaluation report
cat data/evaluation_report.json | python -m json.tool
```

#### Evaluation Architecture
- **Heuristic validator** (`heuristic-validator.ts`): Runtime sanity checks (no ground truth needed)
- **Ground truth fixtures** (`fixtures/ground-truth.ts`): 5 verified units across 2 estates
- **Accuracy tests** (`accuracy.test.ts`): Validates fixtures + heuristic detection
- **E2E tests** (`e2e.test.ts`): Full pipeline test per unit
- **Python harness** (`evaluate_floor_plans.py`): Batch accuracy metrics against database
```

- [ ] **Step 2: Verify AGENTS.md is correct**

Read the file and confirm the evaluation section is properly integrated.

---

## Verification Checklist

After all tasks are complete:

1. **Documentation exists:**
   - `docs/floorplan-evaluation-guide.md` — complete evaluation guide
   - `docs/floorplan-root-cause-analysis.md` — root cause analysis
   - `AGENTS.md` — updated with evaluation commands

2. **Documentation is accurate:**
   - All commands work as documented
   - All file paths are correct
   - All metrics are correctly described

3. **Root cause analysis covers all stages:**
   - Stage 1: Data Scraping (2 problems)
   - Stage 2: AI Analysis (3 problems)
   - Stage 3: Database Storage (2 problems)
   - Stage 4: Frontend Normalization (2 problems)
   - Stage 5: Layout Assembly (2 problems)
   - Stage 6: Heuristic Validation (1 problem)
   - Stage 7: Evaluation Harness (2 problems)
