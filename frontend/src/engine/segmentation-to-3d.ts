/**
 * Segmentation-to-3D — convert polygon extraction results into a Three.js scene.
 *
 * Takes the JSON output from the Python segmentation pipeline and creates
 * 3D walls, doors, and windows with differentiated heights and materials.
 */

import * as THREE from "three";
import { buildExtrudedMesh, polygonsBBox, polygonCentroid } from "./extrude-helpers";
import { createRiseAnimations, tickRiseAnimations, type RiseAnimation } from "./rise-animation";

// ── Height constants (in world units, matching reference project) ──────────
export const WALL_HEIGHT = 0.55;
export const DOOR_HEIGHT = 0.40;
export const WINDOW_SILL = 0.16;
export const WINDOW_TOP = 0.45;

// ── Palette ────────────────────────────────────────────────────────────────
export const COLOR_FLOOR = 0xece8e1;
export const COLOR_WHITE = 0xffffff;
export const COLOR_GLASS = 0xdbe6ec;
export const COLOR_INK = 0x1a1a1a;

// ── Materials (shared across all meshes) ────────────────────────────────────
export const wallMat = new THREE.MeshStandardMaterial({
  color: COLOR_WHITE,
  roughness: 0.85,
  metalness: 0,
});

export const doorMat = new THREE.MeshStandardMaterial({
  color: COLOR_WHITE,
  roughness: 0.85,
  metalness: 0,
});

export const windowMat = new THREE.MeshPhysicalMaterial({
  color: COLOR_GLASS,
  transparent: true,
  opacity: 0.42,
  roughness: 0.08,
  metalness: 0,
  transmission: 0.35,
  ior: 1.45,
});

// ── Types ──────────────────────────────────────────────────────────────────
export interface Polygon {
  outer: [number, number][];
  holes?: [number, number][][];
}

export interface SegmentationResult {
  canvas_size: [number, number];
  content_rect: [number, number, number, number];
  polygons: {
    wall?: Polygon[];
    door?: Polygon[];
    window?: Polygon[];
  };
}

export interface SegmentationScene {
  group: THREE.Group;
  animations: RiseAnimation[];
  inputImagePlane: THREE.Mesh | null;
}

// ── Scene builder ──────────────────────────────────────────────────────────

/**
 * Build a 3D scene from segmentation polygons.
 *
 * @param data - The polygon extraction result from the Python pipeline
 * @param targetPlanSize - World units the longest axis should span (default 8)
 * @returns Group, animations, and input image plane
 */
export function buildSegmentationScene(
  data: SegmentationResult,
  targetPlanSize = 8.0,
): SegmentationScene {
  const group = new THREE.Group();

  // Compute scale to fit target size
  const bbox = polygonsBBox(data.polygons);
  const bw = bbox.maxX - bbox.minX;
  const bh = bbox.maxY - bbox.minY;
  if (!isFinite(bw) || bw <= 0 || bh <= 0) {
    return { group, animations: [], inputImagePlane: null };
  }
  const cx = (bbox.minX + bbox.maxX) / 2;
  const cy = (bbox.minY + bbox.maxY) / 2;
  const scale = targetPlanSize / Math.max(bw, bh);

  // Floor
  const floorGeom = new THREE.PlaneGeometry(targetPlanSize + 2, targetPlanSize + 2);
  floorGeom.rotateX(-Math.PI / 2);
  const floor = new THREE.Mesh(
    floorGeom,
    new THREE.MeshStandardMaterial({ color: COLOR_FLOOR, roughness: 0.95, metalness: 0 }),
  );
  floor.receiveShadow = true;
  floor.name = "floor";
  group.add(floor);

  // Collect all meshes for animation
  const allMeshes: THREE.Mesh[] = [];

  // Build walls, doors, windows
  const items: { poly: Polygon; kind: "wall" | "door" | "window" }[] = [];
  for (const p of data.polygons.wall ?? []) items.push({ poly: p, kind: "wall" });
  for (const p of data.polygons.door ?? []) items.push({ poly: p, kind: "door" });
  for (const p of data.polygons.window ?? []) items.push({ poly: p, kind: "window" });

  // Sort by spatial centrality for coherent stagger
  items.sort((a, b) => {
    const [ax, ay] = polygonCentroid(a.poly);
    const [bx, by] = polygonCentroid(b.poly);
    return Math.hypot(ax - cx, ay - cy) - Math.hypot(bx - cx, by - cy);
  });

  for (const item of items) {
    let mesh: THREE.Mesh;
    const poly = { outer: item.poly.outer, holes: item.poly.holes ?? [] };
    if (item.kind === "wall") {
      mesh = buildExtrudedMesh(poly, scale, cx, cy, WALL_HEIGHT, wallMat, true);
      mesh.position.y = 0;
    } else if (item.kind === "door") {
      mesh = buildExtrudedMesh(poly, scale, cx, cy, DOOR_HEIGHT, doorMat, true);
      mesh.position.y = 0;
    } else {
      // Window: glass slab between sill and lintel
      const depth = WINDOW_TOP - WINDOW_SILL;
      mesh = buildExtrudedMesh(poly, scale, cx, cy, depth, windowMat, false);
      mesh.position.y = WINDOW_SILL;
    }
    mesh.scale.z = 0.001; // start collapsed
    mesh.name = item.kind;
    group.add(mesh);
    allMeshes.push(mesh);
  }

  // Create rise animations
  const animations = createRiseAnimations(allMeshes, { x: 0, y: 0 }, performance.now());

  return {
    group,
    animations,
    inputImagePlane: null,
  };
}

/**
 * Load a segmentation result and build the scene.
 * This is the main entry point for the 3D viewer.
 */
export function loadSegmentationScene(
  data: SegmentationResult,
  existingGroup: THREE.Group | null,
  existingAnimations: RiseAnimation[],
): SegmentationScene {
  // Dispose old scene (only geometry, NOT shared materials)
  if (existingGroup) {
    existingGroup.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        // Don't dispose shared module-level materials (wallMat, doorMat, windowMat)
        // They are singletons reused across all scenes
      }
    });
  }

  return buildSegmentationScene(data);
}

/**
 * Create the input image plane showing the original floor plan flat on the floor.
 */
export function buildInputImagePlane(
  imageDataUrl: string,
  contentRect: [number, number, number, number],
  scale: number,
  cx: number,
  cy: number,
): Promise<THREE.Mesh> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.flipY = false;
      tex.needsUpdate = true;

      const [left, top, innerW, innerH] = contentRect;
      const planeGeom = new THREE.PlaneGeometry(innerW * scale, innerH * scale);
      planeGeom.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
      });
      const plane = new THREE.Mesh(planeGeom, mat);
      plane.position.set(
        (left + innerW / 2 - cx) * scale,
        0.002,
        -(top + innerH / 2 - cy) * scale,
      );
      plane.name = "input-image";
      resolve(plane);
    };
    img.onerror = reject;
    img.src = imageDataUrl;
  });
}

// Re-export animation helpers
export { tickRiseAnimations };
export type { RiseAnimation };
