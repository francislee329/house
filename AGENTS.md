# AGENTS.md

## Project Overview
HK Flat Value Finder — a tool to find the best value flats in Hong Kong by comparing historical prices, location, and value scores. MVP focuses on 四小龍 (Four Little Dragons) estates.

## Tech Stack
- **Backend**: Python 3.11 + FastAPI + SQLite + uv
- **Frontend**: Next.js 14 + TypeScript + Tailwind CSS + Recharts + Three.js (React Three Fiber)
- **3D CV**: ResNet-34 UNet segmentation model (CubiCasa5K trained) via Yytsi/floorplan-to-3d
- **Package Manager**: uv (Python), npm (frontend)

## ⚠️ IMPORTANT: Python Venv Separation
Two venvs, strictly separated — never mix them:

| Venv | Platform | Purpose |
|------|----------|---------|
| `.venv` | Windows | Production — created by `start.bat` on Windows |
| `.venv-linux` | Linux/Docker | AI agent testing — recreated on Linux |

**All AI agent `uv run` commands MUST use this env var prefix:**
```bash
UV_PROJECT_ENVIRONMENT=/workspace/House/.venv-linux uv run ...
```
The `~/.bashrc` exports this for interactive shells.

### ⚠️ torch on Linux
`uv sync` may install broken CUDA torch (missing `.so` files in Docker). Fix:
```bash
rm -rf .venv-linux/lib/python3.11/site-packages/torch
.venv-linux/bin/python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
```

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

### 3D Floor Plan Pipeline
```bash
# Install 3D dependencies (Windows)
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
pip install segmentation-models-pytorch opencv-python-headless cairosvg safetensors

# Start both API + 3D sidecar
uv run python scripts/start_with_3d.py

# Or start sidecar separately (port 8001)
uv run uvicorn src.api.floorplan3d_integration:app --host 0.0.0.0 --port 8001
```

## Project Structure
```
house/
├── src/
│   ├── scrapers/          # Data collection
│   │   ├── centanet.py    # Centanet scraper (listings, transactions)
│   │   ├── centadata.py   # CCL/CCI property index + new properties scraper
│   │   ├── twenty8hse.py  # 28Hse scraper
│   │   └── seed_data.py   # Seed database
│   ├── analysis/
│   │   ├── scoring.py     # Value scoring model (6 factors)
│   │   ├── location.py    # Location/MTR scoring
│   │   ├── developers.py  # Developer data + rating colors
│   │   └── school_nets.py # School net info
│   ├── database/
│   │   ├── db.py          # SQLite connection
│   │   └── models.py      # SQLAlchemy models
│   ├── segmentation/      # ResNet-UNet floor plan segmentation
│   │   ├── model.py       # ResNet-34 UNet builder
│   │   ├── predict.py     # Inference wrapper
│   │   ├── extract_polygons.py  # Mask → polygon conversion
│   │   └── preprocess.py  # Image loading + letterbox
│   └── api/
│       ├── main.py        # FastAPI endpoints
│       └── floorplan3d_integration.py  # 3D sidecar (port 8001)
├── frontend/
│   └── src/
│       ├── app/           # Next.js pages
│       │   ├── 3d-design/     # Room-details 3D debug page
│       │   └── segment-viewer/ # Segmentation 3D viewer
│       ├── components/
│       │   ├── 3d/           # React Three Fiber components
│       │   │   ├── Viewport.tsx    # Main 3D canvas
│       │   │   └── FurnitureItem3D.tsx  # Procedural furniture
│       │   └── editor/       # 2D floor plan editor
│       │       ├── EditorToolbar.tsx     # Left sidebar tools
│       │       ├── FloorPlanCanvas.tsx   # SVG canvas (matches 3D coords)
│       │       ├── SymbolLibrary.tsx     # Draggable symbol grid
│       │       ├── PropertyPanel.tsx     # Context-sensitive properties
│       │       ├── ComparisonSlider.tsx  # Before/after split-view comparison
│       │       └── useEditorInteraction.ts  # Mouse/keyboard + constraints
│       ├── engine/        # 3D rendering engine
│       │   ├── layout-assembler.ts  # Room placement + wall gen
│       │   ├── scene-builder.ts     # Layout → Three.js scene
│       │   ├── segmentation-to-3d.ts # Polygons → 3D scene
│       │   ├── confidence.ts        # Layout quality scoring (informational)
│       │   ├── constraints.ts       # Drag constraints (overlap, facade, snap)
│       │   ├── colorize.ts          # Semantic room colorization
│       │   └── auto-furnisher.ts    # Rule-based furniture
│       ├── data/
│       │   ├── symbol-library.ts    # Architectural symbol definitions
│       │   ├── furniture-catalog.ts # Furniture models
│       │   └── style-presets.ts     # 3D style presets (Modern/Nordic/Chinese/Industrial)
│       ├── stores/
│       │   ├── layout-store.ts      # Editor state (rooms, tools, symbols)
│       │   └── design-store.ts      # Furniture, style state
│       └── lib/           # API client + utils
├── tools/
│   └── floorplan-to-3d/  # Yytsi/floorplan-to-3d (cloned)
│       ├── weights/       # Model weights (best.safetensors)
│       └── src/buildingcv/ # Segmentation + polygon extraction
├── agents/                # Sub-agent system
├── data/                  # Scraped CSVs + SQLite DB
├── scripts/
│   └── start_with_3d.py   # Launch API + 3D sidecar
├── pyproject.toml         # Python dependencies
└── README.md
```

