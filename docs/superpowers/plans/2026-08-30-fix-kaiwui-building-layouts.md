# Fix 嘉匯 Building Layouts — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Correct the unit sizes and room types for all 8 blocks of 嘉匯 (estate 204) using transaction data as ground truth, then update the floor plan database to match.

**Architecture:** Use SQL queries against the transactions table to derive correct per-block/per-unit average area and dominant room count. Update `building_layouts.py` with corrected data. Re-assign floor plan images to correct units. Rebuild frontend.

**Tech Stack:** Python 3.11, SQLite, SQLAlchemy, Next.js 14

---

## Task 1: Generate Corrected Unit Data from Transactions

**Files:**
- Run: inline Python script (no file changes)

**Interfaces:**
- Reads from: `transactions` table (estate_id=204)
- Produces: printed report of correct unit_sizes_sqft per block

- [ ] **Step 1: Query transaction data per block/flat**

```bash
cd /workspace/House && UV_PROJECT_ENVIRONMENT=/workspace/House/.venv-linux uv run python -c "
from src.database.db import SessionLocal
from src.database.models import Transaction

db = SessionLocal()

results = {}
for block in ['1','2','3','5','6','7','8','9']:
    txns = db.query(Transaction).filter(Transaction.estate_id == 204, Transaction.block == block).all()
    flats = {}
    for t in txns:
        key = t.flat
        if key not in flats:
            flats[key] = {'areas': [], 'rooms': []}
        if t.area_sqft:
            flats[key]['areas'].append(t.area_sqft)
        if t.rooms:
            flats[key]['rooms'].append(t.rooms)

    print(f'Block {block}:')
    for flat in sorted(flats.keys()):
        d = flats[flat]
        avg_area = sum(d['areas']) / len(d['areas']) if d['areas'] else 0
        room_counts = {}
        for r in d['rooms']:
            room_counts[r] = room_counts.get(r, 0) + 1
        dominant = max(room_counts, key=room_counts.get) if room_counts else 'unknown'
        print(f'  {flat}: avg={avg_area:.0f}sqft, rooms={dominant}, count={len(d[\"areas\"])}')

db.close()
"
```

- [ ] **Step 2: Review output and note corrections**

For each block/flat, record: correct min_area, max_area (from min/max transactions), correct room type.

- [ ] **Step 3: Commit findings**

No code changes yet — just data gathering.

---

## Task 2: Update `building_layouts.py` with Corrected Data

**Files:**
- Modify: `agents/building_layouts.py` (KNOWN_LAYOUTS dict, lines ~13-193)

**Interfaces:**
- Consumes: corrected unit data from Task 1
- Produces: updated KNOWN_LAYOUTS with accurate unit_sizes_sqft per block

- [ ] **Step 1: Read current building_layouts.py**

Read `agents/building_layouts.py` to understand the structure.

- [ ] **Step 2: Replace block 1 unit_sizes_sqft**

Based on transactions:
- A: min=507, max=507, type=2房
- B: min=502, max=503, type=2房
- C: min=638, max=679, type=3房
- D: min=515, max=515, type=2房
- E: min=430, max=453, type=2房
- F: min=372, max=372, type=1房
- G: min=372, max=372, type=1房
- H: min=1078, max=2193, type=4房(特色)

- [ ] **Step 3: Replace block 2 unit_sizes_sqft**

- A: min=509, max=509, type=2房
- B: min=357, max=357, type=1房
- C: min=455, max=455, type=2房
- D: min=486, max=486, type=2房
- E: min=490, max=490, type=2房
- F: min=498, max=498, type=2房
- G: (no data, keep existing or mark unknown)
- H: (no data, keep existing)

- [ ] **Step 4: Replace block 3 unit_sizes_sqft**

- A: min=472, max=472, type=2房
- B: min=337, max=337, type=1房
- C: min=356, max=356, type=1房
- D: min=708, max=708, type=3房
- E: (no data)
- F: min=356, max=356, type=1房
- G: min=358, max=358, type=unknown
- H: (no data)

- [ ] **Step 5: Replace block 5 unit_sizes_sqft**

- A: min=715, max=715, type=3房
- B: min=358, max=358, type=unknown
- C: min=468, max=468, type=unknown
- D: min=477, max=477, type=unknown
- E: min=358, max=358, type=unknown
- F: min=726, max=726, type=3房
- G: (no data)
- H: (no data)

- [ ] **Step 6: Replace block 6 unit_sizes_sqft**

- A: (no data)
- B: min=348, max=348, type=1房
- C: (no data)
- D: min=707, max=707, type=3房
- E: (no data)
- F: (no data)
- G: (no data)
- H: min=475, max=475, type=2房

- [ ] **Step 7: Replace block 7 unit_sizes_sqft**

- A: min=726, max=726, type=3房
- B: (no data)
- C: min=468, max=468, type=2房
- D: min=477, max=477, type=2房
- E: (no data)
- F: min=726, max=726, type=3房
- G: (no data)
- H: (no data)

