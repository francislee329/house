# Kai Tak Estates Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add 7 Kai Tak MTR-proximate estates + a group entry to enable comparison within the Kai Tak area.

**Architecture:** Follow existing pattern from四小龍 (Four Little Dragons): individual estate entries in metadata + a group entry with `is_group: true` and `member_estates` list. Update scraper to include 28Hse IDs for transaction scraping.

**Tech Stack:** Python, SQLite, Next.js, 28Hse scraper

**Spec:** N/A (bounded task, no spec needed)

## Global Constraints
- Follow existing patterns from四小龍 group (IDs 100-108)
- All Kai Tak estates use school_net "34" (九龍城區)
- 28Hse scraper needs slug mapping for URL construction
- Group ID should be 200 (to separate from四小龍's 100)

---

## Task 1: Add estate metadata to `data/estates_metadata.json`

**Files:**
- Modify: `data/estates_metadata.json`

**Steps:**

- [ ] **Step 1: Add 7 individual Kai Tak estate entries**

Append after the existing estate entries (before the closing `]`):

```json
,
  {
    "id": 201,
    "name": "OASIS KAI TAK",
    "name_en": "OASIS KAI TAK",
    "district": "Kai Tak",
    "region": "Kowloon",
    "nearest_mtr": "Kai Tak",
    "mtr_walk_minutes": 3,
    "total_units": 648,
    "building_age_years": 7,
    "developer": "Wheelock",
    "school_net": "34",
    "avg_price_per_sqft": 21617,
    "facilities": ["swimming_pool", "gym", "garden"],
    "unit_layouts": ["開放式", "1房", "2房", "3房"],
    "phases": 2,
    "rent_per_sqft": 55,
    "lat": 22.3280,
    "lng": 114.2030,
    "pros": ["啟德站3分鐘", "會所設施齊全", "校網34", "樓齡7年新淨"],
    "cons": ["部分單位望樓景", "屋苑規模較細", "附近仍在發展中"],
    "user_complaints": ["管理費偏高", "附近地盤噪音", "部分單位西曬"],
    "risk_factors": {"maintenance_cost": "low", "noise_level": "medium", "pest_risk": "low", "elevator_reliability": "high", "resale_difficulty": "low"}
  },
  {
    "id": 202,
    "name": "啟德1號",
    "name_en": "One Kai Tak",
    "district": "Kai Tak",
    "region": "Kowloon",
    "nearest_mtr": "Kai Tak",
    "mtr_walk_minutes": 3,
    "total_units": 1202,
    "building_age_years": 9,
    "developer": "China Overseas",
    "school_net": "34",
    "avg_price_per_sqft": 20511,
    "facilities": ["swimming_pool", "gym", "playground", "garden"],
    "unit_layouts": ["1房", "2房", "3房", "4房"],
    "phases": 2,
    "rent_per_sqft": 51,
    "lat": 22.3275,
    "lng": 114.2025,
    "pros": ["港人港地項目", "啟德站3分鐘", "校網34", "中國海外發展"],
    "cons": ["只限永久居民購買", "部分低座望樓景", "屋苑分兩期管理"],
    "user_complaints": ["管理費偏高", "部分單位噪音", "轉售限制"],
    "risk_factors": {"maintenance_cost": "low", "noise_level": "medium", "pest_risk": "low", "elevator_reliability": "high", "resale_difficulty": "medium"}
  },
  {
    "id": 203,
    "name": "龍譽",
    "name_en": "Vibe Centro",
    "district": "Kai Tak",
    "region": "Kowloon",
    "nearest_mtr": "Kai Tak",
    "mtr_walk_minutes": 3,
    "total_units": 930,
    "building_age_years": 8,
    "developer": "Poly",
    "school_net": "34",
    "avg_price_per_sqft": 20305,
    "facilities": ["swimming_pool", "gym", "playground", "garden"],
    "unit_layouts": ["開放式", "1房", "2房", "3房", "4房"],
    "phases": 1,
    "rent_per_sqft": 55,
    "lat": 22.3278,
    "lng": 114.2028,
    "pros": ["啟德站3分鐘", "間隔多元化", "校網34", "會所設施齊全"],
    "cons": ["蝕讓比例較高", "部分單位望樓景", "發展商知名度較低"],
    "user_complaints": ["管理費偏高", "部分單位噪音", "轉售困難"],
    "risk_factors": {"maintenance_cost": "low", "noise_level": "medium", "pest_risk": "low", "elevator_reliability": "high", "resale_difficulty": "medium"}
  },
  {
    "id": 204,
    "name": "嘉匯",
    "name_en": "K.City",
    "district": "Kai Tak",
    "region": "Kowloon",
    "nearest_mtr": "Kai Tak",
    "mtr_walk_minutes": 4,
    "total_units": 900,
    "building_age_years": 8,
    "developer": "K. Wah",
    "school_net": "34",
    "avg_price_per_sqft": 20738,
    "facilities": ["swimming_pool", "gym", "playground", "garden"],
    "unit_layouts": ["1房", "2房", "3房", "4房"],
    "phases": 1,
    "rent_per_sqft": 51,
    "lat": 22.3272,
    "lng": 114.2022,
    "pros": ["啟德站4分鐘", "嘉華發展", "校網34", "會所設施齊全"],
    "cons": ["附近仍在發展中", "部分單位望樓景", "屋苑規模較大管理複雜"],
    "user_complaints": ["管理費偏高", "部分單位噪音", "停車位不足"],
    "risk_factors": {"maintenance_cost": "low", "noise_level": "medium", "pest_risk": "low", "elevator_reliability": "high", "resale_difficulty": "low"}
  },
  {
    "id": 205,
    "name": "天寰",
    "name_en": "Victoria Skye",
    "district": "Kai Tak",
    "region": "Kowloon",
    "nearest_mtr": "Kai Tak",
    "mtr_walk_minutes": 3,
    "total_units": 822,
    "building_age_years": 8,
    "developer": "K. Wah",
    "school_net": "34",
    "avg_price_per_sqft": 19751,
    "facilities": ["swimming_pool", "gym", "playground", "garden"],
    "unit_layouts": ["開放式", "1房", "2房", "3房", "4房"],
    "phases": 2,
    "rent_per_sqft": 53,
    "lat": 22.3276,
    "lng": 114.2026,
    "pros": ["啟德站3分鐘", "分為天海匯及星寰匯", "校網34", "寵物友善"],
    "cons": ["部分單位望樓景", "附近仍在發展中", "屋苑分兩期管理"],
    "user_complaints": ["管理費偏高", "部分單位噪音", "停車位不足"],
    "risk_factors": {"maintenance_cost": "low", "noise_level": "medium", "pest_risk": "low", "elevator_reliability": "high", "resale_difficulty": "low"}
  },
  {
    "id": 206,
    "name": "天璽·天",
    "name_en": "Cullinan Sky",
    "district": "Kai Tak",
    "region": "Kowloon",
    "nearest_mtr": "Kai Tak",
    "mtr_walk_minutes": 2,
    "total_units": 1490,
    "building_age_years": 1,
    "developer": "Sun Hung Kai Properties",
    "school_net": "34",
    "avg_price_per_sqft": 32255,
    "facilities": ["swimming_pool", "gym", "playground", "garden", "sports_centre"],
    "unit_layouts": ["開放式", "1房", "2房", "4房"],
    "phases": 2,
    "rent_per_sqft": 68,
    "lat": 22.3282,
    "lng": 114.2035,
    "pros": ["啟德站2分鐘", "新地發展質素保證", "校網34", "全啟德最大屋苑", "樓齡1年全新"],
    "cons": ["呎價全啟德最高", "部分單位望樓景", "附近仍發展中"],
    "user_complaints": ["管理費最高", "呎價偏高", "部分單位西曬"],
    "risk_factors": {"maintenance_cost": "low", "noise_level": "low", "pest_risk": "low", "elevator_reliability": "high", "resale_difficulty": "low"}
  },
  {
    "id": 207,
    "name": "柏蔚森",
    "name_en": "The Pavilia Forest",
    "district": "Kai Tak",
    "region": "Kowloon",
    "nearest_mtr": "Kai Tak",
    "mtr_walk_minutes": 8,
    "total_units": 1305,
    "building_age_years": 1,
    "developer": "New World / Far East",
    "school_net": "34",
    "avg_price_per_sqft": 22410,
    "facilities": ["swimming_pool", "gym", "garden"],
    "unit_layouts": ["1房", "2房", "3房"],
    "phases": 3,
    "rent_per_sqft": 47,
    "lat": 22.3260,
    "lng": 114.2050,
    "pros": ["樓齡1年全新", "新世界發展", "校網34", "分3期發展", "近啟德海濱長廊"],
    "cons": ["步行至地鐵8分鐘較遠", "部分單位望樓景", "附近仍發展中"],
    "user_complaints": ["管理費偏高", "部分單位噪音", "交通不太方便"],
    "risk_factors": {"maintenance_cost": "low", "noise_level": "low", "pest_risk": "low", "elevator_reliability": "high", "resale_difficulty": "low"}
  }
```

- [ ] **Step 2: Add group entry for Kai Tak estates**

Append after the individual entries:

```json
,
  {
    "id": 200,
    "name": "啟德地鐵站",
    "name_en": "Kai Tak MTR",
    "district": "Kai Tak",
    "region": "Kowloon",
    "nearest_mtr": "Kai Tak",
    "mtr_walk_minutes": 3,
    "total_units": 7297,
    "building_age_years": 5,
    "developer": "Multiple",
    "school_net": "34",
    "avg_price_per_sqft": 22500,
    "facilities": ["swimming_pool", "gym", "playground", "garden"],
    "unit_layouts": ["開放式", "1房", "2房", "3房", "4房"],
    "phases": 1,
    "rent_per_sqft": 54,
    "lat": 22.3280,
    "lng": 114.2030,
    "is_group": true,
    "member_estates": [201, 202, 203, 204, 205, 206, 207],
    "pros": ["啟德站周邊", "校網34優質", "全新發展區", "多個大型屋苑", "未來發展潛力高"],
    "cons": ["部分屋苑仍在發展中", "周邊配套仍在完善", "部分屋苑呎價偏高"],
    "user_complaints": ["地盤噪音", "部分屋苑管理費偏高", "周邊配套仍在發展"],
    "risk_factors": {"maintenance_cost": "low", "noise_level": "medium", "pest_risk": "low", "elevator_reliability": "high", "resale_difficulty": "low"}
  }
```

- [ ] **Step 3: Verify JSON is valid**

Run: `python3 -c "import json; json.load(open('data/estates_metadata.json'))"`
Expected: No output (valid JSON)

- [ ] **Step 4: Commit**

```bash
git add data/estates_metadata.json
git commit -m "feat: add 7 Kai Tak MTR estates + group to metadata"
```

---

## Task 2: Add 28Hse scraper entries

**Files:**
- Modify: `src/scrapers/twenty8hse.py:9-18`

**Steps:**

- [ ] **Step 1: Add Kai Tak estates to ESTATES dict**

Replace the ESTATES dict (lines 9-18) with:

```python
ESTATES = {
    1: {"name": "美孚新邨", "hse_id": 2520, "avg_psf": 10777},
    2: {"name": "太古城", "hse_id": 1140, "avg_psf": 15500},
    3: {"name": "沙田第一城", "hse_id": 4080, "avg_psf": 11500},
    4: {"name": "嘉湖山莊", "hse_id": 4390, "avg_psf": 8146},
    5: {"name": "昇悅居", "hse_id": 2510, "avg_psf": 16300},
    6: {"name": "宇晴軒", "hse_id": 2450, "avg_psf": 17430},
    7: {"name": "泓景臺", "hse_id": 2451, "avg_psf": 14883},
    8: {"name": "碧海藍天", "hse_id": 2380, "avg_psf": 17158},
    201: {"name": "OASIS KAI TAK", "hse_id": 22370, "avg_psf": 21617},
    202: {"name": "啟德1號", "hse_id": 8908, "avg_psf": 20511},
    203: {"name": "龍譽", "hse_id": 22198, "avg_psf": 20305},
    204: {"name": "嘉匯", "hse_id": 22114, "avg_psf": 20738},
    205: {"name": "天寰", "hse_id": 22279, "avg_psf": 19751},
    206: {"name": "天璽天", "hse_id": 28097, "avg_psf": 32255},
    207: {"name": "柏蔚森", "hse_id": 29007, "avg_psf": 22410},
}
```

- [ ] **Step 2: Update URL construction to use slug mapping**

The scraper currently constructs URLs as `f"https://www.28hse.com/estate/detail/{name}-{hse_id}/transaction"` but 28Hse uses different slugs. Add a slug mapping and update `_scrape_estate`:

```python
HSE_SLUGS = {
    201: "Oasis-Kai-Tak",
    205: "victoria-skye",
    206: "cullinan-sky",
}

def _scrape_estate(estate_id: int, hse_id: int, name: str, max_pages: int) -> list[dict]:
    slug = HSE_SLUGS.get(estate_id, name)
    base_url = f"https://www.28hse.com/estate/detail/{slug}-{hse_id}/transaction"
    # ... rest of function unchanged
```

- [ ] **Step 3: Verify scraper syntax**

Run: `python3 -c "from src.scrapers.twenty8hse import ESTATES; print(len(ESTATES))"`
Expected: `15`

- [ ] **Step 4: Commit**

```bash
git add src/scrapers/twenty8hse.py
git commit -m "feat: add Kai Tak estates to 28Hse scraper"
```

---

## Task 3: Seed database and verify

**Files:**
- No file changes (run existing seed script)

**Steps:**

- [ ] **Step 1: Seed the database**

Run: `uv run python -m src.scrapers.seed_data`
Expected: Estates upserted, transactions scraped (may take a few minutes)

- [ ] **Step 2: Verify estates exist in DB**

Run: `uv run python -c "from src.database.db import SessionLocal; from src.database.models import Estate; db = SessionLocal(); print([(e.id, e.name) for e in db.query(Estate).filter(Estate.id >= 200).all()])"`
Expected: List of 8 estates (200-207)

- [ ] **Step 3: Test API returns group correctly**

Run: `curl -s http://localhost:8000/api/estates/200 | python3 -m json.tool | head -20`
Expected: Group estate with member_estates list

- [ ] **Step 4: Verify frontend shows group**

Open http://localhost:3000 and check that "啟德地鐵站" appears on the homepage with comparison table.

---

## Task 4: Frontend - Add Kai Tak group to homepage (if needed)

**Files:**
- Potentially: `frontend/src/app/page.tsx` (if groups are filtered)

**Steps:**

- [ ] **Step 1: Check if group appears on homepage**

If the group doesn't appear, check if there's a filter in the homepage that limits which groups are shown.

- [ ] **Step 2: Update homepage if needed**

The homepage likely fetches all estates and filters for groups. Verify the new group ID 200 is included.

- [ ] **Step 3: Commit if changes needed**

```bash
git add frontend/
git commit -m "feat: show Kai Tak group on homepage"
```