## API Endpoints
- `GET /api/estates` — List all estates
- `GET /api/estates/{id}` — Estate detail + price history
- `GET /api/listings` — Search listings (filter: estate_id, min_price, max_price, min_area, bedrooms, sort_by)
- `GET /api/ranking` — Properties ranked by value score
- `GET /api/transactions` — Recent transactions per estate
- `GET /api/transactions/by-room` — Transactions grouped by room type (avg PSF, rental yield, mortgage)
- `GET /api/transactions/by-room/{estate_id}` — Per-estate room-type breakdown
- `GET /api/chart/{id}` — Price history for charts (filter: period)
- `GET /api/chart-by-room/{estate_id}` — Price history by room type
- `GET /api/compare` — Compare 2-3 listings (filter: ids)
- `GET /api/investment-analysis/{estate_id}` — Investment analysis (cash flow, stress test, bank valuation)
- `GET /api/property-index` — CCL/CCI property index history (filter: index_type, region, unit_size, months)
- `GET /api/property-index/latest` — Latest CCL and CCI values
- `GET /api/new-properties` — New property listings / 一手樓 (filter: district, status)
- `GET /api/floor-plans/{estate_id}` — Get floor plans for estate (includes room_details)
- `GET /api/floor-plans/image/{filename}` — Serve floor plan images
- `POST /api/segment` — Segment floor plan via ResNet-UNet
- `GET /api/segment/{id}` — Get cached segmentation result
- `POST /api/floor-plans/analyze` — AI-analyze a floor plan
- `POST /api/seed/property-index` — Scrape and seed CCL/CCI data
- `POST /api/seed/new-properties` — Scrape and seed new properties data

## Data Model
- **estates** — 45 estates covering 四小龍, 啟德河東, 啟德河西, 啟德跑道區, 九龍站, 奧運站, and major HK estates
- **listings** — Current buy/rent listings from Centanet (235 listings across 18 estates)
- **transactions** — Historical transaction records (~5000)
- **price_history** — Monthly avg price per sqft per estate
- **floor_plans** — Unit-level floor plans with AI-analyzed room orientations (253 records)
- **property_index** — CCL/CCI property price index data (date, index_type, value, change percentages, region, unit_size)
- **new_properties** — New property listings / 一手樓 (name, district, developer, status, starting_price, price_per_sqft_2room, etc.)

## Value Scoring
Score (0-100) with 6 weighted factors:
1. Price vs Historical Average (25%)
2. Price vs Peer Estates (20%)
3. Rental Yield (20%)
4. Location Quality — MTR proximity (15%)
5. Building Condition — age (10%)
6. Risk Penalty (10%) — maintenance cost, noise, pest risk, elevator reliability, resale difficulty

## 3D Floor Plan Pipeline

### Overview
Two approaches to convert floor plans into 3D interactive models:

| Approach | Input | Output | Use Case |
|----------|-------|--------|----------|
| **Room-Details 3D** | Structured JSON (`room_details`) from AI analysis | Full apartment model with textured floors, walls, furniture | Debug & visualization of analyzed units |
| **Segmentation 3D** | Raw floor plan image (SVG/PNG) | Polygon-extruded 3D model (walls, doors, windows) | Quick preview of any floor plan |

