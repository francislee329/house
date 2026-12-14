"use client";

import { useState } from "react";
import { SYMBOL_CATEGORIES, getSymbolsByCategory } from "@/data/symbol-library";
import { useLayoutStore } from "@/stores/layout-store";
import type { SymbolDef } from "@/engine/types";

export default function SymbolLibrary() {
  const [activeCategory, setActiveCategory] = useState<SymbolDef["category"]>("door");
  const [collapsed, setCollapsed] = useState(false);
  const setTool = useLayoutStore((s) => s.setTool);
  const tool = useLayoutStore((s) => s.tool);

  const symbols = getSymbolsByCategory(activeCategory);

  const handleDragStart = (symbol: SymbolDef) => {
    const toolMap: Record<string, SymbolDef["category"]> = {
      door: "door",
      window: "window",
      stair: "stair",
      pillar: "pillar",
    };
    setTool(toolMap[symbol.category] || "select");
    // Store selected symbol ID in window for canvas to read
    (window as any).__draggingSymbol = symbol;
  };

  return (
    <div className="border-t bg-white">
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="w-full px-3 py-2 flex items-center justify-between text-xs font-medium text-gray-600 hover:bg-gray-50"
      >
        <span>建築符號</span>
        <span>{collapsed ? "▶" : "▼"}</span>
      </button>
      {!collapsed && (
        <>
          <div className="flex border-b">
            {SYMBOL_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`flex-1 py-1.5 text-xs font-medium transition-colors ${
                  activeCategory === cat.id
                    ? "text-blue-600 border-b-2 border-blue-600"
                    : "text-gray-500 hover:text-gray-700"
                }`}
              >
                {cat.icon} {cat.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1 p-2 max-h-48 overflow-y-auto">
            {symbols.map((sym) => (
              <div
                key={sym.id}
                draggable
                onDragStart={() => handleDragStart(sym)}
                className="border rounded p-2 cursor-grab hover:bg-blue-50 hover:border-blue-300 transition-colors flex flex-col items-center gap-1"
              >
                <svg
                  viewBox={`0 0 ${Math.max(sym.width_mm, sym.height_mm)} ${Math.max(sym.width_mm, sym.height_mm)}`}
                  className="w-12 h-12 text-gray-600"
                >
                  <path
                    d={sym.svgPath}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="15"
                  />
                </svg>
                <span className="text-[11px] text-gray-700 text-center leading-tight">
                  {sym.name}
                </span>
                <span className="text-[11px] text-gray-400">
                  {sym.width_mm}×{sym.height_mm}mm
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
