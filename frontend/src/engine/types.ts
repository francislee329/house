/** Internal layout units are millimetres until the scene converter. */

export type RoomType =
  | "living_dining"
  | "master_bedroom"
  | "bedroom"
  | "kitchen"
  | "bathroom"
  | "balcony"
  | "unknown";

export type Side = "top" | "bottom" | "left" | "right";

export interface RawRoom {
  name?: string;
  type?: string;
  position?: string;
  has_window?: boolean;
  window_side?: string | null;
  window_facing?: string | null;
  width_mm?: number | string | null;
  length_mm?: number | string | null;
  area_sqft?: number | string | null;
}

export interface NormalizedRoom {
  id: string;
  name: string;
  type: RoomType;
  position: string;
  has_window: boolean;
  window_side: Side | null;
  window_facing: string | null;
  width_mm: number | null;
  length_mm: number | null;
  area_sqft: number | null;
  missing_dimensions: boolean;
}

export interface PlacedRoom {
  id: string;
  name: string;
  type: RoomType;
  x: number;
  y: number;
  w: number;
  h: number;
  window_side: Side | null;
  window_facing: string | null;
  has_window: boolean;
  flipped: boolean;
  missing_dimensions: boolean;
}

export type DiagnosticSeverity = "error" | "warn" | "info";

export interface LayoutDiagnostic {
  severity: DiagnosticSeverity;
  code: string;
  message: string;
  roomId?: string;
}

export interface Opening {
  kind: "window" | "door" | "entrance";
  roomId?: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface WallSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface UnitLayout {
  rooms: PlacedRoom[];
  walls: WallSegment[];
  openings: Opening[];
  bounds: { x: number; y: number; w: number; h: number };
  diagnostics: LayoutDiagnostic[];
  entrance: { x: number; y: number };
}

export interface UnitInput {
  rooms: unknown;
  entrance_position?: string | null;
  overall_orientation?: string | null;
}

// ── Editor types ──

export type EditorTool =
  | "select"
  | "wall"
  | "room"
  | "door"
  | "window"
  | "stair"
  | "pillar"
  | "label"
  | "text"
  | "dimension"
  | "measure";

export interface SymbolDef {
  id: string;
  category: "door" | "window" | "stair" | "pillar";
  name: string;
  nameEn: string;
  width_mm: number;
  height_mm: number;
  svgPath: string;
  snapToWall: boolean;
}

export interface PlacedSymbol {
  id: string;
  symbolId: string;
  x: number;
  y: number;
  rotation: number;
  roomId?: string;
}

export interface Annotation {
  id: string;
  kind: "label" | "text" | "dimension";
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  text: string;
  fontSize?: number;
}