- [ ] **Step 8: Replace block 8 unit_sizes_sqft**

- A: min=372, max=372, type=1房
- B: min=449, max=449, type=2房
- C: min=500, max=500, type=2房
- D: min=797, max=797, type=3房
- E: min=348, max=348, type=1房
- F: min=793, max=793, type=3房
- G: (no data)
- H: (no data)

- [ ] **Step 9: Replace block 9 unit_sizes_sqft**

- A: min=964, max=964, type=unknown
- B: min=446, max=446, type=2房
- C: min=377, max=377, type=1房
- D: min=348, max=348, type=1房
- E: min=632, max=632, type=3房
- F: min=605, max=605, type=3房
- G: (no data)
- H: (no data)

- [ ] **Step 10: Update notes per block**

Add notes reflecting actual layout observations (e.g., "1座: A/B=2房, C=3房, D/E=2房, F/G=1房").

- [ ] **Step 11: Verify syntax**

```bash
cd /workspace/House && UV_PROJECT_ENVIRONMENT=/workspace/House/.venv-linux uv run python -m py_compile agents/building_layouts.py
```

- [ ] **Step 12: Commit**

```bash
git add agents/building_layouts.py
git commit -m "fix: correct 嘉匯 building layouts using transaction data"
```

---

## Task 3: Re-assign Floor Plan Images to Correct Units

**Files:**
- Run: inline Python script (no file changes)

**Interfaces:**
- Reads from: `floor_plans` table + centanet_analysis images
- Produces: updated floor_plans records with correct block/flat assignments

- [ ] **Step 1: Identify mismatched floor plans**

Query the floor_plans table and compare with corrected data. For each centanet floor plan type (e.g., "1房_12239"), determine which physical unit it should map to based on area.

```bash
cd /workspace/House && UV_PROJECT_ENVIRONMENT=/workspace/House/.venv-linux uv run python -c "
from src.database.db import SessionLocal
from src.database.models import FloorPlan
import json

db = SessionLocal()
fps = db.query(FloorPlan).filter(FloorPlan.estate_id == 204).all()

# Group centanet types by area range
ct_types = {}
for fp in fps:
    if fp.block == 'centanet':
        rooms = json.loads(fp.rooms) if fp.rooms else []
        ct_types[fp.flat] = {
            'min_area': fp.min_area,
            'max_area': fp.max_area,
            'bedroom_category': fp.bedroom_category,
            'rooms': rooms,
        }

print('Centanet types:')
for k, v in sorted(ct_types.items()):
    print(f'  {k}: {v}')

# Now check 28hse floor plans
print()
print('28Hse floor plans:')
for fp in fps:
    if fp.block != 'centanet':
        rooms = json.loads(fp.rooms) if fp.rooms else []
        print(f'  {fp.block}/{fp.flat}: rooms={fp.rooms}, cat={fp.bedroom_category}, matched={fp.matched_centanet_type}')

db.close()
"
```

- [ ] **Step 2: Determine correct mapping**

For each 28Hse floor plan unit, find which centanet type matches based on area overlap and room count.

- [ ] **Step 3: Update floor_plans records**

For each misassigned floor plan, update the matched_centanet_type to the correct centanet type.

- [ ] **Step 4: Verify no duplicates or orphans**

Ensure every 28Hse unit has a matched centanet type, and no centanet type is assigned to multiple physical units incorrectly.

- [ ] **Step 5: Commit**

No code changes — just DB updates.

---

## Task 4: Rebuild Frontend and Verify

**Files:**
- No file changes (rebuild existing frontend)

**Interfaces:**
- Consumes: corrected API data from Task 2+3

- [ ] **Step 1: Rebuild frontend**

```bash
cd /workspace/House/frontend && rm -rf .next && HOME=/tmp NEXT_TELEMETRY_DISABLED=1 npx next build
```

- [ ] **Step 2: Verify API returns correct data**

```bash
curl -s "http://localhost:8000/api/floor-plans/204" | python3 -c "
import json, sys
data = json.load(sys.stdin)
fps = data.get('floor_plans', [])
for fp in fps:
    if fp.get('block') != 'centanet':
        print(f\"{fp['block']}/{fp['flat']}: cat={fp.get('bedroom_category')}, matched={fp.get('matched_centanet_type')}\")
"
```

- [ ] **Step 3: Verify in browser**

Check `/estate/204` — unit grid should show correct bedroom categories per unit.

- [ ] **Step 4: Commit**

No code changes — just verification.

---

## Known Data Gaps

Some units have no transaction data:
- Block 1: H (特色單位)
- Block 2: G, H
- Block 3: E, H
- Block 5: G, H
- Block 6: A, C, E, F, G
- Block 7: B, E, G, H
- Block 8: G, H
- Block 9: G, H

For units with no transaction data, keep existing values or mark as "unknown". Future scraping will fill gaps.
