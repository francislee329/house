"use client";

import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls, PerspectiveCamera } from "@react-three/drei";
import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { floorplan3dApi, type SegmentationResult } from "@/lib/api";
import {
  buildSegmentationScene,
  tickRiseAnimations,
  type RiseAnimation,
} from "@/engine/segmentation-to-3d";

// ── 3D Scene Component ──────────────────────────────────────────────────────

function SceneContent({
  data,
}: {
  data: SegmentationResult;
}) {
  const { scene } = useThree();
  const groupRef = useRef<THREE.Group | null>(null);
  const animsRef = useRef<RiseAnimation[]>([]);

  useEffect(() => {
    // Clean up old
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

    // Build new scene using the floorplan-to-3d data
    const result = buildSegmentationScene(data);
    scene.add(result.group);
    groupRef.current = result.group;
    animsRef.current = result.animations;

    return () => {
      if (groupRef.current) {
        scene.remove(groupRef.current);
      }
    };
  }, [data, scene]);

  // Animation loop
  useEffect(() => {
    let raf: number;
    const tick = () => {
      tickRiseAnimations(animsRef.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <>
      {/* Lighting */}
      <ambientLight intensity={0.4} color="#f5f0e8" />
      <directionalLight
        position={[6, 12, 5]}
        intensity={1.6}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-bias={-0.0005}
      />
      <hemisphereLight args={[0xffffff, 0xece8e1, 0.55]} />
      <ambientLight intensity={0.18} />

      <PerspectiveCamera makeDefault position={[6, 6, 6]} fov={34} />
      <OrbitControls
        enableDamping
        dampingFactor={0.08}
        minDistance={3.5}
        maxDistance={40}
        maxPolarAngle={Math.PI / 2 - 0.04}
      />
    </>
  );
}

// ── Main Page ───────────────────────────────────────────────────────────────

export default function SegmentViewerPage() {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<SegmentationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUpload = useCallback(async () => {
    if (!file) return;
    setLoading(true);
    setError(null);

    try {
      const data = await floorplan3dApi.extract(file);
      setResult(data);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes("Failed to fetch") || msg.includes("ECONNREFUSED")) {
        setError(
          "Floorplan-to-3D 服務未啟動。請在終端執行：\n" +
          "pip install torch torchvision segmentation-models-pytorch opencv-python-headless cairosvg safetensors\n" +
          "python scripts/start_with_3d.py"
        );
      } else {
        setError(`分割失敗：${msg}`);
      }
    } finally {
      setLoading(false);
    }
  }, [file]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold text-white/90">平面圖 → 3D 分割</h1>
        <p className="text-sm text-white/45 mt-1">
          上傳平面圖，自動提取牆壁、門、窗，生成 3D 模型。
        </p>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        {/* Sidebar */}
        <div className="lg:w-80 flex-shrink-0 space-y-4">
          {/* Upload */}
          <div className="rounded-2xl border border-white/10 p-4">
            <label className="block text-sm font-medium text-white/70 mb-2">
              上傳平面圖 (SVG 或 PNG)
            </label>
            <input
              type="file"
              accept=".svg,.png,.jpg,.jpeg"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="block w-full text-sm text-white/50 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-slate-500/20 file:text-slate-300 hover:file:bg-slate-500/30 file:cursor-pointer"
            />
            <button
              onClick={handleUpload}
              disabled={!file || loading}
              className="mt-3 w-full bg-slate-500/20 text-slate-300 py-2 px-4 rounded-lg hover:bg-slate-500/30 disabled:opacity-40 disabled:cursor-not-allowed text-sm font-medium transition-colors"
            >
              {loading ? "分析中..." : "開始分割"}
            </button>
          </div>

          {/* Error */}
          {error && (
            <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4">
              <p className="text-sm text-red-300 whitespace-pre-line">{error}</p>
            </div>
          )}

          {/* Stats */}
          {result && (
            <div className="rounded-2xl border border-white/10 p-4">
              <h3 className="text-sm font-medium text-white/70 mb-3">分割結果</h3>
              <div className="grid grid-cols-3 gap-2">
                {Object.entries(result.polygons).map(([cls, polys]) => (
                  <div key={cls} className="bg-white/5 rounded-lg p-2 text-center">
                    <div className="text-lg font-bold text-white/90">{polys?.length || 0}</div>
                    <div className="text-xs text-white/60">{cls}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Legend */}
          <div className="rounded-2xl border border-white/10 p-4">
            <h3 className="text-sm font-medium text-white/70 mb-2">圖例</h3>
            <div className="space-y-1.5 text-sm text-white/60">
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded bg-white border border-white/20" />
                <span>牆壁 (Wall)</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded bg-white border border-white/20" />
                <span>門 (Door)</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded bg-cyan-200/60 border border-cyan-300/30" />
                <span>窗 (Window)</span>
              </div>
            </div>
          </div>

          {/* Controls */}
          <div className="rounded-2xl border border-white/10 p-4 text-xs text-white/50 space-y-1">
            <p className="font-medium text-white/50 mb-2">操作</p>
            <p>滑鼠左鍵拖曳：旋轉</p>
            <p>滑鼠右鍵拖曳：平移</p>
            <p>滾輪：縮放</p>
          </div>
        </div>

        {/* 3D Viewport */}
        <div className="flex-1 rounded-2xl border border-white/10 overflow-hidden min-h-[500px]">
          {result ? (
            <Canvas
              shadows
              gl={{ antialias: true, alpha: false }}
              style={{ background: "#0a0a1a" }}
            >
              <SceneContent data={result} />
            </Canvas>
          ) : (
            <div className="flex items-center justify-center h-full min-h-[500px] text-white/50">
              <div className="text-center">
                <div className="text-6xl mb- opacity-50 font-mono text-white/60">▢</div>
                <p className="text-lg">上傳平面圖開始分割</p>
                <p className="text-sm mt-2 text-white/45">支持 SVG, PNG 格式</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