### Flow A: Room-Details 3D (3d-design page)
```
Floor Plan Image → AI Analysis → room_details JSON → normalize → layout-assemble → scene-build → Three.js
```

**Step-by-step:**
1. **AI Analysis** (`agents/floor_plan_agent.py`): Vision model extracts room names, types, positions, dimensions, window sides
2. **Schema Validation** (`engine/schema.ts`): Zod validates `room_details` payload
3. **Room Normalization** (`engine/normalize-rooms.ts`): Chinese/English aliases → `NormalizedRoom[]`
4. **Layout Assembly** (`engine/layout-assembler.ts`): Band packing + side-by-side placement + wall/door/window generation
5. **Confidence Scoring** (`engine/confidence.ts`): 0-100 score, informational only — 3D always renders
6. **Scene Building** (`engine/scene-builder.ts`): Procedural textures (wood/tile at 1024px), merged wall geometry, volumetric door/window frames with glass, optional ceiling
7. **Auto-Furnishing** (`engine/auto-furnisher.ts`): Rule-based furniture placement via navmesh
8. **3D Viewport** (`components/3d/Viewport.tsx`): React Three Fiber with dynamic camera positioning, style toggle (realistic/clean), wall color picker, ceiling toggle, first-person walkthrough

### Flow B: Segmentation 3D (segment-viewer page)
```
Floor Plan Image → ResNet-UNet Model → Polygon Extraction → Extrude → Three.js
```

**Step-by-step:**
1. **Upload**: User uploads SVG/PNG via `segment-viewer/page.tsx`
2. **Sidecar Extraction** (`floorplan3d_integration.py` → port 8001): Yytsi/floorplan-to-3d model runs inference
3. **Model Inference** (`tools/floorplan-to-3d/src/buildingcv/`): ResNet-34 UNet → 4-class mask (floor/wall/door/window)
4. **Polygon Extraction** (`extract_polygons.py`): Morphological closing → findContours → Douglas-Peucker simplification
5. **3D Extrusion** (`engine/segmentation-to-3d.ts`): Polygons → ExtrudeGeometry (walls=0.55m, doors=0.40m, windows=glass)
6. **Rise Animation** (`engine/rise-animation.ts`): Walls animate from flat to full height with cubic-out easing
7. **3D Viewport**: React Three Fiber with shadow mapping

### 3D Dependencies
```bash
# Required for segmentation model (Windows CPU)
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
pip install segmentation-models-pytorch opencv-python-headless safetensors

# Note: tries real cairosvg first, falls back to PIL-based mock with basic SVG rect parsing
```

### 3D API Endpoints
| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/segment` | Segment floor plan via ResNet-UNet (by floor_plan_id or upload) |
| `GET` | `/api/segment/{id}` | Get cached segmentation result |
| `POST` | `http://localhost:8001/extract` | Sidecar: extract polygons (Yytsi model) |
| `GET` | `http://localhost:8001/healthz` | Sidecar health check |

### 3D Engine Files
| File | Purpose |
|------|---------|
| `engine/layout-assembler.ts` | Room placement + wall/door/window generation |
| `engine/scene-builder.ts` | Layout → Three.js (textured floors, Z-flip for Y-up match, volumetric door/window frames, optional ceiling, wall color override) |
| `engine/segmentation-to-3d.ts` | Polygons → Three.js (extruded geometry) |
| `engine/extrude-helpers.ts` | THREE.Shape + ExtrudeGeometry from polygons |
| `engine/rise-animation.ts` | Wall growth animation |
| `engine/confidence.ts` | Layout quality scoring (0-100, informational — no longer gates 3D) |
| `engine/constraints.ts` | Drag constraints: overlap prevention, facade alignment, edge/corner snapping |
| `engine/heuristic-validator.ts` | Domain-specific room validation |
| `engine/auto-furnisher.ts` | Rule-based furniture placement |
| `engine/navmesh.ts` | Per-room navigation mesh |
| `engine/collision.ts` | AABB overlap detection |
| `engine/export.ts` | SVG/DXF/GLTF/GLB/PNG export |
| `engine/colorize.ts` | Semantic room colorization (fill/stroke per room type) |
| `data/style-presets.ts` | 3D style presets (Modern/Nordic/Chinese/Industrial) |

