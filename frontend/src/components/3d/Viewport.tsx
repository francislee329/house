"use client";

import { Canvas, useThree } from "@react-three/fiber";
import { Grid, OrbitControls, PointerLockControls } from "@react-three/drei";
import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import FurnitureItem3D from "./FurnitureItem3D";
import { buildScene, getSceneBoundingBox } from "@/engine/scene-builder";
import { autoFurnish } from "@/engine/auto-furnisher";
import { useDesignStore } from "@/stores/design-store";
import type { UnitLayout } from "@/engine/types";

const WALL_COLOR_PRESETS = [
  { label: "白", color: 0xe8e8e8 },
  { label: "米", color: 0xf5f0e0 },
  { label: "灰", color: 0xc0c0c0 },
  { label: "藍", color: 0xd0e0f0 },
  { label: "木", color: 0xd4b896 },
];

interface ViewportProps {
  layout: UnitLayout;
  className?: string;
  onSceneReady?: (group: THREE.Group | null) => void;
  renderStyle?: "realistic" | "clean";
  showCeiling?: boolean;
}

/**
 * Dynamically positions camera and OrbitControls target to match the 2D view orientation.
 * Camera looks from the "front" (low Z = facade side) of the layout, centered on it.
 * This makes Three.js X → right and Three.js Z → away from camera (up in view),
 * matching the 2D SVG where X → right and Y → up.
 */
function CameraController({
  layout,
  isWalkMode,
  setIsWalkMode,
}: {
  layout: UnitLayout;
  isWalkMode: boolean;
  setIsWalkMode: (v: boolean) => void;
}) {
  const { camera } = useThree();
  const controlsRef = useRef<any>(null);
  const walkControlsRef = useRef<any>(null);

  useEffect(() => {
    const handlePreset = (e: Event) => {
      const preset = (e as CustomEvent).detail;
      const bbox = getSceneBoundingBox(layout);
      const cx = (bbox.min.x + bbox.max.x) / 2;
      const spanX = bbox.max.x - bbox.min.x;
      const spanZ = bbox.max.z - bbox.min.z;
      const maxSpan = Math.max(spanX, spanZ);

      if (preset === "walk") {
        setIsWalkMode(true);
        return;
      }

      setIsWalkMode(false);

      switch (preset) {
        case "corner": {
          const distance = maxSpan * 1.2 + 4;
          camera.position.set(cx, maxSpan * 0.8 + 3, distance);
          camera.lookAt(cx, 0, 0);
          break;
        }
        case "top":
          camera.position.set(cx, maxSpan * 2 + 5, 0.01);
          camera.lookAt(cx, 0, 0);
          break;
        case "front":
          camera.position.set(cx, 2, maxSpan * 1.5 + 4);
          camera.lookAt(cx, 1.4, 0);
          break;
        case "side":
          camera.position.set(maxSpan * 1.5 + 4, 2, 0);
          camera.lookAt(cx, 1.4, 0);
          break;
      }
      camera.updateProjectionMatrix();
      if (controlsRef.current) {
        controlsRef.current.target.set(cx, 1.4, 0);
        controlsRef.current.update();
      }
    };

    window.addEventListener("camera-preset", handlePreset);
    return () => window.removeEventListener("camera-preset", handlePreset);
  }, [layout, camera, setIsWalkMode]);

  // Default orbit camera position
  useEffect(() => {
    if (isWalkMode) return;
    const bbox = getSceneBoundingBox(layout);
    const cx = (bbox.min.x + bbox.max.x) / 2;
    const spanX = bbox.max.x - bbox.min.x;
    const spanZ = bbox.max.z - bbox.min.z;
    const maxSpan = Math.max(spanX, spanZ);

    const distance = maxSpan * 1.2 + 4;
    camera.position.set(cx, maxSpan * 0.8 + 3, distance);
    camera.lookAt(cx, 0, 0);
    camera.updateProjectionMatrix();

    if (controlsRef.current) {
      controlsRef.current.target.set(cx, 0, 0);
      controlsRef.current.update();
    }
  }, [layout, camera, isWalkMode]);

  if (isWalkMode) {
    return (
      <PointerLockControls
        ref={walkControlsRef}
        onUnlock={() => setIsWalkMode(false)}
      />
    );
  }

  return (
    <OrbitControls
      ref={controlsRef}
      enableDamping
      dampingFactor={0.1}
      minDistance={2}
      maxDistance={50}
      maxPolarAngle={Math.PI / 2.1}
    />
  );
}

