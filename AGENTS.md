# AGENTS.md

## Project Overview
HK Flat Value Finder — a tool to find the best value flats in Hong Kong by comparing historical prices, location, and value scores. MVP focuses on 四小龍 (Four Little Dragons) estates.

## Tech Stack
- **Backend**: Python 3.11 + FastAPI + SQLite + uv
- **Frontend**: Next.js 14 + TypeScript + Tailwind CSS + Recharts
- **Package Manager**: uv (Python), npm (frontend)

## ⚠️ IMPORTANT: Python Venv Fix
The `.venv` directory contains Windows files that can't be deleted (Docker Desktop filesystem bug).
**All `uv run` commands MUST use this env var prefix:**
```bash
UV_PROJECT_ENVIRONMENT=/workspace/House/.venv-linux uv run ...
```
The correct venv is `.venv-linux` (created on Linux). The `~/.bashrc` has this exported for interactive shells.

## Commands

### Backend
```bash
# Full seed (first time) — scrapes all ~5000 transactions from 28Hse
uv run python -m src.scrapers.seed_data

# Update (daily/weekly) — scrapes recent 5 pages, skips duplicates
uv run python -m src.scrapers.seed_data --update

# Start API server
uv run uvicorn src.api.main:app --host 0.0.0.0 --port 8000

# Run scoring model
uv run python -c "from src.analysis.scoring import compute_value_score; print(compute_value_score(10000, 11000, 12000, 28, 2, 50))"
```

### Frontend
```bash
cd frontend
npm install
npx next dev --port 3000 --hostname 0.0.0.0
npx next build
```

## Project Structure
```
house/
├── src/
│   ├── scrapers/          # Data collection
│   │   ├── centanet.py    # Centanet scraper
│   │   ├── twenty8hse.py  # 28Hse scraper
│   │   └── seed_data.py   # Seed database
│   ├── analysis/
│   │   ├── scoring.py     # Value scoring model
│   │   └── location.py    # Location/MTR scoring
│   ├── database/
│   │   ├── db.py          # SQLite connection
│   │   └── models.py      # SQLAlchemy models
│   └── api/
│       └── main.py        # FastAPI endpoints
├── frontend/
│   └── src/
│       ├── app/           # Next.js pages
│       ├── components/    # React components
│       └── lib/           # API client + utils
├── data/                  # Scraped CSVs + SQLite DB
├── pyproject.toml         # Python dependencies
└── README.md
```

## API Endpoints
- `GET /api/estates` — List all estates
- `GET /api/estates/{id}` — Estate detail + price history
- `GET /api/listings` — Search listings (filter: estate_id, min_price, max_price, min_area, bedrooms, sort_by)
- `GET /api/ranking` — Properties ranked by value score
- `GET /api/transactions` — Recent transactions per estate
- `GET /api/chart/{id}` — Price history for charts (filter: period)
- `GET /api/compare` — Compare 2-3 listings (filter: ids)

## Data Model
- **estates** — 23 estates covering 四小龍, 啟德, 九龍站, 奧運站, and major HK estates
- **listings** — Current buy/rent listings from Centanet (235 listings across 18 estates)
- **transactions** — Historical transaction records (~5000)
- **price_history** — Monthly avg price per sqft per estate
- **floor_plans** — Unit-level floor plans with AI-analyzed room orientations (253 records)

## Value Scoring
Score (0-100) with 5 weighted factors:
1. Price vs Historical Average (30%)
2. Price vs Peer Estates (25%)
3. Rental Yield (20%)
4. Location Quality — MTR proximity (15%)
5. Building Condition — age (10%)

## Sub-Agent System
The project uses a coordinator pattern with 3 agents chained by dependencies:

```
data agent → backend agent → frontend agent
```

### Agents
| Agent | Script | Role | Triggers On |
|-------|--------|------|-------------|
| **data** | `agents/data_agent.py` | Scrape listings, transactions, metadata | Manual / schedule |
| **backend** | `agents/backend_agent.py` | Seed DB, test API, extract schema | data agent changes |
| **frontend** | `agents/frontend_agent.py` | Regenerate TypeScript types | backend schema changes |
| **floor_plan** | `agents/floor_plan_agent.py` | Analyze floor plans for room orientations | Manual / new floor plans |