## 2D Floor Plan Editor

### Overview
SVG-based 2D editor with zoom/pan, drag constraints, CAD-quality wall rendering, and full-screen editing modes. Uses the same coordinate system as the 3D viewport (layout mm → Three.js meters).

### Editor Layout (3 View Modes)
```
Split mode (default):         2D Full-screen:              3D Full-screen:
┌──────────┬──────────┐      ┌──────────┬──────┐         ┌──────────────────────┐
│ Toolbar  │ 2D Canvas│      │ Toolbar  │ 2D   │         │                      │
│          │          │      │          │Canvas │         │      3D Viewport     │
├──────────┼──────────┤      │          │      │         │                      │
│Property  │ 3D View  │      │Property  │      │         │                      │
│Panel     │          │      │Panel     │      │         │                      │
└──────────┴──────────┘      └──────────┴──────┘         └──────────────────────┘
```
Cycle modes via the button in the page header.

### Zoom/Pan Controls
| Input | Action |
|-------|--------|
| Scroll wheel | Zoom centered on cursor (clamped 2m–50m) |
| Space + drag | Pan view |
| Middle-mouse drag | Pan view |
| Double-click | Zoom to fit all rooms |
| `+`/`−` buttons | Zoom in/out (bottom-left) |
| `⊞` button | Zoom to fit all |
| Minimap (bottom-right) | Shows viewport rectangle over full plan |

View state (`viewBounds`) is stored in `layout-store.ts` and shared between canvas and controls.

### Keyboard Shortcuts
| Key | Action | Key | Action |
|-----|--------|-----|--------|
| S | Select | D | Door |
| W | Wall | N | Window |
| R | Room | L | Label |
| G | Grid toggle | T | Text |
| M | Measure | Del | Delete selected |
| Esc | Cancel / deselect | | |
| Arrow keys | Nudge selected room ±100mm | Shift+Arrow | Nudge ±1000mm |

### Drag Constraint System (`engine/constraints.ts`)
When dragging rooms in the 2D editor, constraints prevent invalid states:

| Constraint | Description | Impact |
|------------|-------------|--------|
| **Overlap Prevention** | Rooms can't overlap other indoor rooms | -15 pts per pair if violated |
| **Facade Alignment** | Rooms with windows stay on exterior wall | -10 pts per room if violated |
| **Edge Snapping** | Rooms snap to nearby room edges (200mm threshold) | Natural alignment |
| **Corner Snapping** | Rooms snap to room corners | Precise placement |

**Algorithm** (`snapToValidPosition()`):
1. If room has window → constrain to facade first
2. Try exact position → if no overlap, use it
3. Try edge-snapping → snap to nearest room edge
4. Try corner-snapping → snap to room corners
5. Fall back to original position

### CAD Wall Geometry (`engine/wall-geometry.ts`)
Renders walls as thick outlines (200mm outer, 100mm inner) with proper door arcs and window gaps:

| Function | Purpose |
|----------|---------|
| `roomToWallOutlines()` | Room → 4 wall segments with thickness |
| `wallOutlineToPath()` | Wall outline → SVG path (closed polygon) |
| `makeDoorArc()` | Opening → door leaf line + swing arc |
| `makeWindowGap()` | Opening → wall gap with glass pane line |
| `windowGapToPath()` | Window gap → SVG path |
| `mergeSharedWalls()` | Remove duplicate walls between adjacent rooms |
| `wallsToSvgPath()` | All walls → single SVG path |

### SVG Canvas Layers (bottom-to-top)
1. Grid pattern
2. Room fills (color-coded by type)
3. Wall outlines (thick, dark)
4. Openings (door arcs + window gaps)
5. Symbols (doors, windows, etc.)
6. Snap lines (alignment guides during drag)
7. Room labels
8. CAD dimensions (extension lines + arrowheads)
9. Annotations

### SVG Export (`engine/export.ts`)
- `exportSvg(svgElement, filename)` — downloads the 2D floor plan as SVG
- `exportDxf(layout, filename)` — exports as DXF (CAD format)
- `exportGltf(group, filename, binary)` — exports 3D scene as GLTF/GLB (binary by default)
- `exportPng(canvas, filename)` — exports 3D viewport as PNG screenshot