function SceneContent({
  layout,
  onSceneReady,
  renderStyle,
  showCeiling,
  isWalkMode,
  setIsWalkMode,
  wallColor,
}: {
  layout: UnitLayout;
  onSceneReady?: (group: THREE.Group | null) => void;
  renderStyle?: "realistic" | "clean";
  showCeiling?: boolean;
  isWalkMode: boolean;
  setIsWalkMode: (v: boolean) => void;
  wallColor?: number;
}) {
  const items = useDesignStore((s) => s.items);
  const selectItem = useDesignStore((s) => s.selectItem);

  const isClean = renderStyle === "clean";

  return (
    <>
      {/* Lighting — varies by style */}
      <ambientLight intensity={isClean ? 0.8 : 0.4} color={isClean ? "#ffffff" : "#f5f0e8"} />
      <directionalLight
        position={[8, 12, 8]}
        intensity={isClean ? 0.3 : 1.0}
        color="#fff8f0"
        castShadow={!isClean}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={0.5}
        shadow-camera-far={50}
        shadow-camera-left={-10}
        shadow-camera-right={10}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
        shadow-bias={-0.0001}
      />
      <directionalLight position={[-5, 8, -5]} intensity={isClean ? 0.15 : 0.3} color="#e8f0ff" />
      <pointLight position={[0, 3, 0]} intensity={isClean ? 0.1 : 0.2} color="#fff5e6" distance={8} />
      <hemisphereLight args={[isClean ? "#ffffff" : "#f0f0ff", "#d0c8b8", isClean ? 0.15 : 0.3]} />

      <CameraController
        layout={layout}
        isWalkMode={isWalkMode}
        setIsWalkMode={setIsWalkMode}
      />

      <Grid
        infiniteGrid
        cellSize={0.5}
        cellThickness={0.5}
        cellColor="#444"
        sectionSize={1}
        sectionThickness={1}
        sectionColor="#666"
        fadeDistance={30}
        fadeStrength={1}
        followCamera={false}
      />

      <SceneRenderer
        layout={layout}
        onSceneReady={onSceneReady}
        showCeiling={showCeiling}
        wallColor={wallColor}
      />

      {items.map((item) => (
        <FurnitureItem3D key={item.id} item={item} onSelect={selectItem} />
      ))}
    </>
  );
}

function SceneRenderer({
  layout,
  onSceneReady,
  showCeiling,
  wallColor,
}: {
  layout: UnitLayout;
  onSceneReady?: (group: THREE.Group | null) => void;
  showCeiling?: boolean;
  wallColor?: number;
}) {
  const { scene } = useThree();
  const groupRef = useRef<THREE.Group | null>(null);

  useEffect(() => {
    if (groupRef.current) {
      scene.remove(groupRef.current);
      groupRef.current.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => m.dispose());
          } else {
            child.material.dispose();
          }
        }
      });
    }

    const { group } = buildScene(layout, { showCeiling, wallColor });
    scene.add(group);
    groupRef.current = group;
    onSceneReady?.(group);

    return () => {
      onSceneReady?.(null);
      if (groupRef.current) {
        scene.remove(groupRef.current);
        groupRef.current.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.geometry.dispose();
            if (Array.isArray(child.material)) {
              child.material.forEach((m) => m.dispose());
            } else {
              child.material.dispose();
            }
          }
        });
      }
    };
  }, [layout, scene, showCeiling, wallColor, onSceneReady]);

  return null;
}

