"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import EditorToolbar from "@/components/editor/EditorToolbar";
import SymbolLibrary from "@/components/editor/SymbolLibrary";
import PropertyPanel from "@/components/editor/PropertyPanel";
import FloorPlanCanvas from "@/components/editor/FloorPlanCanvas";
import { useEditorInteraction } from "@/components/editor/useEditorInteraction";
import StyleToggle from "@/components/3d/StyleToggle";
import CameraPresets from "@/components/3d/CameraPresets";
import UnitSelector from "@/components/3d/UnitSelector";
import { assessLayoutConfidence } from "@/engine/confidence";
import { KAIHUI_1E_WRAPPED } from "@/engine/fixtures/kaihui-1e";
import { assembleLayout, layoutHasErrors } from "@/engine/layout-assembler";
import { api, FloorPlan } from "@/lib/api";
import { useDesignStore } from "@/stores/design-store";
import { useLayoutStore, roomsToLayout } from "@/stores/layout-store";
import { exportSvg, exportGltf } from "@/engine/export";
import { getColorizedRooms } from "@/engine/colorize";
import ComparisonSlider from "@/components/editor/ComparisonSlider";
import * as THREE from "three";

const DEFAULT_ESTATE_ID = 204;

const Viewport3D = dynamic(() => import("@/components/3d/Viewport"), {
  ssr: false,
  loading: () => (
    <div className="h-96 bg-white/5 rounded-xl flex items-center justify-center text-white/50">
      載入 3D 場景中...
    </div>
  ),
});

type ViewMode = "split" | "2d" | "3d";

function roomPayload(plan: FloorPlan | null) {
  if (!plan?.room_details) return KAIHUI_1E_WRAPPED;
  return plan.room_details;
}

