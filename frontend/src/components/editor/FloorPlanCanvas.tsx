"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useLayoutStore } from "@/stores/layout-store";
import { getSymbolById } from "@/data/symbol-library";
import {
  roomToWallOutlines,
  wallOutlineToPath,
  makeDoorArc,
  makeWindowGap,
  windowGapToPath,
} from "@/engine/wall-geometry";
import type { UnitLayout, PlacedRoom } from "@/engine/types";
import CadDimension from "./CadDimension";

const ROOM_FILL: Record<string, string> = {
  living_dining: "#e0e7ff",
  master_bedroom: "#cffafe",
  bedroom: "#dcfce7",
  kitchen: "#fef9c3",
  bathroom: "#f3e8ff",
  balcony: "#e5e7eb",
  unknown: "#f1f5f9",
};

const ROOM_STROKE: Record<string, string> = {
  living_dining: "#475569",
  master_bedroom: "#06b6d4",
  bedroom: "#22c55e",
  kitchen: "#f59e0b",
  bathroom: "#a855f7",
  balcony: "#64748b",
  unknown: "#94a3b8",
};

interface FloorPlanCanvasProps {
  layout: UnitLayout;
  onMouseDown?: (e: React.MouseEvent<SVGSVGElement>) => void;
  onMouseMove?: (e: React.MouseEvent<SVGSVGElement>) => void;
  onMouseUp?: (e: React.MouseEvent<SVGSVGElement>) => void;
  colorizedRooms?: { id: string; fill: string; stroke: string }[];
}

