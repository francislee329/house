"use client";

import { useState } from "react";
import { FURNITURE_CATALOG, type FurnitureDef } from "@/data/furniture-catalog";
import { useDesignStore } from "@/stores/design-store";

const CATEGORIES: { key: FurnitureDef["category"]; label: string }[] = [
  { key: "bed", label: "床" },
  { key: "sofa", label: "梳化" },
  { key: "table", label: "枱" },
  { key: "chair", label: "椅" },
  { key: "wardrobe", label: "櫃" },
  { key: "light", label: "燈" },
];

export default function FurniturePanel() {
  const [activeCategory, setActiveCategory] = useState<FurnitureDef["category"]>("bed");
  const items = useDesignStore((s) => s.items);
  const selectedId = useDesignStore((s) => s.selectedId);
  const removeItem = useDesignStore((s) => s.removeItem);
  const selectItem = useDesignStore((s) => s.selectItem);
  const clearItems = useDesignStore((s) => s.clearItems);

  const filtered = FURNITURE_CATALOG.filter((f) => f.category === activeCategory);
  const selectedItem = items.find((i) => i.id === selectedId);

  return (
    <div className="w-64 bg-white/5 border-l border-white/10 flex flex-col">
      {/* Categories */}
      <div className="flex flex-wrap gap-1 p-2 border-b border-white/10">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.key}
            onClick={() => setActiveCategory(cat.key)}
            className={`text-xs px-2 py-1 rounded ${
              activeCategory === cat.key
                ? "bg-white/20 text-white"
                : "text-white/50 hover:text-white/80"
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Furniture grid */}
      <div className="flex-1 overflow-y-auto p-2">
        <div className="grid grid-cols-2 gap-2">
          {filtered.map((def) => (
            <button
              key={def.id}
              onClick={() => {
                // Add to center of first room (placeholder)
                const id = useDesignStore.getState().addItem(def, 1000, 1000, "living");
                selectItem(id);
              }}
              className="aspect-square rounded-lg border border-white/10 p-2 flex flex-col items-center justify-center gap-1 hover:bg-white/10 transition-colors"
            >
              <div
                className="w-8 h-8 rounded"
                style={{ backgroundColor: def.color }}
              />
              <span className="text-[10px] text-white/70 text-center leading-tight">
                {def.name_zh}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Selected item info */}
      {selectedItem && (
        <div className="p-3 border-t border-white/10 space-y-2">
          <div className="text-xs text-white/80">
            <p className="font-medium">{selectedItem.def.name_zh}</p>
            <p className="text-white/50">
              {selectedItem.def.width}×{selectedItem.def.depth}mm
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => removeItem(selectedItem.id)}
              className="text-xs px-2 py-1 rounded bg-red-500/20 text-red-300 hover:bg-red-500/30"
            >
              刪除
            </button>
            <button
              onClick={() => selectItem(null)}
              className="text-xs px-2 py-1 rounded bg-white/10 text-white/60 hover:bg-white/20"
            >
              取消選擇
            </button>
          </div>
        </div>
      )}

      {/* Clear all */}
      {items.length > 0 && (
        <div className="p-2 border-t border-white/10">
          <button
            onClick={clearItems}
            className="w-full text-xs px-2 py-1 rounded bg-white/5 text-white/50 hover:bg-white/10"
          >
            清除全部 ({items.length})
          </button>
        </div>
      )}
    </div>
  );
}
