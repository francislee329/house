"use client";

import { useEffect, useRef, useCallback } from "react";
import { useLayoutStore } from "@/stores/layout-store";
import { getSymbolById } from "@/data/symbol-library";
import { snapToValidPosition } from "@/engine/constraints";
import type { UnitLayout } from "@/engine/types";

interface DragState {
  kind: "room" | "symbol";
  id: string;
  startClientX: number;
  startClientY: number;
  startX: number;
  startY: number;
}

export interface DragGhost {
  x: number;
  y: number;
  w: number;
  h: number;
  valid: boolean;
}

interface EditorInteractionReturn {
  handleMouseDown: (e: React.MouseEvent<SVGSVGElement>) => void;
  handleMouseMove: (e: React.MouseEvent<SVGSVGElement>) => void;
  handleMouseUp: () => void;
}

export function useEditorInteraction(
  layout: UnitLayout,
  svgRef: React.RefObject<SVGSVGElement | null>
): EditorInteractionReturn {
  const dragRef = useRef<DragState | null>(null);

  const updateRoom = useLayoutStore((s) => s.updateRoom);
  const moveRoom = useLayoutStore((s) => s.moveRoom);
  const moveSymbol = useLayoutStore((s) => s.moveSymbol);
  const selectRoom = useLayoutStore((s) => s.selectRoom);
  const selectSymbol = useLayoutStore((s) => s.selectSymbol);
  const clearSelection = useLayoutStore((s) => s.clearSelection);
  const tool = useLayoutStore((s) => s.tool);
  const addSymbol = useLayoutStore((s) => s.addSymbol);
  const addAnnotation = useLayoutStore((s) => s.addAnnotation);
  const setTool = useLayoutStore((s) => s.setTool);
  const deleteRoom = useLayoutStore((s) => s.deleteRoom);
  const removeSymbol = useLayoutStore((s) => s.removeSymbol);
  const removeAnnotation = useLayoutStore((s) => s.removeAnnotation);
  const selectedRoomId = useLayoutStore((s) => s.selectedRoomId);
  const selectedSymbolId = useLayoutStore((s) => s.selectedSymbolId);
  const selectedAnnotationId = useLayoutStore((s) => s.selectedAnnotationId);

  const screenToLayout = useCallback(
    (clientX: number, clientY: number): [number, number] => {
      const svg = svgRef.current;
      if (!svg) return [0, 0];
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const ctm = svg.getScreenCTM();
      if (!ctm) return [0, 0];
      const svgPt = pt.matrixTransform(ctm.inverse());
      const vb = useLayoutStore.getState().viewBounds ?? {
        x: layout.bounds.x - 600,
        y: layout.bounds.y - 600,
        w: Math.max(layout.bounds.w + 1200, 3000),
        h: Math.max(layout.bounds.h + 1200, 3000),
      };
      const flipC = vb.y * 2 + vb.h;
      return [svgPt.x, flipC - svgPt.y];
    },
    [svgRef, layout.bounds]
  );

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (e.button !== 0) return;
      const target = e.target as SVGElement;
      const roomId = target.getAttribute("data-room-id");
      const symbolId = target.getAttribute("data-symbol-id");

      if (tool === "select") {
        if (roomId) {
          selectRoom(roomId);
          const [x, y] = screenToLayout(e.clientX, e.clientY);
          const room = layout.rooms.find((r) => r.id === roomId);
          if (room) {
            dragRef.current = {
              kind: "room",
              id: roomId,
              startClientX: x,
              startClientY: y,
              startX: room.x,
              startY: room.y,
            };
          }
        } else if (symbolId) {
          selectSymbol(symbolId);
          const [x, y] = screenToLayout(e.clientX, e.clientY);
          const sym = useLayoutStore.getState().placedSymbols.find((s) => s.id === symbolId);
          if (sym) {
            dragRef.current = {
              kind: "symbol",
              id: symbolId,
              startClientX: x,
              startClientY: y,
              startX: sym.x,
              startY: sym.y,
            };
          }
        } else {
          clearSelection();
        }
      } else if (tool === "door" || tool === "window" || tool === "stair" || tool === "pillar") {
        const draggingSymbol = (window as any).__draggingSymbol;
        if (draggingSymbol) {
          const [x, y] = screenToLayout(e.clientX, e.clientY);
          const id = `sym-${Date.now()}`;
          addSymbol({
            id,
            symbolId: draggingSymbol.id,
            x: x - draggingSymbol.width_mm / 2,
            y: y - draggingSymbol.height_mm / 2,
            rotation: 0,
          });
          (window as any).__draggingSymbol = null;
          setTool("select");
        }
      } else if (tool === "label" || tool === "text") {
        const [x, y] = screenToLayout(e.clientX, e.clientY);
        const id = `ann-${Date.now()}`;
        addAnnotation({
          id,
          kind: tool === "label" ? "label" : "text",
          x,
          y,
          text: tool === "label" ? "標籤" : "文字",
          fontSize: 120,
        });
        setTool("select");
      }
    },
    [tool, screenToLayout, layout.rooms, selectRoom, selectSymbol, clearSelection, addSymbol, addAnnotation, setTool]
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      const d = dragRef.current;
      if (!d) return;
      const [x, y] = screenToLayout(e.clientX, e.clientY);
      const dx = x - d.startClientX;
      const dy = y - d.startClientY;

      if (d.kind === "room") {
        const targetX = d.startX + dx;
        const targetY = d.startY + dy;
        const valid = snapToValidPosition(layout, d.id, targetX, targetY);
        updateRoom(d.id, {
          x: Math.round(valid.x),
          y: Math.round(valid.y),
        });
      } else if (d.kind === "symbol") {
        moveSymbol(d.id, Math.round(d.startX + dx), Math.round(d.startY + dy));
      }
    },
    [screenToLayout, updateRoom, moveSymbol, layout]
  );

  const handleMouseUp = useCallback(() => {
    dragRef.current = null;
  }, []);

  // ─── Keyboard shortcuts + arrow nudge ───
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.key === "Escape") {
        clearSelection();
        setTool("select");
        return;
      }

      if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedRoomId) deleteRoom(selectedRoomId);
        else if (selectedSymbolId) removeSymbol(selectedSymbolId);
        else if (selectedAnnotationId) removeAnnotation(selectedAnnotationId);
        return;
      }

      // Arrow key nudge (selected room only)
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key) && selectedRoomId) {
        e.preventDefault();
        const step = e.shiftKey ? 1000 : 100; // 1000mm or 100mm
        const dx = e.key === "ArrowRight" ? step : e.key === "ArrowLeft" ? -step : 0;
        const dy = e.key === "ArrowUp" ? step : e.key === "ArrowDown" ? -step : 0;
        moveRoom(selectedRoomId, dx, dy);
        return;
      }

      // Tool shortcuts
      const key = e.key.toLowerCase();
      const shortcuts: Record<string, () => void> = {
        s: () => setTool("select"),
        w: () => setTool("wall"),
        r: () => setTool("room"),
        d: () => setTool("door"),
        n: () => setTool("window"),
        l: () => setTool("label"),
        t: () => setTool("text"),
        m: () => setTool("measure"),
        g: () => useLayoutStore.getState().toggleGrid(),
      };
      shortcuts[key]?.();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    clearSelection,
    setTool,
    selectedRoomId,
    selectedSymbolId,
    selectedAnnotationId,
    deleteRoom,
    removeSymbol,
    removeAnnotation,
    moveRoom,
  ]);

  return { handleMouseDown, handleMouseMove, handleMouseUp };
}
