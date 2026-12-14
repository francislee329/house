# 3D Floor Plan Visualization & Interior Design System

## Goal
Build an interactive 3D interior design system that:
1. Converts existing floor plan data (`room_details`) into 3D scenes
2. Provides a furniture library for drag-and-drop placement
3. Supports one-click auto-furnishing with recommended placement
4. Offers two rendering styles (realistic PBR + clean/minimal)
5. Supports user-uploaded 3D models (GLB/OBJ)

## Tech Stack
| Layer | Technology | Version |
|-------|-----------|---------|
| 3D Engine | Three.js | r181+ |
| React Integration | @react-three/fiber | v9 (React 19) |
| Helpers | @react-three/drei | latest |
| State Management | Zustand | v5 |
| UI Components | shadcn/ui + Radix UI | latest |
| Styling | Tailwind CSS v4 | latest |

## Architecture

### Data Flow (revised 2026-09-01)
```
room_details (DB, qualitative)
  → normalizeRooms
  → assembleLayout (2D mm AABBs + diagnostics)
  → SceneBuilder (mm→m, wall segments, no CSG)
  → R3F Renderer
```

Raw `room_details` has **no world coordinates**. SceneBuilder must consume `UnitLayout`, never isolated rooms at the origin.

### Core Components

#### 1. SceneBuilder (`src/engine/scene-builder.ts`)
Converts `room_details` JSON to Three.js geometry:
- **Walls**: Extruded from room boundaries using `width_mm` × `length_mm`
- **Floors**: Plane geometry per room with material
- **Windows**: Cutouts in walls based on `window_side`
- **Doors**: Openings based on room positions

Input: `RoomDetail[]` from API
Output: `THREE.Group` with wall/floor/window meshes

#### 2. FurnitureCatalog (`src/data/furniture-catalog.ts`)
Pre-built furniture definitions:
```typescript
interface FurnitureDef {
  id: string;
  name: string;
  name_zh: string;
  category: 'bed' | 'sofa' | 'table' | 'chair' | 'wardrobe' | 'storage' | 'light';
  width_mm: number;
  depth_mm: number;
  height_mm: number;
  model_url?: string; // GLB/OBJ for custom models
  color: string;
  thumbnail: string;
}
```

Initial catalog (20-30 items):
- **Bedrooms**: Single bed, double bed, queen bed, bedside table, wardrobe, dresser
- **Living Room**: 2-seater sofa, 3-seater sofa, coffee table, TV cabinet, bookshelf
- **Dining**: Dining table (4-seat), dining table (6-seat), dining chair
- **Study**: Desk, office chair, bookshelf
- **Lighting**: Floor lamp, table lamp, ceiling light

#### 3. AutoFurnisher (`src/engine/auto-furnisher.ts`)
Rule + constraint based placement engine:

**Rules** (by room type):
```typescript
const PLACEMENT_RULES: Record<string, FurnitureRule[]> = {
  'master_bedroom': [
    { type: 'bed', priority: 1, position: 'center-wall', wall: 'opposite-door' },
    { type: 'wardrobe', priority: 2, position: 'side-wall' },
    { type: 'bedside_table', priority: 3, position: 'both-sides-of-bed' },
  ],
  'bedroom': [
    { type: 'bed', priority: 1, position: 'center-wall' },
    { type: 'wardrobe', priority: 2, position: 'side-wall' },
  ],
  'living_dining': [
    { type: 'sofa', priority: 1, position: 'facing-window' },
    { type: 'coffee_table', priority: 2, position: 'in-front-of-sofa' },
    { type: 'tv_cabinet', priority: 3, position: 'opposite-sofa' },
  ],
  'kitchen': [], // No furniture, just cabinets
  'bathroom': [], // No furniture
};
```

**Constraints**:
- AABB collision detection (no overlapping)
- Keep window areas clear (light access)
- Leave door swing space
- Maintain walkway widths (≥800mm)
- Wall proximity (furniture within 50mm of wall)

#### 4. RenderingStyles (`src/engine/rendering-styles.ts`)
Two切换 styles:

**Realistic (PBR)**:
- Physically-based materials
- Shadow mapping
- Ambient occlusion
- Environment lighting
- Reflection probes

**Clean/Minimal**:
- Flat colors
- No shadows
- Edge outlines
- Simplified materials
- Grid overlay

#### 5. ModelLoader (`src/engine/model-loader.ts`)
Handles user-uploaded 3D models:
- Support GLB/GLTF format
- Support OBJ + MTL format
- Auto-scale to real-world dimensions
- Center pivot point
- Cache loaded models

### Frontend Components

#### 3D Viewer Page (`src/app/3d-design/page.tsx`)
Main design interface:
```
┌─────────────────────────────────────────────┐
│  Toolbar: [Style Toggle] [Auto Furnish] [Export]  │
├──────────────────────┬──────────────────────┤
│                      │                      │
│   3D Viewport        │   Furniture Panel    │
│   (React Three Fiber)│   (Catalog + Props)  │
│                      │                      │
├──────────────────────┴──────────────────────┤
│  Status Bar: [Unit Info] [Camera Controls]  │
└─────────────────────────────────────────────┘
```

#### Unit Selector (`src/components/3d/UnitSelector.tsx`)
- Dropdown to select estate → block → flat
- Loads `room_details` from API
- Shows unit stats (area, rooms, orientation)