const FloorPlanCanvas = React.forwardRef<SVGSVGElement, FloorPlanCanvasProps>(
  ({ layout, onMouseDown, onMouseMove, onMouseUp, colorizedRooms }, ref) => {
    const selectedRoomId = useLayoutStore((s) => s.selectedRoomId);
    const selectedSymbolId = useLayoutStore((s) => s.selectedSymbolId);
    const tool = useLayoutStore((s) => s.tool);
    const placedSymbols = useLayoutStore((s) => s.placedSymbols);
    const annotations = useLayoutStore((s) => s.annotations);
    const gridSnap = useLayoutStore((s) => s.gridSnap);
    const showMeasurements = useLayoutStore((s) => s.showMeasurements);
    const viewBounds = useLayoutStore((s) => s.viewBounds);
    const isPanning = useLayoutStore((s) => s.isPanning);
    const setViewBounds = useLayoutStore((s) => s.setViewBounds);
    const zoomTo = useLayoutStore((s) => s.zoomTo);
    const zoomToFit = useLayoutStore((s) => s.zoomToFit);
    const setIsPanning = useLayoutStore((s) => s.setIsPanning);

    const containerRef = useRef<HTMLDivElement>(null);
    const [containerSize, setContainerSize] = useState({ w: 800, h: 600 });
    const panStartRef = useRef<{ x: number; y: number; vbX: number; vbY: number } | null>(null);

    // Current viewBox (from store or fallback to bounds)
    const vb = viewBounds ?? {
      x: layout.bounds.x - 600,
      y: layout.bounds.y - 600,
      w: Math.max(layout.bounds.w + 1200, 3000),
      h: Math.max(layout.bounds.h + 1200, 3000),
    };

    // Track container size for aspect ratio
    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;
      const obs = new ResizeObserver((entries) => {
        const { width, height } = entries[0].contentRect;
        setContainerSize({ w: width, h: height });
      });
      obs.observe(el);
      return () => obs.disconnect();
    }, []);

    // Maintain aspect ratio: adjust viewBox height to match container
    const aspect = containerSize.w / containerSize.h;
    const vbAspect = vb.w / vb.h;
    let adjustedVb = vb;
    if (Math.abs(aspect - vbAspect) > 0.01) {
      if (aspect > vbAspect) {
        // Container is wider → extend width
        const newW = vb.h * aspect;
        adjustedVb = { ...vb, x: vb.x - (newW - vb.w) / 2, w: newW };
      } else {
        // Container is taller → extend height
        const newH = vb.w / aspect;
        adjustedVb = { ...vb, y: vb.y - (newH - vb.h) / 2, h: newH };
      }
    }

    const flipC = adjustedVb.y * 2 + adjustedVb.h;

    // ─── Zoom with scroll wheel ───
    const handleWheel = useCallback(
      (e: React.WheelEvent) => {
        e.preventDefault();
        const svg = (ref as React.RefObject<SVGSVGElement>).current;
        if (!svg) return;

        const pt = svg.createSVGPoint();
        pt.x = e.clientX;
        pt.y = e.clientY;
        const ctm = svg.getScreenCTM();
        if (!ctm) return;
        const svgPt = pt.matrixTransform(ctm.inverse());
        const layoutX = svgPt.x;
        const layoutY = flipC - svgPt.y;

        const factor = e.deltaY > 0 ? 1.1 : 1 / 1.1;
        zoomTo(layoutX, layoutY, factor);
      },
      [ref, flipC, zoomTo]
    );

    // ─── Pan with Space+drag or middle-mouse ───
    const handleMouseDown = useCallback(
      (e: React.MouseEvent<SVGSVGElement>) => {
        // Middle mouse button → pan
        if (e.button === 1) {
          e.preventDefault();
          panStartRef.current = { x: e.clientX, y: e.clientY, vbX: adjustedVb.x, vbY: adjustedVb.y };
          setIsPanning(true);
          return;
        }

        // Space key held → pan
        if ((window as any).__spaceHeld) {
          panStartRef.current = { x: e.clientX, y: e.clientY, vbX: adjustedVb.x, vbY: adjustedVb.y };
          setIsPanning(true);
          return;
        }

        onMouseDown?.(e);
      },
      [adjustedVb, setIsPanning, onMouseDown]
    );

    const handleMouseMove = useCallback(
      (e: React.MouseEvent<SVGSVGElement>) => {
        if (panStartRef.current) {
          const dx = e.clientX - panStartRef.current.x;
          const dy = e.clientY - panStartRef.current.y;
          // Convert screen pixels to layout units
          const scale = adjustedVb.w / containerSize.w;
          setViewBounds({
            x: panStartRef.current.vbX - dx * scale,
            y: panStartRef.current.vbY - dy * scale,
            w: adjustedVb.w,
            h: adjustedVb.h,
          });
          return;
        }

        onMouseMove?.(e);
      },
      [adjustedVb, containerSize.w, setViewBounds, onMouseMove]
    );

    const handleMouseUp = useCallback(
      (e: React.MouseEvent<SVGSVGElement>) => {
        if (panStartRef.current) {
          panStartRef.current = null;
          setIsPanning(false);
          return;
        }

        onMouseUp?.(e);
      },
      [setIsPanning, onMouseUp]
    );

    // Double-click → zoom to fit
    const handleDoubleClick = useCallback(() => {
      zoomToFit(layout.bounds);
    }, [layout.bounds, zoomToFit]);

    // ─── Space key tracking ───
    useEffect(() => {
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.code === "Space" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
          e.preventDefault();
          (window as any).__spaceHeld = true;
        }
      };
      const onKeyUp = (e: KeyboardEvent) => {
        if (e.code === "Space") {
          (window as any).__spaceHeld = false;
        }
      };
      window.addEventListener("keydown", onKeyDown);
      window.addEventListener("keyup", onKeyUp);
      return () => {
        window.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("keyup", onKeyUp);
      };
    }, []);

    // ─── Zoom controls ───
    const zoomLevel = Math.round((layout.bounds.w / vb.w) * 100);

    const handleZoomIn = () => {
      const cx = adjustedVb.x + adjustedVb.w / 2;
      const cy = adjustedVb.y + adjustedVb.h / 2;
      zoomTo(cx, cy, 0.8);
    };

    const handleZoomOut = () => {
      const cx = adjustedVb.x + adjustedVb.w / 2;
      const cy = adjustedVb.y + adjustedVb.h / 2;
      zoomTo(cx, cy, 1.25);
    };

    const handleFitAll = () => zoomToFit(layout.bounds);

    // ─── Compute snap lines (for selected room) ───
    const [snapLines, setSnapLines] = useState<{ x1: number; y1: number; x2: number; y2: number }[]>([]);

    // ─── Compute live dimensions (for selected room) ───
    const selectedRoom = selectedRoomId ? layout.rooms.find((r) => r.id === selectedRoomId) : null;

    // ─── Computed values ───
    const wallOutlines = layout.rooms.flatMap((room) => roomToWallOutlines(room));
    const doorArcs = layout.openings
      .filter((o) => o.kind === "door" || o.kind === "entrance")
      .map((o) => ({ opening: o, arc: makeDoorArc(o) }))
      .filter((d) => d.arc !== null);
    const windowGaps = layout.openings
      .filter((o) => o.kind === "window")
      .map((o) => ({ opening: o, gap: makeWindowGap(o) }))
      .filter((w) => w.gap !== null);

    // ─── Minimap ───
    const minimapScale = 120 / Math.max(layout.bounds.w, layout.bounds.h, 1);
    const minimapW = layout.bounds.w * minimapScale;
    const minimapH = layout.bounds.h * minimapScale;
    const viewportX = (adjustedVb.x - layout.bounds.x) * minimapScale;
    const viewportY = (adjustedVb.y - layout.bounds.y) * minimapScale;
    const viewportW = adjustedVb.w * minimapScale;
    const viewportH = adjustedVb.h * minimapScale;

    return (
      <div ref={containerRef} className="w-full h-full relative overflow-hidden bg-white">
        {/* ═══ Main SVG ═══ */}
        <svg
          ref={ref}
          viewBox={`${adjustedVb.x} ${adjustedVb.y} ${adjustedVb.w} ${adjustedVb.h}`}
          className="w-full h-full"
          style={{ cursor: isPanning ? "grabbing" : (window as any).__spaceHeld ? "grab" : getCursor() }}
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onDoubleClick={handleDoubleClick}
        >
          <defs>
            <pattern id="grid" width="1000" height="1000" patternUnits="userSpaceOnUse">
              <path d="M 1000 0 L 0 0 0 1000" fill="none" stroke="#e5e7eb" strokeWidth="2" />
            </pattern>
          </defs>

          {/* Grid */}
          {gridSnap && (
            <rect x={adjustedVb.x} y={adjustedVb.y} width={adjustedVb.w} height={adjustedVb.h} fill="url(#grid)" />
          )}

          <g transform={`translate(0 ${flipC}) scale(1 -1)`}>
            {/* Room fills */}
            <g id="layer-fills">
              {layout.rooms.map((room) => {
                const colorized = colorizedRooms?.find((c) => c.id === room.id);
                const fill = colorized?.fill ?? ROOM_FILL[room.type] ?? ROOM_FILL.unknown;
                const stroke = colorized?.stroke ?? ROOM_STROKE[room.type] ?? ROOM_STROKE.unknown;
                return (
                  <rect
                    key={`fill-${room.id}`}
                    x={room.x} y={room.y} width={room.w} height={room.h}
                    fill={fill}
                    fillOpacity={room.id === selectedRoomId ? 0.7 : 0.4}
                    stroke={room.id === selectedRoomId ? "#3b82f6" : (colorized ? stroke : "none")}
                    strokeWidth={room.id === selectedRoomId ? 40 : (colorized ? 15 : 0)}
                    data-room-id={room.id}
                    style={{ cursor: tool === "select" ? "grab" : "crosshair" }}
                  />
                );
              })}
            </g>

            {/* Walls */}
            <g id="layer-walls">
              {wallOutlines.map((outline, i) => {
                const path = wallOutlineToPath(outline);
                if (!path) return null;
                return (
                  <path
                    key={`wall-${i}`}
                    d={path}
                    fill={outline.isOuter ? "#1e293b" : "#475569"}
                    fillOpacity={0.7}
                    stroke="#0f172a"
                    strokeWidth={20}
                    strokeLinejoin="round"
                  />
                );
              })}
            </g>

            {/* Openings */}
            <g id="layer-openings">
              {doorArcs.map(({ opening, arc }, i) => {
                if (!arc) return null;
                return (
                  <g key={`door-${i}`}>
                    <path d={arc.leafPath} fill="none" stroke="#1e40af" strokeWidth={25} strokeLinecap="round" />
                    <path d={arc.arcPath} fill="none" stroke="#1e40af" strokeWidth={15} strokeDasharray="60 40" />
                    <circle cx={arc.hinge[0]} cy={arc.hinge[1]} r={40} fill="#1e40af" />
                  </g>
                );
              })}
              {windowGaps.map(({ opening, gap }, i) => {
                if (!gap) return null;
                return (
                  <g key={`window-${i}`}>
                    <line x1={gap.start[0]} y1={gap.start[1]} x2={gap.end[0]} y2={gap.end[1]} stroke="white" strokeWidth={120} />
                    <path d={windowGapToPath(gap)} fill="none" stroke="#0ea5e9" strokeWidth={20} />
                  </g>
                );
              })}
            </g>

            {/* Symbols */}
            <g id="layer-symbols">
              {placedSymbols.map((sym) => {
                const def = getSymbolById(sym.symbolId);
                if (!def) return null;
                return (
                  <g
                    key={sym.id}
                    transform={`translate(${sym.x}, ${sym.y}) rotate(${sym.rotation}, ${def.width_mm / 2}, ${def.height_mm / 2})`}
                    data-symbol-id={sym.id}
                    style={{ cursor: tool === "select" ? "move" : "default" }}
                  >
                    <rect x={0} y={0} width={def.width_mm} height={def.height_mm}
                      fill={sym.id === selectedSymbolId ? "#fbbf24" : "#ffffff"}
                      fillOpacity={0.8}
                      stroke={sym.id === selectedSymbolId ? "#ef4444" : "#374151"}
                      strokeWidth={sym.id === selectedSymbolId ? 40 : 20} />
                    <text x={def.width_mm / 2} y={def.height_mm / 2}
                      textAnchor="middle" dominantBaseline="central"
                      fill="#374151" fontSize={Math.min(def.width_mm, def.height_mm) * 0.25}>
                      {def.name}
                    </text>
                  </g>
                );
              })}
            </g>

            {/* Snap lines */}
            <g id="layer-snap" style={{ pointerEvents: "none" }}>
              {snapLines.map((line, i) => (
                <line key={`snap-${i}`}
                  x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2}
                  stroke="#3b82f6" strokeWidth={8} strokeDasharray="80 40" />
              ))}
            </g>
          </g>

          {/* Room labels */}
          <g id="layer-labels">
            {layout.rooms.map((room) => (
              <text key={`label-${room.id}`}
                x={room.x + room.w / 2} y={flipC - (room.y + room.h / 2)}
                textAnchor="middle" dominantBaseline="central"
                fill="#1e293b" fontSize={Math.min(240, Math.max(140, room.w / 8))}
                fontWeight="bold" style={{ pointerEvents: "none" }}>
                {room.name}
              </text>
            ))}
          </g>

          {/* Dimensions */}
          {showMeasurements && (
            <g id="layer-dims">
              {layout.rooms.map((room) => (
                <React.Fragment key={`dim-${room.id}`}>
                  <CadDimension x1={room.x} y1={room.y + room.h} x2={room.x + room.w} y2={room.y + room.h} offset={200} label={`${Math.round(room.w)}`} />
                  <CadDimension x1={room.x} y1={room.y} x2={room.x} y2={room.y + room.h} offset={200} label={`${Math.round(room.h)}`} />
                </React.Fragment>
              ))}
            </g>
          )}

          {/* Annotations */}
          <g id="layer-annotations">
            {annotations.map((ann) => {
              if (ann.kind === "dimension" && ann.x2 !== undefined && ann.y2 !== undefined) {
                return <CadDimension key={ann.id} x1={ann.x} y1={ann.y} x2={ann.x2} y2={ann.y2} offset={150} label={ann.text} />;
              }
              return (
                <text key={ann.id} x={ann.x} y={ann.y} fill="#374151" fontSize={ann.fontSize || 120} style={{ pointerEvents: "none" }}>
                  {ann.text}
                </text>
              );
            })}
          </g>
        </svg>

        {/* ═══ Zoom Controls ═══ */}
        <div className="absolute bottom-4 left-4 flex flex-col items-center gap-1 bg-white rounded-lg shadow-lg border border-gray-200 p-1">
          <button onClick={handleZoomIn} className="w-8 h-8 flex items-center justify-center text-gray-600 hover:bg-gray-100 rounded text-lg font-bold" title="放大">+</button>
          <div className="text-[10px] text-gray-500 font-mono">{zoomLevel}%</div>
          <button onClick={handleZoomOut} className="w-8 h-8 flex items-center justify-center text-gray-600 hover:bg-gray-100 rounded text-lg font-bold" title="縮小">−</button>
          <div className="border-t border-gray-200 w-6 my-0.5" />
          <button onClick={handleFitAll} className="w-8 h-8 flex items-center justify-center text-gray-600 hover:bg-gray-100 rounded text-xs" title="適配畫面">⊞</button>
        </div>

        {/* ═══ Minimap ═══ */}
        <div className="absolute bottom-4 right-4 bg-white rounded-lg shadow-lg border border-gray-200 p-2" style={{ width: minimapW + 16, height: minimapH + 16 }}>
          <svg width={minimapW} height={minimapH} viewBox={`${layout.bounds.x - 200} ${layout.bounds.y - 200} ${layout.bounds.w + 400} ${layout.bounds.h + 400}`}>
            <rect x={layout.bounds.x - 200} y={layout.bounds.y - 200} width={layout.bounds.w + 400} height={layout.bounds.h + 400} fill="#f8fafc" />
            {layout.rooms.map((room) => (
              <rect key={`mini-${room.id}`}
                x={room.x} y={room.y} width={room.w} height={room.h}
                fill={room.id === selectedRoomId ? "#3b82f6" : "#cbd5e1"}
                stroke="#94a3b8" strokeWidth={30} />
            ))}
            {/* Viewport rectangle */}
            <rect
              x={adjustedVb.x} y={adjustedVb.y} width={adjustedVb.w} height={adjustedVb.h}
              fill="none" stroke="#ef4444" strokeWidth={40} strokeDasharray="200 100" />
          </svg>
        </div>

        {/* ═══ Coordinates display ═══ */}
        {selectedRoom && (
          <div className="absolute top-2 left-2 bg-white/90 rounded px-2 py-1 text-xs text-gray-600 font-mono shadow">
            {selectedRoom.name}: {Math.round(selectedRoom.w)}×{Math.round(selectedRoom.h)}mm
            @ ({Math.round(selectedRoom.x)}, {Math.round(selectedRoom.y)})
          </div>
        )}
      </div>
    );
  }
);

FloorPlanCanvas.displayName = "FloorPlanCanvas";
export default FloorPlanCanvas;

function getCursor(): string {
  if ((window as any).__spaceHeld) return "grab";
  const tool = useLayoutStore.getState().tool;
  if (tool === "select") return "default";
  if (tool === "room") return "crosshair";
  if (tool === "wall") return "crosshair";
  return "copy";
}