export default function DesignPage() {
  const [plans, setPlans] = useState<FloorPlan[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [useFixture, setUseFixture] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>("split");
  const [showCeiling, setShowCeiling] = useState(false);
  const [sceneGroup, setSceneGroup] = useState<THREE.Group | null>(null);
  const [showComparison, setShowComparison] = useState(false);
  const [colorized, setColorized] = useState(false);

  const svgRef = useRef<SVGSVGElement>(null);

  const style = useDesignStore((s) => s.style);
  const initFromLayout = useLayoutStore((s) => s.initFromLayout);
  const layoutStoreRooms = useLayoutStore((s) => s.rooms);
  const layoutStoreOpenings = useLayoutStore((s) => s.openings);
  const layoutStoreBounds = useLayoutStore((s) => s.bounds);
  const layoutStoreEntrance = useLayoutStore((s) => s.entrance);
  const zoomToFit = useLayoutStore((s) => s.zoomToFit);

  useEffect(() => {
    let cancelled = false;
    api
      .getFloorPlans(DEFAULT_ESTATE_ID)
      .then((res) => {
        if (cancelled) return;
        const list = res.floor_plans || [];
        setPlans(list);
        const first = list.find((p) => p.room_details);
        if (first) {
          setSelectedId(first.id);
          setUseFixture(false);
        }
      })
      .catch(() => {
        if (!cancelled) setError("無法連接 API，改用 嘉匯 1/E fixture debug");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selected = plans.find((p) => p.id === selectedId) ?? null;
  const floorPlanImageUrl = selected?.image_url ? `/api/floor-plans/image/${selected.image_url}` : null;

  const dbLayout = useMemo(
    () =>
      assembleLayout({
        rooms: useFixture ? KAIHUI_1E_WRAPPED : roomPayload(selected),
        overall_orientation: selected?.overall_orientation,
      }),
    [selected, useFixture]
  );

  useEffect(() => {
    initFromLayout(dbLayout);
  }, [dbLayout, initFromLayout]);

  const liveLayout = useMemo(
    () =>
      roomsToLayout({
        rooms: layoutStoreRooms,
        openings: layoutStoreOpenings,
        bounds: layoutStoreBounds,
        entrance: layoutStoreEntrance,
      } as any),
    [layoutStoreRooms, layoutStoreOpenings, layoutStoreBounds, layoutStoreEntrance]
  );

  const confidence = useMemo(() => assessLayoutConfidence(liveLayout), [liveLayout]);
  const errors = liveLayout.diagnostics.filter((d) => d.severity === "error");
  const colorizedRooms = useMemo(() => getColorizedRooms(liveLayout.rooms), [liveLayout.rooms]);

  const { handleMouseDown, handleMouseMove, handleMouseUp } = useEditorInteraction(
    liveLayout,
    svgRef
  );

  // Zoom to fit when entering 2D full-screen
  useEffect(() => {
    if (viewMode === "2d") {
      zoomToFit(liveLayout.bounds);
    }
  }, [viewMode, liveLayout.bounds, zoomToFit]);

  const cycleViewMode = () => {
    setViewMode((m) => (m === "split" ? "2d" : m === "2d" ? "3d" : "split"));
  };

  const viewModeLabel = viewMode === "split" ? "分割" : viewMode === "2d" ? "2D 全屏" : "3D 全屏";

  const handleCameraPreset = useCallback((preset: string) => {
    // Camera presets are handled via a custom event that Viewport listens to
    window.dispatchEvent(new CustomEvent("camera-preset", { detail: preset }));
  }, []);

  const handleExportGltf = useCallback(() => {
    if (sceneGroup) {
      exportGltf(sceneGroup, "floor-plan-3d.glb", true);
    }
  }, [sceneGroup]);

  const handleSceneReady = useCallback((group: THREE.Group | null) => {
    setSceneGroup(group);
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white/90">3D 平面圖設計</h1>
          <p className="text-sm text-white/60 mt-1">
            左邊 2D 編輯，右邊 3D 即時更新。拖拽房間移動，從符號庫拖入建築元素。
          </p>
        </div>
        <button
          onClick={cycleViewMode}
          className="px-3 py-1.5 text-sm bg-white/10 hover:bg-white/20 text-white/70 rounded-lg transition-colors flex items-center gap-2"
        >
          {viewModeLabel}
          <span className="text-xs text-white/60">
            {viewMode === "split" ? "↔" : viewMode === "2d" ? "▣" : "◉"}
          </span>
        </button>
        <button
          onClick={() => setShowComparison(!showComparison)}
          className={`px-3 py-1.5 text-sm rounded-lg transition-colors flex items-center gap-2 ${
            showComparison
              ? "bg-blue-500/80 text-white"
              : "bg-white/10 hover:bg-white/20 text-white/70"
          }`}
        >
          對比
          <span className="text-xs">⇔</span>
        </button>
        <button
          onClick={() => setColorized(!colorized)}
          className={`px-3 py-1.5 text-sm rounded-lg transition-colors flex items-center gap-2 ${
            colorized
              ? "bg-emerald-500/80 text-white"
              : "bg-white/10 hover:bg-white/20 text-white/70"
          }`}
        >
          上色
        </button>
      </div>

      <div className="flex flex-wrap gap-4 items-center">
        <UnitSelector
          plans={plans}
          selectedId={selectedId}
          onChange={(id) => {
            setSelectedId(id);
            setUseFixture(false);
          }}
        />
        <label className="flex items-center gap-2 text-sm text-white/60">
          <input
            type="checkbox"
            checked={useFixture}
            onChange={(e) => setUseFixture(e.target.checked)}
          />
          用 嘉匯 1/E fixture
        </label>
        <span
          className={`text-xs px-2 py-1 rounded-md ${
            layoutHasErrors(liveLayout)
              ? "bg-red-500/20 text-red-300"
              : "bg-emerald-500/20 text-emerald-300"
          }`}
        >
          {layoutHasErrors(liveLayout) ? `${errors.length} 個錯誤` : "組裝通過"}
        </span>
        <span
          className={`text-xs px-2 py-1 rounded-md ${
            confidence.score >= 80
              ? "bg-blue-500/20 text-blue-300"
              : confidence.score >= 50
              ? "bg-amber-500/20 text-amber-300"
              : "bg-red-500/20 text-red-300"
          }`}
        >
          置信度：{confidence.score}/100
        </span>
      </div>

      {error && <p className="text-sm text-amber-300/80">{error}</p>}

      {/* ═══ View modes ═══ */}
      {viewMode === "split" && (
        <div className="flex gap-4" style={{ height: "700px" }}>
          {/* 2D Panel */}
          <div className="w-1/2 flex flex-col border border-white/10 rounded-xl overflow-hidden bg-white">
            <div className="px-3 py-2 bg-gray-50 border-b flex items-center justify-between">
              <span className="text-sm font-medium text-gray-700">2D 編輯器</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    if (svgRef.current) {
                      exportSvg(svgRef.current, "floor-plan.svg");
                    }
                  }}
                  className="px-2 py-1 text-xs bg-white border border-gray-200 rounded hover:bg-gray-50 text-gray-600"
                >
                  匯出 SVG
                </button>
                <StyleToggle />
              </div>
            </div>
            <div className="flex flex-1 overflow-hidden">
              <div className="flex flex-col w-14 border-r bg-gray-50">
                <EditorToolbar />
              </div>
              <div className="flex-1 overflow-hidden">
                <FloorPlanCanvas
                  ref={svgRef}
                  layout={liveLayout}
                  onMouseDown={handleMouseDown}
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleMouseUp}
                  colorizedRooms={colorized ? colorizedRooms : undefined}
                />
              </div>
              <div className="w-52 border-l overflow-y-auto">
                <PropertyPanel />
                <SymbolLibrary />
              </div>
            </div>
          </div>

          {/* 3D Panel */}
          <div className="w-1/2 flex flex-col border border-white/10 rounded-xl overflow-hidden">
            <div className="px-3 py-2 bg-gray-50 border-b flex items-center justify-between">
              <span className="text-sm font-medium text-gray-700">3D 預覽</span>
              <div className="flex items-center gap-2">
                <CameraPresets onPresetChange={handleCameraPreset} />
                <label className="flex items-center gap-1 text-xs text-gray-500">
                  <input
                    type="checkbox"
                    checked={showCeiling}
                    onChange={(e) => setShowCeiling(e.target.checked)}
                    className="rounded"
                  />
                  天花板
                </label>
                <button
                  onClick={handleExportGltf}
                  disabled={!sceneGroup}
                  className="px-2 py-1 text-xs bg-white border border-gray-200 rounded hover:bg-gray-50 text-gray-600 disabled:opacity-40"
                >
                  匯出 3D
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-hidden">
              <Viewport3D
                layout={liveLayout}
                className="h-full"
                onSceneReady={handleSceneReady}
                renderStyle={style}
                showCeiling={showCeiling}
              />
            </div>
          </div>
        </div>
      )}

      {viewMode === "2d" && (
        <div className="flex flex-col border border-white/10 rounded-xl overflow-hidden bg-white" style={{ height: "85vh" }}>
          <div className="px-3 py-2 bg-gray-50 border-b flex items-center justify-between">
            <span className="text-sm font-medium text-gray-700">2D 編輯器 — 全屏模式</span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  if (svgRef.current) exportSvg(svgRef.current, "floor-plan.svg");
                }}
                className="px-2 py-1 text-xs bg-white border border-gray-200 rounded hover:bg-gray-50 text-gray-600"
              >
                匯出 SVG
              </button>
              <StyleToggle />
            </div>
          </div>
          <div className="flex flex-1 overflow-hidden">
            <div className="flex flex-col w-14 border-r bg-gray-50">
              <EditorToolbar />
            </div>
            <div className="flex-1 overflow-hidden">
              <FloorPlanCanvas
                ref={svgRef}
                layout={liveLayout}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                colorizedRooms={colorized ? colorizedRooms : undefined}
              />
            </div>
            <div className="w-52 border-l overflow-y-auto">
              <PropertyPanel />
              <SymbolLibrary />
            </div>
          </div>
        </div>
      )}

      {viewMode === "3d" && (
        <div className="flex flex-col border border-white/10 rounded-xl overflow-hidden" style={{ height: "85vh" }}>
          <div className="px-3 py-2 bg-gray-50 border-b flex items-center justify-between">
            <span className="text-sm font-medium text-gray-700">3D 預覽 — 全屏模式</span>
            <div className="flex items-center gap-2">
              <CameraPresets onPresetChange={handleCameraPreset} />
              <label className="flex items-center gap-1 text-xs text-gray-500">
                <input
                  type="checkbox"
                  checked={showCeiling}
                  onChange={(e) => setShowCeiling(e.target.checked)}
                  className="rounded"
                />
                天花板
              </label>
              <button
                onClick={handleExportGltf}
                disabled={!sceneGroup}
                className="px-2 py-1 text-xs bg-white border border-gray-200 rounded hover:bg-gray-50 text-gray-600 disabled:opacity-40"
              >
                匯出 3D
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-hidden">
            <Viewport3D
              layout={liveLayout}
              className="h-full"
              onSceneReady={handleSceneReady}
              renderStyle={style}
              showCeiling={showCeiling}
            />
          </div>
        </div>
      )}

      {/* Comparison slider */}
      {showComparison && floorPlanImageUrl && (
        <div className="rounded-xl border border-white/10 overflow-hidden" style={{ height: "500px" }}>
          <ComparisonSlider
            leftImageSrc={floorPlanImageUrl}
            leftLabel="原始平面圖"
            rightLabel="2D 渲染"
            rightContent={
              <div className="w-full h-full bg-white">
                <FloorPlanCanvas
                  layout={liveLayout}
                  colorizedRooms={colorized ? colorizedRooms : undefined}
                />
              </div>
            }
          />
        </div>
      )}

      {showComparison && !floorPlanImageUrl && (
        <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-center text-white/50 text-sm">
          無法載入原始平面圖 — 請先選擇一個有 floor plan 的單位
        </div>
      )}

      {confidence.issues.length > 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
          <h3 className="text-sm font-medium text-amber-300 mb-2">
            佈局建議 ({confidence.score}/100)
          </h3>
          <ul className="text-xs text-amber-200/70 space-y-1">
            {confidence.issues.map((issue, i) => (
              <li key={i}>• {issue}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
