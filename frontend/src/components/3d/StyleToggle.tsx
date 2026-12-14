"use client";

import { useDesignStore } from "@/stores/design-store";

export default function StyleToggle() {
  const style = useDesignStore((s) => s.style);
  const setStyle = useDesignStore((s) => s.setStyle);

  return (
    <div className="flex items-center gap-1">
      <span className="text-xs text-gray-500">風格：</span>
      <button
        onClick={() => setStyle("realistic")}
        className={`text-xs px-2 py-1 rounded ${
          style === "realistic"
            ? "bg-gray-200 text-gray-800"
            : "text-gray-500 hover:text-gray-800 hover:bg-gray-100"
        }`}
      >
        真實感
      </button>
      <button
        onClick={() => setStyle("clean")}
        className={`text-xs px-2 py-1 rounded ${
          style === "clean"
            ? "bg-gray-200 text-gray-800"
            : "text-gray-500 hover:text-gray-800 hover:bg-gray-100"
        }`}
      >
        簡潔
      </button>
    </div>
  );
}