export default function Viewport({
  layout,
  className,
  onSceneReady,
  renderStyle,
  showCeiling,
}: ViewportProps) {
  const items = useDesignStore((s) => s.items);
  const setItems = useDesignStore((s) => s.setItems);
  const selectItem = useDesignStore((s) => s.selectItem);
  const [isWalkMode, setIsWalkMode] = useState(false);
  const [wallColor, setWallColor] = useState<number | undefined>(undefined);

  const handleAutoFurnish = useCallback(() => {
    const result = autoFurnish(layout);
    setItems(
      result.map((r) => ({
        id: r.id,
        def: r.def,
        x: r.x,
        y: r.y,
        rotation: r.rotation,
        roomId: r.roomId,
      }))
    );
    selectItem(null);
  }, [layout, setItems, selectItem]);

  return (
    <div className={`relative ${className || ""}`}>
      <Canvas
        shadows
        gl={{ antialias: true, alpha: false }}
        style={{ background: "#1a1a2e" }}
      >
        <SceneContent
          layout={layout}
          onSceneReady={onSceneReady}
          renderStyle={renderStyle}
          showCeiling={showCeiling}
          isWalkMode={isWalkMode}
          setIsWalkMode={setIsWalkMode}
          wallColor={wallColor}
        />
      </Canvas>

      {/* Auto furnish button */}
      <div className="absolute top-4 left-4 flex items-center gap-2">
        <button
          onClick={handleAutoFurnish}
          className="text-xs px-3 py-1.5 rounded-lg bg-blue-500/80 text-white hover:bg-blue-500 transition-colors"
        >
          一鍵摆位
        </button>

        {/* Wall color picker */}
        <div className="flex items-center gap-1 bg-black/40 rounded-lg px-2 py-1">
          <span className="text-xs text-white/50">牆：</span>
          {WALL_COLOR_PRESETS.map((preset) => (
            <button
              key={preset.label}
              onClick={() =>
                setWallColor(wallColor === preset.color ? undefined : preset.color)
              }
              className={`w-5 h-5 rounded-full border-2 transition-colors ${
                wallColor === preset.color
                  ? "border-white scale-110"
                  : "border-white/20 hover:border-white/50"
              }`}
              style={{ backgroundColor: `#${preset.color.toString(16).padStart(6, "0")}` }}
              title={preset.label}
            />
          ))}
        </div>
      </div>

      {/* Walk mode overlay */}
      {isWalkMode && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="bg-black/60 text-white px-4 py-2 rounded-lg text-sm">
            按 Esc 退出 walkthrough 模式
          </div>
        </div>
      )}

      {/* Controls overlay */}
      <div className="absolute bottom-4 left-4 text-xs text-white/50 space-y-1">
        {isWalkMode ? (
          <>
            <p>WASD / 方向鍵：移動</p>
            <p>滑鼠：視角</p>
            <p>Esc：退出</p>
          </>
        ) : (
          <>
            <p>滑鼠左鍵：旋轉</p>
            <p>滑鼠右鍵：平移</p>
            <p>滾輪：縮放</p>
          </>
        )}
        {items.length > 0 && <p className="text-blue-300/70">家具：{items.length} 件</p>}
      </div>

      {/* Layout info */}
      <div className="absolute top-4 right-4 text-xs text-white/70 bg-black/30 rounded-lg px-3 py-2 space-y-1">
        <p>房間：{layout.rooms.length}</p>
        <p>
          尺寸：{Math.round(layout.bounds.w)}×{Math.round(layout.bounds.h)}mm
        </p>
        <p>面積：{Math.round((layout.bounds.w * layout.bounds.h) / 1076.39)} sqft</p>
      </div>
    </div>
  );
}