### Coordinator Commands
```bash
# Run all agents in dependency order
uv run python agents/coordinator.py all

# Run single agent (auto-runs dependencies first)
uv run python agents/coordinator.py data
uv run python agents/coordinator.py backend
uv run python agents/coordinator.py frontend
uv run python agents/coordinator.py floor_plan

# Check last run status
uv run python agents/coordinator.py --status
```

### How Dependency Chaining Works
1. **Data agent** scrapes → writes CSVs → updates `agents/manifest.json` changelog
2. **Backend agent** reads changelog → seeds DB → tests API → extracts schema to `agents/api_schema.json`
3. **Frontend agent** reads schema → detects field changes → regenerates `frontend/src/lib/api.ts`
4. **Floor plan agent** analyzes floor plans → stores orientations in `floor_plans` table

### Floor Plan Analysis
```bash
uv run python agents/floor_plan_agent.py 401 402 403

# Analyze all estates
uv run python agents/floor_plan_agent.py

# Analyze from Centanet (中原) — uses API for all 34 unit plan groups
uv run python agents/floor_plan_agent.py --source centanet 204

# Force re-analysis even if already done
uv run python agents/floor_plan_agent.py --force 204

# Research estate info before analysis (auto-runs)
uv run python agents/estate_research.py "嘉匯-22114"
```

**Vision Model**: OpenCode Zen MiMo V2.5 Free
**API Endpoint**: `POST /api/floor-plans/analyze?estate_id=X&block=Y&flat=Z&image_url=URL`

#### Analysis Workflow (3 Steps)
```
Step 1: Research — Fetch estate info from 28Hse (units, blocks, floor count)
Step 2: Fetch — Get floor plan URLs from Centanet API or 28Hse
Step 3: Analyze — AI analyzes images, cross-checks with research data
```

#### Per-Room Window Direction Logic
Room window directions are determined by combining two data sources:

1. **Centanet unit floor plan** → AI finds room positions (which side of the unit each room is on)
2. **KNOWN_ORIENTATIONS** (`agents/building_layouts.py`) → hardcoded overall unit direction per block/unit (from 28Hse compass rose)

```
AI reads Centanet image → room positions (top/bottom/left/right relative to entrance)
KNOWN_ORIENTATIONS provides → overall unit facing (e.g. SE, S, NW)
convert_positions_to_compass() → calculates per-room compass direction
```

Position-to-compass mapping:
- Room window on "bottom" (exterior side) = overall_facing
- Room window on "right" = overall_facing + 90° clockwise
- Room window on "left" = overall_facing - 90° counter-clockwise
- Kitchen/bathroom = "unknown" (usually no exterior window)

Example: Block 1, Unit A (overall SE):
- 客廳 window on bottom → SE
- 主人房 window on right → SW (90° CW from SE)
- 睡房 window on left → NE (90° CCW from SE)

#### AI Accuracy Rules
- Unit labels: Use EXACTLY what's printed on floor plan (A, B, C...), never invent
- Room labels: M.B.R.=主人房, B.R.=睡房, LIV.&DIN.=客飯廳, OPEN KIT.=開放式廚房
- Windows: thin parallel lines forming rectangular breaks in exterior wall lines
- Balcony: BAL. label with protrusion from building face
- Do NOT guess compass directions from Centanet images (no compass rose) — use KNOWN_ORIENTATIONS instead
- Cross-check against known layout from `agents/building_layouts.py`

#### Centanet API (Primary Source)
The agent uses Centanet's internal API to fetch **all unit plan groups** (e.g. 34 for 嘉匯):
- `GET /findproperty/api/UnitPlanGroup/BedroomCategories?typecode=<typecode>` — bedroom counts (1房=8, 2房=7, 3房=8, 4房+=11)
- `POST /findproperty/api/UnitPlanGroup/UnitPlanGroupSearch` — all unit plan groups with metadata (area, image URL, sale/rent counts)

Required: session cookies from listing page visit first. The `typecode` (singular) parameter is the estate type code (e.g. `2-EYPPWPPHPG`).