### Confidence Scoring (`engine/confidence.ts`)
- Score 0-100, starts at 100
- Deductions for overlaps, window-facade mismatch, missing dimensions
- **Informational only** — does NOT gate 3D generation
- 3D viewport always renders regardless of score

### Symbol Library (`data/symbol-library.ts`)
11 architectural symbols in 4 categories:
- **Doors**: single, double, sliding, entrance
- **Windows**: single, double, bay, corner
- **Stairs**: straight, spiral
- **Pillars**: square, round

### Key Files
| File | Purpose |
|------|---------|
| `engine/constraints.ts` | Overlap/facade/snap constraints |
| `engine/wall-geometry.ts` | CAD wall outlines, door arcs, window gaps |
| `engine/export.ts` | SVG/DXF/GLTF/GLB/PNG export |
| `engine/colorize.ts` | Semantic room colorization (fill/stroke per room type) |
| `engine/types.ts` | EditorTool, PlacedSymbol, Annotation types |
| `stores/layout-store.ts` | Editor state + viewBounds (zoom/pan) |
| `stores/design-store.ts` | Furniture, style state |
| `components/editor/EditorToolbar.tsx` | Left sidebar tools |
| `components/editor/FloorPlanCanvas.tsx` | SVG canvas with zoom/pan, minimap, CAD walls, colorized mode |
| `components/editor/SymbolLibrary.tsx` | Draggable symbol grid |
| `components/editor/PropertyPanel.tsx` | Context-sensitive properties |
| `components/editor/CadDimension.tsx` | CAD dimension lines with arrowheads |
| `components/editor/ComparisonSlider.tsx` | Before/after split-view comparison |
| `components/editor/useEditorInteraction.ts` | Mouse/keyboard + constraints + arrow nudge |
| `data/symbol-library.ts` | Architectural symbol definitions |
| `data/style-presets.ts` | 3D style presets (Modern/Nordic/Chinese/Industrial) |

## Enhancements

### 3D Style Presets
4 style presets that change floor colors, wall colors, and lighting in the 3D viewport:
- **現代 (Modern)**: Neutral tones, bright lighting
- **北歐 (Nordic)**: Light wood, warm whites
- **中式 (Chinese)**: Dark wood, warm amber lighting
- **工業 (Industrial)**: Concrete grays, cool lighting

**Files:** `data/style-presets.ts`

**Usage:** The style presets define color palettes. The viewport uses the `StyleToggle` (realistic/clean) and `WallColorPicker` for live customization.

### Before/After Comparison Slider
Split-view slider to compare original floor plan image with our 2D SVG rendering. Draggable divider (mouse + touch).

**Files:** `components/editor/ComparisonSlider.tsx`, `app/3d-design/page.tsx` (toggle button)

**Usage:** Click "對比" button in page header. Requires a selected plan with `image_url`.

