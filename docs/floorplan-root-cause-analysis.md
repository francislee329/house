# Floor Plan Pipeline Root Cause Analysis

## Executive Summary

The floor plan analysis pipeline has **4 critical issues** that cause data corruption, loss of information, and reduced accuracy:

1. **Compass Direction Miscalculation** — AI output is discarded; hardcoded orientations override AI-detected directions, causing incorrect compass values for units without known orientations
2. **Data Loss in Combined Mode** — 28Hse building-level analysis results are overwritten when Centanet data is merged, losing room-level detail
3. **No Validation of AI Room Detection** — AI can return arbitrary room names that don't match ground truth, with no cross-check against `building_layouts.py`
4. **Incomplete Ground Truth Coverage** — Only 嘉匯 (204) has full `KNOWN_LAYOUTS`; other estates have no validation baseline

## Pipeline Stages & Root Causes

### Stage 1: Image Acquisition

| Issue | Root Cause | Impact |
|-------|-----------|--------|
| Centanet API cookie expiration | No session refresh mechanism between requests | Lost floor plan images for batch runs |
| 28Hse image quality | Building-level plans are low resolution | AI fails to detect individual units |
| Image compression too aggressive | `_compress_image_bytes()` uses 800px max, quality 80 | Fine details (dimensions, labels) lost |

**Root cause**: No retry/refresh logic for Centanet sessions. Compression parameters tuned for speed, not accuracy.

### Stage 2: AI Analysis

| Issue | Root Cause | Impact |
|-------|-----------|--------|
| Room names don't match ground truth | AI uses different labels than `building_layouts.py` | RC-02 check fails even when rooms are correct |
| Dimensions extracted incorrectly | Numbers near walls confused with floor/price data | DM-01 check fails |
| Compass directions from AI are ignored | `convert_positions_to_compass()` is only called when `overall_facing` is provided | CP-01 fails for units without known orientations |

**Root cause**: AI prompt is correct (`SINGLE_UNIT_PROMPT`), but post-processing discards AI compass output in favor of hardcoded values. No fuzzy matching for room names.

### Stage 3: Data Storage

| Issue | Root Cause | Impact |
|-------|-----------|--------|
| `room_details` column not populated | `store_floor_plan_result()` stores `room_windows` as `rooms` | Room-level detail lost |
| Duplicate records not prevented | Upsert logic only checks `estate_id + block + flat` | Centanet vs 28Hse records overwrite each other |
| No audit trail | `analyzed_at` is the only timestamp | Cannot track when data changed or why |

**Root cause**: `store_floor_plan_result()` stores `room_windows` (compass only) as `rooms`, discarding `room_details` (full room data). No `room_details` column write.

### Stage 4: Combined Merge

| Issue | Root Cause | Impact |
|-------|-----------|--------|
| 28Hse results overwritten | Combined mode writes Centanet results to same key | Room types from 28Hse lost |
| Centanet-only records created | Unmatched Centanet types get `block="centanet"` | Fragmented data, unclear provenance |
| Mismatch detection incomplete | Only checks room count, not room types | Silent data corruption |

**Root cause**: `_map_centanet_to_28hse()` matches by room count only, not by area or unit label. No conflict resolution strategy.

### Stage 5: Evaluation

| Issue | Root Cause | Impact |
|-------|-----------|--------|
| Only 1 estate evaluated | Other estates lack `KNOWN_LAYOUTS` | Cannot generalize findings |
| No baseline comparison | No "before vs after" tracking | Cannot measure improvement |
| Score inflated for partial data | Missing ground truth = check skipped, not failed | Overly optimistic scores |

**Root cause**: `evaluate_floorplans.py` was built for 嘉匯 validation only. No mechanism to handle missing ground truth gracefully.

### Stage 6: Reporting

| Issue | Root Cause | Impact |
|-------|-----------|--------|
| JSON report not human-readable | Raw numbers without interpretation | Hard to identify issues |
| No trend tracking | Report is point-in-time only | Cannot see if accuracy is improving |
| No visual diff | No dashboard comparison between runs | Manual comparison required |

**Root cause**: Report generator is minimal. No visualization layer.

### Stage 7: Data Integrity

| Issue | Root Cause | Impact |
|-------|-----------|--------|
| `compass_direction` empty string | Fallback to `""` when orientation unknown | Frontend shows wrong color indicators |
| `rooms` JSON contains mixed formats | Sometimes list of strings, sometimes list of dicts | Frontend parsing errors |
| `room_details` never written | `store_floor_plan_result()` doesn't write this column | Room dimensions permanently lost |

**Root cause**: Inconsistent data contracts between pipeline stages. No schema validation.

## Data Corruption/Loss Summary

| Data Field | Corruption Type | Affected Units | Root Cause |
|------------|----------------|----------------|------------|
| `compass_direction` | Wrong value | Units without KNOWN_ORIENTATIONS | AI output discarded |
| `compass_direction` | Empty string | All units without known orientation | Fallback to `""` instead of `None` |
| `rooms` | Wrong format | All units | Mixed list-of-strings vs list-of-dicts |
| `room_details` | Never populated | All units | Column not written by store function |
| `room_windows` | Overwritten | Combined mode units | Centanet data overwrites 28Hse data |
| `overall_orientation` | Inherited from wrong source | Combined mode units | Priority chain incorrect |

