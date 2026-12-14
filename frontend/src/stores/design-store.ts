import { create } from "zustand";
import type { FurnitureDef } from "@/data/furniture-catalog";

export interface PlacedFurniture {
  id: string;
  def: FurnitureDef;
  x: number; // mm
  y: number; // mm
  rotation: number; // radians
  roomId: string;
}

interface DesignState {
  items: PlacedFurniture[];
  selectedId: string | null;
  style: "realistic" | "clean";

  addItem: (def: FurnitureDef, x: number, y: number, roomId: string) => string;
  removeItem: (id: string) => void;
  updateItem: (id: string, updates: Partial<Pick<PlacedFurniture, "x" | "y" | "rotation">>) => void;
  selectItem: (id: string | null) => void;
  setStyle: (style: "realistic" | "clean") => void;
  clearItems: () => void;
  setItems: (items: PlacedFurniture[]) => void;
}

export const useDesignStore = create<DesignState>((set) => ({
  items: [],
  selectedId: null,
  style: "realistic",

  addItem: (def, x, y, roomId) => {
    const id = `furniture-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    set((state) => ({
      items: [...state.items, { id, def, x, y, rotation: 0, roomId }],
    }));
    return id;
  },

  removeItem: (id) =>
    set((state) => ({
      items: state.items.filter((item) => item.id !== id),
      selectedId: state.selectedId === id ? null : state.selectedId,
    })),

  updateItem: (id, updates) =>
    set((state) => ({
      items: state.items.map((item) => (item.id === id ? { ...item, ...updates } : item)),
    })),

  selectItem: (id) => set({ selectedId: id }),

  setStyle: (style) => set({ style }),

  clearItems: () => set({ items: [], selectedId: null }),

  setItems: (items) => set({ items }),
}));