### Floor Plan Colorization
One-click semantic colorization of room fills based on room type:
- `living_dining` → warm beige (#E8D5B7)
- `master_bedroom` → soft blue (#B8D4E3)
- `bedroom` → mint green (#C8E6C9)
- `kitchen` → tan (#D4C4A8)
- `bathroom` → aqua (#A8D4D4)

**Files:** `engine/colorize.ts`, `components/editor/FloorPlanCanvas.tsx` (`colorizedRooms` prop), `app/3d-design/page.tsx` (toggle button)

**Usage:** Click "上色" button in page header. Works in 2D view and comparison slider.

### GLTF/GLB 3D Export
Export the 3D scene as a standard GLTF/GLB binary file for use in other 3D tools (Blender, Unity, Unreal).

**Files:** `engine/export.ts` (`exportGltf()`), `app/3d-design/page.tsx` (button)

**Usage:** Click "匯出 3D" button in 3D panel header. Requires a loaded scene.

### First-Person Walkthrough
Walk inside the 3D model with WASD/mouse controls (PointerLockControls). Click " walkthrough" in camera presets to enter, Esc to exit.

**Files:** `components/3d/Viewport.tsx` (`PointerLockControls`, walk mode state)

**Usage:** Click " walkthrough" button in camera presets bar. Overlay shows controls hint.

### Volumetric Door/Window Frames
Doors and windows are now 3D geometry (frame + glass panel/door leaf) instead of flat semi-transparent planes.

**Files:** `engine/scene-builder.ts` (`createOpening()`)

### Ceiling Toggle
Optional translucent ceiling plane at wall height. Toggle via checkbox in 3D panel header.

**Files:** `engine/scene-builder.ts` (`createCeiling()`), `components/3d/Viewport.tsx`

### Wall Color Picker
5 wall color presets (白/米/灰/藍/木) shown as clickable circles in the 3D viewport overlay. Overrides wall material color.

**Files:** `components/3d/Viewport.tsx` (`WALL_COLOR_PRESETS`)

### Camera Presets
5 camera position presets: corner, top-down, front, side, and walkthrough. Wired to camera repositioning via custom events.

**Files:** `components/3d/CameraPresets.tsx`, `components/3d/Viewport.tsx` (`CameraController`)

### Style Toggle (Realistic / Clean)
Switch between realistic (shadows, standard materials, warm lighting) and clean (flat lighting, basic materials) rendering modes.

**Files:** `components/3d/StyleToggle.tsx`, `components/3d/Viewport.tsx`, `engine/rendering-styles.ts`

**Usage:** Click "真實感" / "簡潔" in 2D panel header. Applied to 3D viewport lighting and materials.

### Higher-Resolution Procedural Textures
Wood floor, tile, and wall textures bumped from 256-512px to 512-1024px for sharper close-up rendering.

**Files:** `engine/scene-builder.ts` (`createWoodFloorTexture()`, `createTileTexture()`, `createWallTexture()`)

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

# Analyze 嘉匯 block-level units with room details
uv run python scripts/analyze_kaihui_units.py

# Analyze specific unit
uv run python scripts/analyze_kaihui_units.py --unit 1/E

# Dry run (don't save to database)
uv run python scripts/analyze_kaihui_units.py --dry-run
```

### Floor Plan Evaluation
```bash
# Run full evaluation (all estates with ground truth)
uv run python scripts/evaluate_floorplans.py

# Run evaluation for a single estate
uv run python scripts/evaluate_floorplans.py --estate 204

# Run with verbose output
uv run python scripts/evaluate_floorplans.py --verbose

# Export results to JSON
uv run python scripts/evaluate_floorplans.py --output data/evaluation_report.json

# Compare two evaluation runs
uv run python scripts/evaluate_floorplans.py --compare data/evaluation_report.json data/evaluation_report_v2.json

# Generate HTML dashboard from report
uv run python -c "
from scripts.evaluate_floorplans import generate_dashboard
generate_dashboard('data/evaluation_report.json', 'data/evaluation_dashboard.html')
"
```

Evaluation checks (10 heuristics):
| Code | Check | Severity |
|------|-------|----------|
| RC-01 | Room Count Match | CRITICAL |
| RC-02 | Room Name Match | HIGH |
| DM-01 | Dimension Accuracy | HIGH |
| DM-02 | Area Calculation | MEDIUM |
| PS-01 | Position Consistency | HIGH |
| WD-01 | Window Side Match | CRITICAL |
| CP-01 | Compass Direction | CRITICAL |
| CP-02 | Overall Orientation | HIGH |
| BL-01 | Balcony Detection | MEDIUM |
| KT-01 | Kitchen Type | LOW |

See `docs/floorplan-evaluation-guide.md` for full details.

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
2. **KNOWN_ORIENTATIONS** (`agents/building_layouts.py`) → hardcoded overall unit direction per block/unit (from Centanet listings)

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

Example: Block 1, Unit E (overall S):
- 客飯廳 window on bottom → S
- 主人房 window on bottom → S
- 睡房 window on bottom → S

#### Unit Analysis with Room Details
The `scripts/analyze_kaihui_units.py` script analyzes each unit's floor plan and extracts:
- Room names, types, and positions
- Window directions (using confirmed orientations)
- Room dimensions (width/length in mm)
- Room area (in sqft)

Data is stored in `floor_plans.room_details` JSON column:
```json
{
  "rooms": [
    {
      "name": "客飯廳",
      "type": "living_dining",
      "position": "bottom",
      "has_window": true,
      "window_side": "bottom",
      "window_facing": "S",
      "width_mm": 2700,
      "length_mm": 5250,
      "area_sqft": 151
    }
  ]
}
```

Room types: `living_dining`, `master_bedroom`, `bedroom`, `kitchen`, `bathroom`, `balcony`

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
