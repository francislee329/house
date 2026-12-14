import { create } from "zustand";
import { wallForRoom } from "@/engine/layout-assembler";
import type {
  PlacedRoom,
  Opening,
  UnitLayout,
  EditorTool,
  PlacedSymbol,
  Annotation,
} from "@/engine/types";

interface LayoutState {
  rooms: PlacedRoom[];
  openings: Opening[];
  bounds: { x: number; y: number; w: number; h: number };
  selectedRoomId: string | null;
  selectedSymbolId: string | null;
  selectedAnnotationId: string | null;
  entrance: { x: number; y: number };
  isDirty: boolean;

  tool: EditorTool;
  placedSymbols: PlacedSymbol[];
  annotations: Annotation[];
  gridSnap: boolean;
  showMeasurements: boolean;

  // View state (zoom/pan)
  viewBounds: { x: number; y: number; w: number; h: number } | null;
  isPanning: boolean;

  initFromLayout: (layout: UnitLayout) => void;
  selectRoom: (id: string | null) => void;
  selectSymbol: (id: string | null) => void;
  selectAnnotation: (id: string | null) => void;
  clearSelection: () => void;
  updateRoom: (id: string, changes: Partial<PlacedRoom>) => void;
  moveRoom: (id: string, dx: number, dy: number) => void;
  resizeRoom: (id: string, dw: number, dh: number) => void;
  addRoom: (room: Omit<PlacedRoom, "id">) => string;
  deleteRoom: (id: string) => void;
  recalcBounds: () => void;

  setTool: (tool: EditorTool) => void;
  addSymbol: (symbol: PlacedSymbol) => void;
  moveSymbol: (id: string, x: number, y: number) => void;
  updateSymbol: (id: string, changes: Partial<PlacedSymbol>) => void;
  removeSymbol: (id: string) => void;
  addAnnotation: (ann: Annotation) => void;
  updateAnnotation: (id: string, changes: Partial<Annotation>) => void;
  removeAnnotation: (id: string) => void;
  toggleGrid: () => void;
  toggleMeasurements: () => void;

  // View actions
  setViewBounds: (vb: { x: number; y: number; w: number; h: number }) => void;
  zoomTo: (centerX: number, centerY: number, factor: number) => void;
  zoomToFit: (bounds: { x: number; y: number; w: number; h: number }, padding?: number) => void;
  setIsPanning: (v: boolean) => void;
}

let _nextId = 1000;