Fallback: If API fails, falls back to NUXT IIFE extraction from estate page (only gets 8 featured plans).

#### Floor Plan Sources
| Source | Count | Pros | Cons |
|--------|-------|------|------|
| **Centanet API** | 34 types | All unit plan groups, full metadata | Requires session cookies |
| **Centanet NUXT** | 8 types | No API needed | Only featured plans |
| **28Hse** | ~24 blocks | Building-level floor plans (成層圖) | Only 2-3 per building, not unit-level |

#### Analyzing Other Estates
To add a new estate, update `CENTANET_TYPECODES`, `CENTANET_LISTING_URLS`, `CENTANET_ESTATE_URLS`, and `ESTATE_28HSE_SLUGS` in `floor_plan_agent.py`:
```python
CENTANET_TYPECODES = {
    204: "2-EYPPWPPHPG",  # Centanet typeCode from listing URL
    ...
}

CENTANET_LISTING_URLS = {
    204: "https://hk.centanet.com/findproperty/list/buy/嘉匯_2-EYPPWPPHPG?layout=true",
    ...
}

CENTANET_ESTATE_URLS = {
    204: "https://hk.centanet.com/estate/嘉匯/2-EYPPWPPHPG",
    ...
}

ESTATE_28HSE_SLUGS = {
    204: "嘉匯-22114",
    ...
}
```

#### Playwright Setup (Docker)
Playwright is installed but requires system libs. For Docker without root:
```bash
# Download libs to /tmp/libs (see floor_plan_agent.py setup_playwright_env())
# LD_LIBRARY_PATH is auto-configured at runtime
```
Playwright is used as fallback when httpx/NUXT extraction fails (bot detection).

#### Dashboard Generation
```bash
# Generate HTML dashboard from analysis report
uv run python -c "
import json
from pathlib import Path
report = json.loads(Path('data/floor_plans/centanet_report.json').read_text())
# Dashboard auto-generated at data/floor_plans/kaiwui_centanet_dashboard.html
"
```

#### Floor Plan Coverage
| Estate | Count | Estate | Count |
|--------|-------|--------|-------|
| 嘉匯 (204) | 132 | 昇悅居 (5) | 10 |
| 宇晴軒 (6) | 10 | 泓景臺 (7) | 10 |
| 碧海藍天 (8) | 10 | OASIS KAI TAK (201) | 6 |
| 啟德1號 (202) | 5 | 龍譽 (203) | 8 |
| 天寰 (205) | 5 | 天璽·天 (206) | 5 |
| 柏蔚森 (207) | 5 | 港景峰 (301) | 5 |
| 凱旋門 (302) | 5 | 柏景灣 (401) | 2 |
| 維港灣 (402) | 5 | 帝峰皇殿 (403) | 5 |
| 美孚新邨 (1) | 5 | 太古城 (2) | 5 |
| 沙田第一城 (3) | 5 | 嘉湖山莊 (4) | 5 |
| 港灣豪庭 (303) | 5 | | |

**All 20 estates now have floor plans (253 total)**

#### Key Files
| File | Purpose |
|------|---------|
| `agents/floor_plan_agent.py` | Main agent — orchestrates research + analysis, `convert_positions_to_compass()` |
| `agents/estate_research.py` | Fetches estate info from 28Hse before analysis |
| `agents/building_layouts.py` | Known layouts + `KNOWN_ORIENTATIONS` for cross-checking and direction calculation |

Manifest tracks timestamps, changed files, and API diffs between runs.

## Notes
- Scrapers fetch real transaction data from 28Hse (~5000 records, 5 years)
- Database is SQLite at `data/hk_flat_finder.db`
- Frontend connects to API at `http://localhost:8000`
- Use `uv run` for all Python commands
- **DB WAL corruption**: If `hk_flat_finder.db-shm` or `hk_flat_finder.db-wal` files exist and are root-owned, `db.py` auto-falls back to `hk_flat_finder_backup.db`. To fix: delete the SHM/WAL files (may need to kill zombie processes first with `for pid in $(ls /proc | grep -E '^[0-9]+$'); do ls -la /proc/$pid/fd 2>/dev/null | grep -q flat_finder && kill -9 $pid; done`)
