# Development Guide

## Setup

```bash
# Install uv
pip install uv

# Clone and setup
cd /workspace/house
uv run python -m src.scrapers.seed_data
```

## Virtual Environment Strategy

Two strictly separated venvs — never mix them:

| Venv | Platform | Created by | Purpose |
|------|----------|-----------|---------|
| `.venv` | Windows | `start.bat` / `uv venv` + `uv sync` | Running on Windows (production) |
| `.venv-linux` | Linux | `uv venv .venv-linux` + `uv sync` | AI agent testing in Docker/WSL |

### Rules
- **`.venv`** — Windows only. Created automatically by `start.bat`. Never commit to git. `.gitignore` excludes it.
- **`.venv-linux`** — Linux only. Created by AI agents for testing. Recreated when broken (e.g. torch corruption). `.gitignore` excludes it.
- **Never cross-contaminate**: Don't `uv sync` from `.venv-linux` into `.venv` or vice versa.
- **torch on Linux**: Must install CPU-only via `pip install torch --index-url https://download.pytorch.org/whl/cpu` because `uv sync` pulls CUDA torch which has missing `.so` files in Docker.

### First-time setup (Linux)
```bash
uv venv .venv-linux --python 3.11
UV_PROJECT_ENVIRONMENT=.venv-linux uv sync --extra serve3d
# Fix torch (uv sync may install broken CUDA torch):
rm -rf .venv-linux/lib/python3.11/site-packages/torch
.venv-linux/bin/python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
```

### First-time setup (Windows)
```bash
# Just run start.bat — it creates .venv automatically:
start.bat
```

## Running

```bash
# Terminal 1: API
uv run uvicorn src.api.main:app --host 0.0.0.0 --port 8000

# Terminal 2: Frontend
cd frontend && npx next dev --port 3000 --hostname 0.0.0.0
```

## Adding a New Estate

1. Add metadata to `data/estates_metadata.json`
2. Run seed script: `uv run python -m src.scrapers.seed_data`
3. The estate will appear in the API and frontend automatically

## Modifying Scoring Weights

Edit `src/analysis/scoring.py`:

```python
def compute_value_score(...):
    # 6 weighted factors
    total = (
        price_vs_historical * 0.25
        + price_vs_peers * 0.20
        + rental_yield * 0.20
        + location * 0.15
        + building_condition * 0.10
        + risk_penalty * 0.10
    )
```

## Adding a New Scraper

1. Create `src/scrapers/new_source.py`
2. Implement `scrape()` function returning list of dicts
3. Add to `src/scrapers/seed_data.py`
4. Define CSV field mapping

Example: `src/scrapers/centadata.py` scrapes CCL/CCI property indices and new property listings from Centanet.

## Database Schema

```sql
-- Estates: 23 estates covering 四小龍, 啟德, 九龍站, etc.
CREATE TABLE estates (
    id INTEGER PRIMARY KEY,
    name TEXT,
    name_en TEXT,
    district TEXT,
    region TEXT,
    nearest_mtr TEXT,
    mtr_walk_minutes INTEGER,
    total_units INTEGER,
    building_age_years INTEGER,
    developer TEXT,
    school_net TEXT,
    avg_price_per_sqft REAL,
    rent_per_sqft REAL,
    facilities TEXT,        -- JSON array
    unit_layouts TEXT,      -- JSON array
    phases INTEGER,
    lat REAL,
    lng REAL,
    is_group BOOLEAN DEFAULT 0,
    member_estates TEXT     -- JSON array of estate IDs
);

-- Listings: Current buy/rent listings
CREATE TABLE listings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    estate_id INTEGER,
    phase TEXT,
    block TEXT,
    floor TEXT,
    flat TEXT,
    rooms TEXT,
    area_sqft INTEGER,
    price INTEGER,
    price_per_sqft REAL,
    direction TEXT,
    source TEXT,
    listing_url TEXT,
    listed_date TEXT,
    created_at TEXT,
    FOREIGN KEY (estate_id) REFERENCES estates(id)
);

-- Transactions: Historical records
CREATE TABLE transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    estate_id INTEGER,
    date TEXT,
    phase TEXT,
    block TEXT,
    floor TEXT,
    flat TEXT,
    rooms TEXT,
    area_sqft INTEGER,
    price INTEGER,
    price_per_sqft REAL,
    source TEXT,
    FOREIGN KEY (estate_id) REFERENCES estates(id)
);

-- Price History: Monthly averages
CREATE TABLE price_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    estate_id INTEGER,
    month TEXT,
    avg_price_per_sqft REAL,
    volume INTEGER,
    FOREIGN KEY (estate_id) REFERENCES estates(id)
);

-- Floor Plans: Unit-level floor plans with AI analysis
CREATE TABLE floor_plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    estate_id INTEGER,
    block TEXT,
    flat TEXT,
    image_path TEXT,
    compass_found BOOLEAN DEFAULT 0,
    compass_direction TEXT,
    rooms TEXT,              -- JSON array of room orientations
    room_details TEXT,       -- JSON array of detailed room data with dimensions
    overall_orientation TEXT,
    lighting_advice TEXT,
    analyzed_at TEXT,
    min_area INTEGER,
    max_area INTEGER,
    bedroom_category TEXT,
    matched_centanet_type TEXT,
    segmentation_result TEXT,  -- JSON polygon extraction result
    segmentation_model TEXT,   -- e.g. "resnet34-unet"
    segmented_at TEXT,
    FOREIGN KEY (estate_id) REFERENCES estates(id)
);

-- Property Index: CCL/CCI property price index
CREATE TABLE property_index (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,           -- YYYY-MM-DD
    index_type TEXT NOT NULL,     -- CCL, CCI
    value REAL NOT NULL,
    change_week_pct REAL,         -- % change vs last week
    change_month_pct REAL,        -- % change vs last month
    region TEXT DEFAULT 'overall', -- overall, hong_kong, kowloon, nt_east, nt_west
    unit_size TEXT DEFAULT 'all'   -- all, large, medium_small
);

-- New Properties: 一手樓 listings
CREATE TABLE new_properties (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    district TEXT,
    developer TEXT,
    status TEXT,                   -- 出售中, 即將發售, 已售罄
    first_sale_date TEXT,          -- YYYY-MM-DD
    estimated_completion TEXT,
    starting_price INTEGER,        -- in HKD
    price_per_sqft REAL,
    price_per_sqft_2room REAL,     -- avg 2-room PSF from transactions
    unit_count INTEGER,
    property_url TEXT,
    last_updated TEXT
);
```

## Testing

```bash
# Test scoring model
uv run python -c "
from src.analysis.scoring import compute_value_score
result = compute_value_score(10000, 11000, 12000, 28, 2, 50)
print(f'Score: {result.total}')
print(f'Breakdown: {result.__dict__}')
"

# Test API endpoints
curl http://localhost:8000/api/estates | python -m json.tool
curl http://localhost:8000/api/ranking?limit=5 | python -m json.tool
```