export const useLayoutStore = create<LayoutState>((set, get) => ({
  rooms: [],
  openings: [],
  bounds: { x: 0, y: 0, w: 10000, h: 10000 },
  selectedRoomId: null,
  selectedSymbolId: null,
  selectedAnnotationId: null,
  entrance: { x: 0, y: 0 },
  isDirty: false,

  tool: "select",
  placedSymbols: [],
  annotations: [],
  gridSnap: true,
  showMeasurements: true,

  // View state
  viewBounds: null,
  isPanning: false,

  initFromLayout: (layout: UnitLayout) =>
    set({
      rooms: layout.rooms.map((r) => ({ ...r })),
      openings: layout.openings.map((o) => ({ ...o })),
      bounds: { ...layout.bounds },
      entrance: { ...layout.entrance },
      selectedRoomId: null,
      selectedSymbolId: null,
      selectedAnnotationId: null,
      isDirty: false,
    }),

  selectRoom: (id) =>
    set({ selectedRoomId: id, selectedSymbolId: null, selectedAnnotationId: null }),

  selectSymbol: (id) =>
    set({ selectedSymbolId: id, selectedRoomId: null, selectedAnnotationId: null }),

  selectAnnotation: (id) =>
    set({ selectedAnnotationId: id, selectedRoomId: null, selectedSymbolId: null }),

  clearSelection: () =>
    set({ selectedRoomId: null, selectedSymbolId: null, selectedAnnotationId: null }),

  updateRoom: (id, changes) =>
    set((s) => ({
      rooms: s.rooms.map((r) => (r.id === id ? { ...r, ...changes } : r)),
      isDirty: true,
    })),

  moveRoom: (id, dx, dy) =>
    set((s) => ({
      rooms: s.rooms.map((r) =>
        r.id === id ? { ...r, x: r.x + dx, y: r.y + dy } : r
      ),
      isDirty: true,
    })),

  resizeRoom: (id, dw, dh) =>
    set((s) => ({
      rooms: s.rooms.map((r) =>
        r.id === id
          ? { ...r, w: Math.max(500, r.w + dw), h: Math.max(500, r.h + dh) }
          : r
      ),
      isDirty: true,
    })),

  addRoom: (room) => {
    const id = `room-${_nextId++}`;
    set((s) => ({
      rooms: [...s.rooms, { ...room, id }],
      isDirty: true,
    }));
    return id;
  },

  deleteRoom: (id) =>
    set((s) => ({
      rooms: s.rooms.filter((r) => r.id !== id),
      openings: s.openings.filter((o) => o.roomId !== id),
      selectedRoomId: s.selectedRoomId === id ? null : s.selectedRoomId,
      isDirty: true,
    })),

  recalcBounds: () =>
    set((s) => {
      if (s.rooms.length === 0) return {};
      let minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity;
      for (const r of s.rooms) {
        minX = Math.min(minX, r.x);
        minY = Math.min(minY, r.y);
        maxX = Math.max(maxX, r.x + r.w);
        maxY = Math.max(maxY, r.y + r.h);
      }
      return {
        bounds: { x: minX, y: minY, w: maxX - minX, h: maxY - minY },
      };
    }),

  setTool: (tool) => set({ tool }),

  addSymbol: (symbol) =>
    set((s) => ({ placedSymbols: [...s.placedSymbols, symbol], isDirty: true })),

  moveSymbol: (id, x, y) =>
    set((s) => ({
      placedSymbols: s.placedSymbols.map((sym) =>
        sym.id === id ? { ...sym, x, y } : sym
      ),
      isDirty: true,
    })),

  updateSymbol: (id, changes) =>
    set((s) => ({
      placedSymbols: s.placedSymbols.map((sym) =>
        sym.id === id ? { ...sym, ...changes } : sym
      ),
      isDirty: true,
    })),

  removeSymbol: (id) =>
    set((s) => ({
      placedSymbols: s.placedSymbols.filter((sym) => sym.id !== id),
      selectedSymbolId: s.selectedSymbolId === id ? null : s.selectedSymbolId,
      isDirty: true,
    })),

  addAnnotation: (ann) =>
    set((s) => ({
      annotations: [...s.annotations, ann],
      isDirty: true,
    })),

  updateAnnotation: (id, changes) =>
    set((s) => ({
      annotations: s.annotations.map((a) =>
        a.id === id ? { ...a, ...changes } : a
      ),
      isDirty: true,
    })),

  removeAnnotation: (id) =>
    set((s) => ({
      annotations: s.annotations.filter((a) => a.id !== id),
      selectedAnnotationId:
        s.selectedAnnotationId === id ? null : s.selectedAnnotationId,
      isDirty: true,
    })),

  toggleGrid: () => set((s) => ({ gridSnap: !s.gridSnap })),
  toggleMeasurements: () =>
    set((s) => ({ showMeasurements: !s.showMeasurements })),

  // View actions
  setViewBounds: (vb) => set({ viewBounds: vb }),

  zoomTo: (centerX, centerY, factor) =>
    set((s) => {
      const vb = s.viewBounds ?? s.bounds;
      const newW = vb.w * factor;
      const newH = vb.h * factor;
      // Keep the point under cursor stationary
      const newX = centerX - (centerX - vb.x) * factor;
      const newY = centerY - (centerY - vb.y) * factor;
      // Clamp zoom: min 2m, max 50m
      if (newW < 2000 || newW > 50000) return {};
      return { viewBounds: { x: newX, y: newY, w: newW, h: newH } };
    }),

  zoomToFit: (bounds, padding = 600) =>
    set({
      viewBounds: {
        x: bounds.x - padding,
        y: bounds.y - padding,
        w: bounds.w + padding * 2,
        h: bounds.h + padding * 2,
      },
    }),

  setIsPanning: (v) => set({ isPanning: v }),
}));

export function roomsToLayout(state: LayoutState): UnitLayout {
  return {
    rooms: state.rooms,
    walls: state.rooms.flatMap((r) => wallForRoom(r)),
    openings: state.openings,
    bounds: state.bounds,
    diagnostics: [],
    entrance: state.entrance,
  };
}
