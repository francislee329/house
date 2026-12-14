# Fix 嘉匯 Orientations from Centanet

**Date:** 2026-08-31
**Status:** Planning
**Goal:** Update all 嘉匯 (204) floor plan orientations using Centanet listing data as ground truth

## Problem

Current `KNOWN_ORIENTATIONS` in `building_layouts.py` has wrong directions for almost all units. For example:
- 1座 E室: we say SW, Centanet says S
- 1座 F室: we say W, Centanet says S
- 8座 A室: we say SE, Centanet says W

## Approach

**One-time script** that:
1. Scrapes all listings from Centanet for 嘉匯
2. Groups by block/flat, takes most common direction
3. Updates `floor_plans` table `compass_direction` field
4. Updates `KNOWN_ORIENTATIONS` dict in `building_layouts.py`

### Why this approach?
- Fastest: uses existing `scrape_listings()` function
- Accurate: Centanet is the authoritative source
- Minimal code: one script, runs once

## Files to Modify

1. **New:** `scripts/fix_centanet_orientations.py` — one-time update script
2. **Modify:** `agents/building_layouts.py` — update `KNOWN_ORIENTATIONS` with correct values

## Script Logic

```python
# 1. Scrape all listings from Centanet
listings = scrape_listings(204)

# 2. Group by block/flat, get most common direction
from collections import Counter
directions = {}
for l in listings:
    key = (l['block'], l['flat'])
    if key not in directions:
        directions[key] = []
    directions[key].append(l['direction'])

# 3. Update floor_plans table
for (block, flat), dirs in directions.items():
    most_common = Counter(dirs).most_common(1)[0][0]
    # UPDATE floor_plans SET compass_direction = ? WHERE estate_id = 204 AND block = ? AND flat = ?

# 4. Update KNOWN_ORIENTATIONS dict
```

## Expected Outcome

- 16 block/flat units updated with correct Centanet directions
- `KNOWN_ORIENTATIONS` updated for future floor plan analyses
- ~64 block-level floor plans will have correct `compass_direction`

## Limitations

- Only updates units with current listings (16 of 64 block-level units)
- Remaining 48 units keep current (possibly wrong) values
- Future floor plan analyses will use updated `KNOWN_ORIENTATIONS`