## Priority-Ordered Fix Recommendations

### P0: Fix Compass Direction Calculation

**Problem**: AI-detected compass directions are discarded when `KNOWN_ORIENTATIONS` doesn't have the unit.

**Fix**:
1. Always call `convert_positions_to_compass()` with AI-detected room positions
2. Use `KNOWN_ORIENTATIONS` as override, not replacement
3. Fallback to AI-calculated values when no known orientation exists

```python
# Current (broken):
if known_facing:
    facing = known_facing

# Fixed:
ai_facing = convert_positions_to_compass(ai_result, known_facing)
facing = known_facing or ai_facing  # prefer known, fallback to AI
```

### P0: Fix `room_details` Column Write

**Problem**: `store_floor_plan_result()` stores `room_windows` as `rooms`, never writes `room_details`.

**Fix**:
```python
# Add to store_floor_plan_result():
if "room_details" in analysis:
    existing.room_details = json.dumps(analysis["room_details"])
```

### P1: Add Room Name Fuzzy Matching

**Problem**: AI returns different labels than ground truth (e.g., "客廳" vs "客飯廳").

**Fix**:
```python
ROOM_NAME_ALIASES = {
    "客廳": "客飯廳",
    "飯廳": "客飯廳",
    "主人睡房": "主人房",
    "睡房": "睡房",
    "廚房": "廚房",
}

def normalize_room_name(name: str) -> str:
    return ROOM_NAME_ALIASES.get(name, name)
```

### P1: Fix Combined Mode Merge Logic

**Problem**: 28Hse results overwritten by Centanet data without conflict resolution.

**Fix**:
1. Keep 28Hse as primary source for room types
2. Use Centanet only for metadata (area, balcony)
3. Never overwrite 28Hse data with Centanet data

```python
# Current (broken):
rooms = ground_truth_type or hse_data.get("rooms", "未知")

# Fixed:
rooms = ground_truth_type  # always prefer known layout
# Only use hse_data as fallback if ground_truth_type is empty
if not rooms or rooms == "未知":
    rooms = hse_data.get("rooms", "未知")
```

### P1: Add Data Validation on Write

**Problem**: No validation before writing to database.

**Fix**:
```python
def validate_before_write(analysis: dict) -> list[str]:
    warnings = []
    if not analysis.get("compass_direction"):
        warnings.append("Missing compass_direction")
    if not analysis.get("rooms"):
        warnings.append("Missing rooms")
    if analysis.get("compass_direction") == "":
        warnings.append("Empty compass_direction — should be None or direction")
    return warnings
```

### P2: Add Ground Truth for Other Estates

**Problem**: Only 嘉匯 has `KNOWN_LAYOUTS`.

**Fix**:
1. Scrape building layouts from 28Hse for all 20 estates
2. Verify orientations from Centanet listings
3. Add to `building_layouts.py` iteratively

### P2: Fix Empty String vs None

**Problem**: `compass_direction` uses `""` instead of `None` for unknown.

**Fix**:
```python
# In store_floor_plan_result():
facing = analysis.get("compass_direction") or None  # convert "" to None
```

### P2: Add Evaluation Baseline Tracking

**Problem**: No way to measure improvement over time.

**Fix**:
1. Store evaluation results with timestamps
2. Add `--baseline` flag to compare against previous run
3. Track score deltas per unit

## Implementation Priority

| Priority | Fix | Effort | Impact |
|----------|-----|--------|--------|
| P0 | Fix compass direction calculation | 1h | High — fixes most CP-01 failures |
| P0 | Fix `room_details` column write | 30m | High — restores lost room data |
| P1 | Add room name fuzzy matching | 1h | Medium — improves RC-02 pass rate |
| P1 | Fix combined mode merge logic | 2h | High — prevents data overwrites |
| P1 | Add data validation on write | 1h | Medium — prevents silent corruption |
| P2 | Add ground truth for other estates | 4h | High — enables multi-estate eval |
| P2 | Fix empty string vs None | 30m | Low — frontend handles both |
| P2 | Add baseline tracking | 2h | Medium — enables improvement tracking |

## Testing Strategy

After implementing P0 fixes:

```bash
# 1. Re-run analysis for 嘉匯
uv run python agents/floor_plan_agent.py --source centanet --force 204

# 2. Run evaluation
uv run python scripts/evaluate_floorplans.py --estate 204 --output data/evaluation_report_v2.json

# 3. Compare results
uv run python -c "
import json
old = json.load(open('data/evaluation_report.json'))
new = json.load(open('data/evaluation_report_v2.json'))
print(f'Old avg score: {old[\"aggregate\"][\"avg_score\"]:.1f}')
print(f'New avg score: {new[\"aggregate\"][\"avg_score\"]:.1f}')
print(f'Compass accuracy: {old[\"aggregate\"][\"compass_accuracy\"]:.2f} -> {new[\"aggregate\"][\"compass_accuracy\"]:.2f}')
"
```

Expected improvements:
- Compass accuracy: 50% → 90%+ (units with known orientation)
- Room details populated: 0% → 100%
- Combined mode data loss: 100% → 0%