#### Furniture Panel (`src/components/3d/FurniturePanel.tsx`)
- Tabbed interface: Built-in | Custom Upload
- Grid of furniture thumbnails
- Drag-to-place interaction
- Property editor (position, rotation, scale)

#### Viewport (`src/components/3d/Viewport.tsx`)
- R3F Canvas with orbit controls
- First-person walkthrough mode (WASD)
- Dollhouse view (orbit)
- Top-down view
- Camera presets

## File Structure
```
frontend/src/
├── app/
│   └── 3d-design/
│       └── page.tsx              # Main 3D design page
├── components/
│   └── 3d/
│       ├── Viewport.tsx          # R3F Canvas + controls
│       ├── UnitSelector.tsx      # Estate/block/flat picker
│       ├── FurniturePanel.tsx    # Furniture catalog UI
│       ├── FurnitureItem.tsx     # Individual furniture piece
│       ├── PropertyEditor.tsx    # Selected item properties
│       └── StyleToggle.tsx       # Realistic/Clean switch
├── engine/
│   ├── scene-builder.ts          # room_details → Three.js scene
│   ├── auto-furnisher.ts         # Rule + constraint placement
│   ├── rendering-styles.ts       # PBR/Clean material switching
│   ├── collision.ts              # AABB collision detection
│   ├── model-loader.ts           # GLB/OBJ loading
│   └── constraints.ts            # Placement constraint engine
├── data/
│   ├── furniture-catalog.ts      # Built-in furniture definitions
│   └── placement-rules.ts        # Room type placement rules
└── stores/
    └── design-store.ts           # Zustand store for design state
```

## API Changes

### New Endpoint: Get 3D Scene Data
```
GET /api/floor-plans/{id}/scene
```
Returns:
```json
{
  "rooms": [
    {
      "name": "客飯廳",
      "type": "living_dining",
      "bounds": { "x": 0, "y": 0, "z": 0, "width": 5.25, "depth": 2.7, "height": 2.8 },
      "windows": [{ "side": "bottom", "facing": "S", "width": 1.5, "height": 1.2 }],
      "doors": [{ "side": "left", "width": 0.9, "height": 2.1 }]
    }
  ],
  "orientation": "S",
  "total_area_sqft": 520
}
```

## Implementation Phases

### Phase 1: Core 3D Engine (3-4 days)
- [ ] Set up Three.js + R3F + Drei dependencies
- [ ] Build `scene-builder.ts` (room_details → geometry)
- [ ] Create basic viewport with orbit controls
- [ ] Test with real 嘉匯 unit data

### Phase 2: Furniture System (3-4 days)
- [ ] Create furniture catalog (20-30 items)
- [ ] Build drag-and-drop placement
- [ ] Implement AABB collision detection
- [ ] Add furniture property editor

### Phase 3: Auto-Furnishing (2-3 days)
- [ ] Define placement rules by room type
- [ ] Build constraint engine
- [ ] Implement one-click auto-furnish
- [ ] Test with different unit types

### Phase 4: Rendering Styles (2-3 days)
- [ ] Implement PBR materials + lighting
- [ ] Implement clean/minimal style
- [ ] Add style toggle UI
- [ ] Optimize performance

### Phase 5: Advanced Features (3-4 days)
- [ ] First-person walkthrough mode
- [ ] User model upload (GLB/OBJ)
- [ ] Export design (GLB/PNG)
- [ ] Save/load designs (localStorage)

## Furniture Models
Initial built-in furniture (no external models needed - use procedural geometry):

| Item | Dimensions (mm) | Color |
|------|-----------------|-------|
| Single Bed | 900 × 1900 × 450 | #8B4513 |
| Double Bed | 1350 × 1900 × 450 | #8B4513 |
| Queen Bed | 1500 × 2000 × 450 | #8B4513 |
| Bedside Table | 400 × 400 × 500 | #A0522D |
| 2-Seater Sofa | 1500 × 800 × 750 | #4A90A4 |
| 3-Seater Sofa | 2100 × 800 × 750 | #4A90A4 |
| Coffee Table | 1000 × 500 × 400 | #DEB887 |
| Dining Table (4) | 1200 × 800 × 750 | #DEB887 |
| Dining Table (6) | 1800 × 900 × 750 | #DEB887 |
| Office Desk | 1200 × 600 × 750 | #A0522D |
| Wardrobe | 1800 × 600 × 2000 | #8B4513 |
| TV Cabinet | 1600 × 400 × 500 | #696969 |
| Bookshelf | 800 × 300 × 1800 | #8B4513 |
| Floor Lamp | 300 × 300 × 1500 | #FFD700 |
| Office Chair | 600 × 600 × 900 | #2F4F4F |

## Success Criteria
1. Load any unit's `room_details` → render accurate 3D room in <2 seconds
2. Auto-furnish places furniture without overlaps in <1 second
3. Smooth 60fps interaction with 50+ furniture items
4. Style toggle works instantly without re-rendering geometry
5. User can upload and place custom GLB models

## Out of Scope (Future)
- Multi-floor support
- Real-time collaboration
- Photo-realistic rendering (ray tracing)
- Material/texture library (beyond basic colors)
- Measurement tools
- Cost estimation
