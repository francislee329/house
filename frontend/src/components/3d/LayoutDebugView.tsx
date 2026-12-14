"use client";

import type { UnitLayout } from "@/engine/types";

const ROOM_FILL: Record<string, string> = {
  living_dining: "#475569",
  master_bedroom: "#0ea5e9",
  bedroom: "#22c55e",
  kitchen: "#f59e0b",
  bathroom: "#a855f7",
  balcony: "#64748b",
  unknown: "#94a3b8",
};

function openingColor(kind: string): string {
  if (kind === "window") return "#38bdf8";
  if (kind === "entrance") return "#fbbf24";
  return "#fb7185";
}

export default function LayoutDebugView({ layout }: { layout: UnitLayout }) {
  const pad = 400;
  const vbX = layout.bounds.x - pad;
  const vbY = layout.bounds.y - pad;
  const vbW = Math.max(layout.bounds.w + pad * 2, 1000);
  const vbH = Math.max(layout.bounds.h + pad * 2, 1000);

  return (
    <div className="rounded-2xl border border-white/10 bg-black/40 overflow-hidden">
      <svg
        viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
        className="w-full h-[min(70vh,720px)] bg-[#070712]"
        role="img"
        aria-label="單位平面 debug"
      >
        <g transform={`translate(0 ${vbY * 2 + vbH}) scale(1 -1)`}>
          {layout.rooms.map((room) => (
            <g key={room.id}>
              <rect
                x={room.x}
                y={room.y}
                width={room.w}
                height={room.h}
                fill={ROOM_FILL[room.type] || ROOM_FILL.unknown}
                fillOpacity={0.35}
                stroke={room.missing_dimensions ? "#f87171" : "rgba(255,255,255,0.7)"}
                strokeWidth={40}
                strokeDasharray={room.missing_dimensions ? "80 40" : undefined}
              />
            </g>
          ))}
          {layout.openings.map((opening, i) => (
            <line
              key={`${opening.kind}-${i}`}
              x1={opening.x1}
              y1={opening.y1}
              x2={opening.x2}
              y2={opening.y2}
              stroke={openingColor(opening.kind)}
              strokeWidth={70}
              strokeLinecap="square"
            />
          ))}
        </g>
        {layout.rooms.map((room) => {
          const cx = room.x + room.w / 2;
          const cy = vbY * 2 + vbH - (room.y + room.h / 2);
          return (
            <text
              key={`label-${room.id}`}
              x={cx}
              y={cy}
              textAnchor="middle"
              fill="white"
              fontSize={Math.min(220, Math.max(120, room.w / 8))}
            >
              {room.name}
            </text>
          );
        })}
      </svg>
      <div className="flex flex-wrap gap-3 px-4 py-3 text-xs text-white/50 border-t border-white/10">
        <span>窗 = 藍</span>
        <span>門 = 紅</span>
        <span>入口 = 黃</span>
        <span>虛線 = 缺尺寸</span>
        <span>
          {Math.round(layout.bounds.w)} × {Math.round(layout.bounds.h)} mm
        </span>
      </div>
    </div>
  );
}
